/**
 * Reads the product photos for the photo search: downloads each one, runs the image model on it here
 * (free, no AI service) and sends the website 384 bytes per photo. Photos are not kept.
 * Runs in GitHub Actions (images.yml), which installs onnxruntime-node for it: the website does not need it.
 *
 * Env: WORKER_API_URL, WORKER_TOKEN, TIME_BUDGET_MIN (default 60), MODEL_FILE (default .cache/photo-model.onnx)
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";
import { api } from "./lib/api";
import { PHOTO_MODEL, PHOTO_SIZE, photoInput, photoVector } from "../src/shared/image-search";

const deadline = Date.now() + Number(process.env.TIME_BUDGET_MIN ?? 60) * 60_000;
const PER_HOST = 4;
const MODEL_BATCH = 16;
/** A host that fails this often in a row is left alone for the rest of the run. */
const GIVE_UP = 15;

type Session = { inputNames: string[]; run(feeds: object): Promise<Record<string, { data: Float32Array; dims: number[] }>> };
type Photo = { id: number; url: string; hash: string };
type Answer = { id: number; hash: string; vector: string | null };

async function loadModel(): Promise<(photos: Float32Array[]) => Promise<string[]>> {
  const file = process.env.MODEL_FILE ?? ".cache/photo-model.onnx";
  const right = (b: Buffer) => createHash("sha256").update(b).digest("hex") === PHOTO_MODEL.sha256;
  let model = existsSync(file) ? readFileSync(file) : null;
  if (!model || !right(model)) {
    const res = await fetch(PHOTO_MODEL.url, { signal: AbortSignal.timeout(300_000) });
    if (!res.ok) throw new Error(`Image model: HTTP ${res.status}`);
    model = Buffer.from(await res.arrayBuffer());
    if (!right(model)) throw new Error("Image model: the file is not the expected one");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, model);
  }
  const runtime = "onnxruntime-node"; // not a dependency of the website, so unknown to TypeScript
  const ort = await import(runtime);
  const session = (await ort.InferenceSession.create(model)) as Session;
  return async (photos) => {
    const input = new Float32Array(photos.length * photos[0].length);
    photos.forEach((p, i) => input.set(p, i * p.length));
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [photos.length, 3, PHOTO_SIZE, PHOTO_SIZE]) });
    const all = out.last_hidden_state;
    const each = all.dims[1] * all.dims[2];
    return photos.map((_, i) => Buffer.from(photoVector(all.data.subarray(i * each, (i + 1) * each)).buffer).toString("base64"));
  };
}

/** The photo as model input; null when it is gone or no image. Throws when it may work another day. */
async function read(url: string): Promise<Float32Array | null> {
  // Shopify's servers make the photo smaller for us.
  const small = /cdn\.shopify\.com|\/cdn\/shop\//.test(url) ? `${url}${url.includes("?") ? "&" : "?"}width=512` : url;
  const res = await fetch(small, { headers: { "User-Agent": "Mozilla/5.0 (compatible; KuTaBlejBot/1.0; +https://kutablej.com/about)" }, signal: AbortSignal.timeout(20_000) });
  if ([400, 404, 410].includes(res.status)) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (Number(res.headers.get("content-length")) > 20_000_000) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  try {
    const pixels = await sharp(bytes).rotate().flatten({ background: "#fff" }).toColourspace("srgb").resize(PHOTO_SIZE, PHOTO_SIZE, { fit: "contain", background: "#fff" }).removeAlpha().raw().toBuffer();
    return photoInput(pixels, 3);
  } catch {
    return null;
  }
}

async function main() {
  const first = (await api.photosToRead(0)).images;
  if (!first.length) return console.log("No new product photos.");
  const model = await loadModel();
  const failures = new Map<string, number>();
  let done = 0, unreadable = 0, later = 0;

  for (let list = first; list.length && Date.now() < deadline; ) {
    const answers: Answer[] = [];
    let waiting: { photo: Photo; input: Float32Array }[] = [];
    let running: Promise<void> = Promise.resolve();
    const runModel = () => {
      const batch = waiting;
      waiting = [];
      if (!batch.length) return running;
      // One batch at a time: the model already uses all processors.
      return (running = running.then(async () => {
        const vectors = await model(batch.map((b) => b.input));
        batch.forEach((b, i) => answers.push({ id: b.photo.id, hash: b.photo.hash, vector: vectors[i] }));
      }));
    };
    const hosts = new Map<string, Photo[]>();
    for (const p of list) {
      const host = URL.canParse(p.url) ? new URL(p.url).host : "";
      if (!host) answers.push({ id: p.id, hash: p.hash, vector: null });
      else hosts.set(host, [...(hosts.get(host) ?? []), p]);
    }
    await Promise.all(
      [...hosts].flatMap(([host, queue]) =>
        Array.from({ length: PER_HOST }, async () => {
          for (let p = queue.shift(); p; p = queue.shift()) {
            if ((failures.get(host) ?? 0) >= GIVE_UP || Date.now() > deadline) { later++; continue; }
            try {
              const input = await read(p.url);
              failures.set(host, 0);
              if (!input) answers.push({ id: p.id, hash: p.hash, vector: null });
              else if (waiting.push({ photo: p, input }) >= MODEL_BATCH) await runModel();
            } catch {
              failures.set(host, (failures.get(host) ?? 0) + 1);
              later++;
            }
          }
        }),
      ),
    );
    await runModel();
    for (let i = 0; i < answers.length; i += 200) await api.storeVectors({ images: answers.slice(i, i + 200) });
    unreadable += answers.filter((a) => !a.vector).length;
    done += answers.filter((a) => a.vector).length;
    console.log(`${done} photos read, ${unreadable} unreadable, ${later} left for another day`);
    list = (await api.photosToRead(list[list.length - 1].id)).images;
  }
  const blocked = [...failures].filter(([, n]) => n >= GIVE_UP).map(([h]) => h);
  if (blocked.length) console.log(`No photos from: ${blocked.join(", ")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
