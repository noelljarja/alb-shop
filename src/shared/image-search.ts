/**
 * Search by photo: a small image model (DINOv2-small, Apache 2.0) turns a photo into 384 numbers, and
 * similar-looking products get similar numbers. The product photos are read by worker/images.ts on GitHub,
 * the visitor's photo in their own browser (src/components/PhotoSearch.tsx). Both must prepare a photo alike.
 */

/** The categories the trial covers. More are added here; the worker then reads their photos too. */
export const PHOTO_CATEGORIES = ["shoes"];

export const PHOTO_MODEL = {
  url: "https://huggingface.co/Xenova/dinov2-small/resolve/c2bb04a51fab207c420665f1946016107bffc701/onnx/model_uint8.onnx",
  sha256: "6d10d812e13012b8a0c9f29c04db0b06d6704270649cea734443ed0a9c764312",
  bytes: 22_393_453,
};
/** What runs the model in a browser. The script itself is in public/ort, named .js: the host sends .mjs as plain text, which browsers do not run. */
export const PHOTO_RUNTIME = {
  script: "/ort/ort-1.31.1.min.js",
  url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm",
  sha256: "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
  bytes: 14_848_852,
};

/** Photos are fitted into a white square of this many pixels. */
export const PHOTO_SIZE = 224;
export const VECTOR_LENGTH = 384;

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** Pixels of the square (3 or 4 values each) as the model wants them. */
export function photoInput(pixels: ArrayLike<number>, channels: 3 | 4): Float32Array<ArrayBuffer> {
  const n = PHOTO_SIZE * PHOTO_SIZE;
  if (pixels.length !== n * channels) throw new Error("Unexpected photo size");
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (pixels[i * channels + c] / 255 - MEAN[c]) / STD[c];
  return out;
}

/** The model's first 384 numbers (its summary of the whole photo), made small: one byte each. */
export function photoVector(output: ArrayLike<number>): Int8Array<ArrayBuffer> {
  let max = 0;
  for (let i = 0; i < VECTOR_LENGTH; i++) max = Math.max(max, Math.abs(output[i]));
  const out = new Int8Array(VECTOR_LENGTH);
  if (max > 0) for (let i = 0; i < VECTOR_LENGTH; i++) out[i] = Math.round((output[i] / max) * 127);
  return out;
}

export function vectorNorm(v: Int8Array, at = 0): number {
  let sum = 0;
  for (let i = at; i < at + VECTOR_LENGTH; i++) sum += v[i] * v[i];
  return Math.sqrt(sum);
}

/** Products more different than this from the photo are not shown. */
export const LEAST_LIKENESS = 0.3;

export interface PhotoIndex {
  ids: number[];
  /** All vectors one after another. */
  vectors: Int8Array;
  norms: Float32Array;
}

export function buildIndex(rows: { id: number; vector: Uint8Array }[]): PhotoIndex {
  const good = rows.filter((r) => r.vector.length === VECTOR_LENGTH);
  const vectors = new Int8Array(good.length * VECTOR_LENGTH);
  const norms = new Float32Array(good.length);
  good.forEach((r, i) => {
    vectors.set(new Int8Array(r.vector.buffer, r.vector.byteOffset, VECTOR_LENGTH), i * VECTOR_LENGTH);
    norms[i] = vectorNorm(vectors, i * VECTOR_LENGTH);
  });
  return { ids: good.map((r) => r.id), vectors, norms };
}

/** A guess at where the product is counts a little less than what the visitor chose to show. */
const FURTHER_VIEW = 0.9;

/** The most similar products, best first. Of several views of one photo the best counts, the first one most. */
export function mostAlike(index: PhotoIndex, views: Int8Array[], limit: number): { id: number; likeness: number }[] {
  const best = new Float32Array(index.ids.length).fill(-1);
  for (const [n, v] of views.entries()) {
    const norm = vectorNorm(v) / (n ? FURTHER_VIEW : 1);
    if (!norm) continue;
    for (let k = 0; k < best.length; k++) {
      let dot = 0;
      for (let i = 0, at = k * VECTOR_LENGTH; i < VECTOR_LENGTH; i++, at++) dot += v[i] * index.vectors[at];
      const likeness = index.norms[k] ? dot / (norm * index.norms[k]) : -1;
      if (likeness > best[k]) best[k] = likeness;
    }
  }
  return index.ids
    .map((id, k) => ({ id, likeness: best[k] }))
    .filter((x) => x.likeness >= LEAST_LIKENESS)
    .sort((a, b) => b.likeness - a.likeness)
    .slice(0, limit);
}
