/** Petite toile en mémoire pour dessiner les sprites au pixel près. Couleurs « #rrggbb » ou « #rrggbbaa ». */
export const INK = '#27304a';

const cache = new Map<string, number>();
export function rgba(c: string): number {
  let v = cache.get(c);
  if (v === undefined) {
    const n = (i: number) => parseInt(c.slice(i, i + 2), 16);
    v = (((c.length > 7 ? n(7) : 255) << 24) | (n(5) << 16) | (n(3) << 8) | n(1)) >>> 0;
    cache.set(c, v);
  }
  return v;
}

/** Mélange deux couleurs : t = 0 donne a, t = 1 donne b. */
export function mix(a: string, b: string, t: number): string {
  const f = (i: number) => {
    const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
    return Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  };
  return `#${f(1)}${f(3)}${f(5)}`;
}
export const darker = (c: string, t = 0.25) => mix(c, '#1c2350', t);
export const lighter = (c: string, t = 0.35) => mix(c, '#fffbe8', t);

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

export class Pix {
  readonly d: Uint32Array;
  constructor(readonly w: number, readonly h: number) { this.d = new Uint32Array(w * h); }

  px(x: number, y: number, c: string) {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = rgba(c);
    return this;
  }
  get(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  }
  /** Rectangle aux coins rabotés, lumière en haut, ombre en bas. */
  block(x: number, y: number, w: number, h: number, c: string) {
    this.rect(x + 1, y, w - 2, h, c).rect(x, y + 1, w, h - 2, c);
    this.rect(x + 1, y, w - 2, 1, lighter(c)).rect(x + 1, y + h - 1, w - 2, 1, darker(c)).rect(x + w - 1, y + 1, 1, h - 2, darker(c, 0.15));
    return this;
  }
  ell(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.px(x, y, c);
    }
    return this;
  }
  /** Boule éclairée depuis le haut à gauche. */
  ball(cx: number, cy: number, rx: number, ry: number, c: string) {
    return this.ell(cx, cy, rx, ry, darker(c)).ell(cx - rx * 0.12, cy - ry * 0.14, rx * 0.86, ry * 0.84, c)
      .ell(cx - rx * 0.35, cy - ry * 0.4, rx * 0.34, ry * 0.28, lighter(c));
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), t, t, c);
    return this;
  }
  poly(pts: [number, number][], c: string) {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const xs: number[] = [];
      pts.forEach(([x0, y0], i) => {
        const [x1, y1] = pts[(i + 1) % pts.length], yy = y + 0.5;
        if ((y0 <= yy) !== (y1 <= yy)) xs.push(x0 + ((yy - y0) / (y1 - y0)) * (x1 - x0));
      });
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) this.px(x, y, c);
    }
    return this;
  }
  /** Dessin en caractères : chaque lettre renvoie à une couleur de la palette, le point est transparent. */
  map(x: number, y: number, rows: string[], pal: Record<string, string>) {
    rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) this.px(x + i, y + j, pal[ch]); }));
    return this;
  }
  /** Feuillage : amas de boules, ombré en quatre tons (du sombre au clair) avec un grain de feuilles. */
  foliage(blobs: [cx: number, cy: number, r: number][], tones: string[], seed = 0) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      let light = -9;
      for (const [cx, cy, r] of blobs) {
        const dx = (x - cx) / r, dy = (y - cy) / (r * 0.92);
        const d = dx * dx + dy * dy;
        if (d < 1 - 0.16 * hash(x >> 1, (y >> 1) + seed)) light = Math.max(light, 0.52 - dx * 0.3 - dy * 0.55 - d * 0.12);
      }
      if (light < -5) continue;
      const v = light + (hash((x + (y >> 1)) >> 1, (y >> 1) + seed + 9) - 0.5) * 0.42;
      this.px(x, y, tones[v < 0.2 ? 0 : v < 0.56 ? 1 : v < 0.9 ? 2 : 3]);
    }
    return this;
  }
  /** Contour d'un pixel autour de tout ce qui est déjà dessiné. */
  outline(c = INK) {
    const src = this.d.slice(), v = rgba(c), { w, h } = this;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (src[i]) continue;
      if ((x > 0 && src[i - 1]) || (x < w - 1 && src[i + 1]) || (y > 0 && src[i - w]) || (y < h - 1 && src[i + w])) this.d[i] = v;
    }
    return this;
  }
  /** Ombre au sol, seulement là où il n'y a rien. */
  shadow(cx: number, cy: number, rx: number, ry: number) {
    const v = rgba('#1c275038');
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && !this.d[y * this.w + x]) this.d[y * this.w + x] = v;
    }
    return this;
  }
  /** Pose de la neige sur les pixels exposés vers le haut. */
  snow(depth = 2, from = 0, to = this.h) {
    const src = this.d.slice();
    for (let x = 0; x < this.w; x++) for (let y = Math.max(1, from); y < to; y++) {
      if (!src[y * this.w + x] || src[(y - 1) * this.w + x]) continue;
      const n = depth + (hash(x >> 1, y) > 0.5 ? 1 : 0);
      for (let k = 0; k < n; k++) if (this.get(x, y + k)) this.px(x, y + k, k === n - 1 ? '#c4d6ee' : '#ffffff');
    }
    return this;
  }
  copy() { const p = new Pix(this.w, this.h); p.d.set(this.d); return p; }
  flip() {
    const p = new Pix(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.d[y * this.w + x] = this.d[y * this.w + this.w - 1 - x];
    return p;
  }
  canvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(this.d.buffer as ArrayBuffer), this.w, this.h), 0, 0);
    return c;
  }
}
