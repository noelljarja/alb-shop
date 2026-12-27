"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Camera } from "lucide-react";
import type { ProductCard } from "@/lib/queries";
import { PHOTO_MODEL, PHOTO_RUNTIME, PHOTO_SIZE, photoInput, photoVector } from "@/shared/image-search";
import { ProductGrid } from "./ProductCard";

type Ort = {
  env: { wasm: { wasmBinary?: ArrayBuffer; numThreads?: number } };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
  InferenceSession: { create(model: Uint8Array): Promise<{ inputNames: string[]; run(feeds: object): Promise<Record<string, { data: Float32Array }>> }> };
};
type Reader = (input: Float32Array) => Promise<Int8Array<ArrayBuffer>>;
type State = { step: "idle" } | { step: "loading"; percent: number } | { step: "searching" } | { step: "done"; products: ProductCard[] } | { step: "error"; kind: "photo" | "busy" | "other" };

/** Download once and keep it in the browser; refuse a file that is not the expected one. */
async function getFile(file: { url: string; sha256: string }, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  const cache = await caches.open("photo-search").catch(() => null);
  const kept = await cache?.match(file.url).catch(() => undefined);
  const res = kept ?? (await fetch(file.url));
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const reader = res.body.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    parts.push(r.value);
    onBytes(r.value.length);
  }
  const data = await new Blob(parts).arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hash !== file.sha256) {
    await cache?.delete(file.url);
    throw new Error("Unexpected file");
  }
  if (!kept) await cache?.put(file.url, new Response(data)).catch(() => {});
  return data;
}

let ready: Promise<Reader> | undefined;
/** Load the model, once per visit. */
function getReader(onProgress: (percent: number) => void): Promise<Reader> {
  return (ready ??= (async () => {
    let got = 0;
    const onBytes = (n: number) => onProgress(Math.min(99, Math.round((100 * (got += n)) / (PHOTO_MODEL.bytes + PHOTO_RUNTIME.bytes))));
    const [model, wasm, ort] = await Promise.all([
      getFile(PHOTO_MODEL, onBytes),
      getFile(PHOTO_RUNTIME, onBytes),
      import(/* turbopackIgnore: true */ /* webpackIgnore: true */ PHOTO_RUNTIME.script) as Promise<Ort>,
    ]);
    ort.env.wasm.wasmBinary = wasm;
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create(new Uint8Array(model));
    return async (input: Float32Array) => {
      const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, PHOTO_SIZE, PHOTO_SIZE]) });
      return photoVector(out.last_hidden_state.data);
    };
  })().catch((e) => {
    ready = undefined; // the next photo tries again
    throw e;
  }));
}

/** Part of a photo, as shares of its width and height. */
type Box = { x: number; y: number; w: number; h: number };
const WHOLE: Box = { x: 0, y: 0, w: 1, h: 1 };
const MIDDLE: Box = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 };

/** That part of the photo in a white square, as the model wants it. */
function view(photo: ImageBitmap, part: Box): Float32Array {
  const sw = photo.width * part.w, sh = photo.height * part.h;
  // Halve step by step: browsers skip pixels when a large photo is made small in one go.
  let size = PHOTO_SIZE;
  while (size * 2 < Math.max(sw, sh)) size *= 2;
  let from: CanvasImageSource = photo;
  let box = [photo.width * part.x, photo.height * part.y, sw, sh];
  for (; ; size /= 2) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: size === PHOTO_SIZE })!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = "high";
    const scale = size / Math.max(box[2], box[3]);
    const w = box[2] * scale, h = box[3] * scale;
    ctx.drawImage(from, box[0], box[1], box[2], box[3], (size - w) / 2, (size - h) / 2, w, h);
    if (size === PHOTO_SIZE) return photoInput(ctx.getImageData(0, 0, size, size).data, 4);
    from = canvas;
    box = [0, 0, size, size];
  }
}

const base64 = (v: Int8Array<ArrayBuffer>) => btoa(String.fromCharCode(...new Uint8Array(v.buffer)));

