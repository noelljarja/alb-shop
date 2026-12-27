import { describe, expect, it } from "vitest";
import { imageVectorsRequest, vectorField } from "@/shared/api";
import { buildIndex, mostAlike, PHOTO_SIZE, photoInput, photoVector, VECTOR_LENGTH } from "@/shared/image-search";

const vec = (f: (i: number) => number) => photoVector(Float32Array.from({ length: VECTOR_LENGTH }, (_, i) => f(i)));
const row = (id: number, v: Int8Array) => ({ id, vector: Buffer.from(v.buffer as ArrayBuffer) });

describe("photo search", () => {
  it("prepares pixels with or without transparency alike", () => {
    const n = PHOTO_SIZE * PHOTO_SIZE;
    const rgb = Uint8Array.from({ length: n * 3 }, (_, i) => (i * 7) % 256);
    const rgba = new Uint8Array(n * 4).fill(255);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = rgb[i * 3 + c];
    expect(photoInput(rgba, 4)).toEqual(photoInput(rgb, 3));
    expect(() => photoInput(rgb, 4)).toThrow();
  });
  it("keeps the direction of a vector in one byte per number", () => {
    const v = vec((i) => Math.sin(i) * 3);
    expect(Math.max(...v.map(Math.abs))).toBe(127);
    expect(v[1] / v[2]).toBeCloseTo(Math.sin(1) / Math.sin(2), 1);
    expect(vectorField.safeParse(Buffer.from(v.buffer).toString("base64")).success).toBe(true);
  });
  it("finds the most similar first, by the best view, and leaves out what is different", () => {
    const a = vec((i) => Math.sin(i)), b = vec((i) => Math.sin(i) + 0.6 * Math.cos(i * 5)), c = vec((i) => Math.cos(i * 3));
    const index = buildIndex([row(3, c), row(2, b), row(1, a), { id: 9, vector: new Uint8Array(5) }]);
    expect(index.ids).toEqual([3, 2, 1]);
    const found = mostAlike(index, [a], 10);
    expect(found.map((f) => f.id)).toEqual([1, 2]);
    expect(found[0].likeness).toBeCloseTo(1, 3);
    expect(mostAlike(index, [a, c], 10).map((f) => f.id).sort()).toEqual([1, 2, 3]);
    expect(mostAlike(index, [a, b], 1)).toHaveLength(1);
  });
  it("refuses vectors of another size", () => {
    const image = { id: 1, hash: "0123456789abcdef", vector: "AAAA" };
    expect(imageVectorsRequest.safeParse({ images: [image] }).success).toBe(false);
    expect(imageVectorsRequest.safeParse({ images: [{ ...image, vector: null }] }).success).toBe(true);
  });
});
