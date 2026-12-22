/** Générateur pseudo-aléatoire à graine : le monde est identique à chaque visite. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bruit lissé de 0 à 1, pré-calculé sur une tuile 256×256 qui se répète. */
export function noiseField(seed: number, cell: number): (x: number, y: number) => number {
  const n = 256 / cell;
  const r = rng(seed);
  const g = Float32Array.from({ length: n * n }, () => r());
  const out = new Float32Array(65536);
  const ease = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < 256; y++) {
    const gy = Math.floor(y / cell), fy = ease(y / cell - gy), y1 = (gy + 1) % n;
    for (let x = 0; x < 256; x++) {
      const gx = Math.floor(x / cell), fx = ease(x / cell - gx), x1 = (gx + 1) % n;
      const a = g[gy * n + gx], b = g[gy * n + x1], c = g[y1 * n + gx], d = g[y1 * n + x1];
      out[y * 256 + x] = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }
  }
  return (x, y) => out[((y & 255) << 8) | (x & 255)];
}