export function PhotoSearch() {
  const t = useTranslations("photo");
  const [state, setState] = useState<State>({ step: "idle" });
  const [preview, setPreview] = useState<string>();
  const [over, setOver] = useState(false);
  const [file, setFile] = useState<File>();
  const [mark, setMark] = useState<Box>();
  const start = useRef<{ x: number; y: number }>(undefined);
  const latest = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const busy = state.step === "loading" || state.step === "searching";

  function open(f: File) {
    setFile(f);
    setMark(undefined);
    setPreview(URL.createObjectURL(f));
    void search(f);
  }

  /** Drag over the photo to mark the product: only that part is searched. */
  const point = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const onDrag = (e: React.PointerEvent) => {
    const a = start.current;
    if (!a) return;
    const b = point(e);
    setMark({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  };
  const onDragEnd = () => {
    if (!start.current) return;
    start.current = undefined;
    if (!file) return;
    // A tap, or a mark too small to show anything: back to the whole photo.
    if (!mark || mark.w < 0.05 || mark.h < 0.05) {
      if (mark) setMark(undefined);
      return;
    }
    void search(file, mark);
  };

  async function search(file: File, part?: Box) {
    const mine = ++latest.current;
    // After a failure the other downloads still report progress; that must not cover the message.
    let failed = false;
    const show = (s: State) => {
      if (mine !== latest.current || failed) return;
      failed = s.step === "error";
      setState(s);
    };
    let photo: ImageBitmap;
    try {
      photo = await createImageBitmap(file);
    } catch {
      return show({ step: "error", kind: "photo" });
    }
    try {
      show({ step: "loading", percent: 0 });
      const read = await getReader((percent) => show({ step: "loading", percent }));
      show({ step: "searching" });
      await new Promise((r) => setTimeout(r, 30)); // let the page show it before the model takes over
      // The whole photo, and its middle: what someone photographs is usually there.
      const parts = part ? [part] : [WHOLE, MIDDLE];
      const views: string[] = [];
      for (const p of parts) views.push(base64(await read(view(photo, p))));
      const res = await fetch("/api/image-search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ views }) });
      if (!res.ok) return show({ step: "error", kind: res.status === 429 ? "busy" : "other" });
      show({ step: "done", products: ((await res.json()) as { products: ProductCard[] }).products });
    } catch (e) {
      console.error("Photo search:", e);
      show({ step: "error", kind: "other" });
    } finally {
      photo.close();
    }
  }

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (file) open(file);
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, []);

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) open(f); }}
        className={`flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed bg-white p-6 text-center transition ${over ? "border-secondary" : "border-stone-300"}`}
      >
        {preview ? (
          <div
            className="relative max-w-full cursor-crosshair touch-none select-none overflow-hidden rounded-xl"
            onPointerDown={(e) => { if (busy) return; e.currentTarget.setPointerCapture(e.pointerId); start.current = point(e); }}
            onPointerMove={onDrag}
            onPointerUp={onDragEnd}
            onPointerCancel={() => { start.current = undefined; setMark(undefined); }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt={t("yourPhoto")} draggable={false} className="block max-h-80 max-w-full" />
            {mark && (
              <div
                className="pointer-events-none absolute border-2 border-secondary shadow-[0_0_0_999px_rgba(0,0,0,0.45)]"
                style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%`, width: `${mark.w * 100}%`, height: `${mark.h * 100}%` }}
              />
            )}
          </div>
        ) : (
          <Camera className="h-10 w-10 text-primary" aria-hidden />
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-label={t("choose")}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) open(f); }}
        />
        {preview && state.step !== "error" && <p className="text-sm font-medium">{t("mark")}</p>}
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="rounded-xl bg-primary px-6 py-3 font-semibold text-white transition hover:bg-primary-deep disabled:opacity-60">
          {preview ? t("another") : t("choose")}
        </button>
        <div aria-live="polite" className="min-h-6 text-sm text-stone-600">
          {state.step === "idle" && t("hint")}
          {state.step === "loading" && t("loading", { percent: state.percent })}
          {state.step === "searching" && t("searching")}
          {state.step === "done" && (state.products.length ? t("found", { count: state.products.length }) : t("nothing"))}
          {state.step === "error" && <span className="text-red-700">{t(`error.${state.kind}`)}</span>}
        </div>
        <p className="max-w-xl text-xs text-stone-500">{t("privacy")}</p>
      </div>
      {state.step === "done" && state.products.length > 0 && <ProductGrid items={state.products} from={{ src: "search" }} />}
    </div>
  );
}
