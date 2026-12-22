/** A small in-memory limit per visitor. Each server process counts on its own, which is enough against a stuck or abusive client. */
const windows = new Map<string, { from: number; n: number }>();

export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  if (windows.size > 5000) for (const [k, w] of windows) if (now - w.from > 3_600_000) windows.delete(k);
  if (windows.size > 20_000) windows.clear();
  const w = windows.get(key);
  if (!w || now - w.from > windowMs) {
    windows.set(key, { from: now, n: 1 });
    return true;
  }
  return ++w.n <= max;
}
