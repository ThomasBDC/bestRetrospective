import { noiseField } from '../world/noise';
import { H, Mat, TILE, W, zoneAt, type World } from '../world/world';
import { INK, rgba } from './pix';

/** Par mois : herbe (creux, base, crête), chemin (bord, base, grain), couleurs de fleurs, part de neige. */
const SEASONS: { g: [string, string, string]; p: [string, string, string]; f: string[]; snow: number }[] = [
  { g: ['#a3bd9a', '#b0c9a4', '#bfd4b0'], p: ['#9aa9c0', '#cbd6e4', '#b7c5d8'], f: ['#8fb3e0'], snow: 1.1 },
  { g: ['#93b985', '#a3c790', '#b3d39c'], p: ['#a08f7c', '#d5c5aa', '#c2b094'], f: ['#ffffff', '#e8d46a'], snow: 0.44 },
  { g: ['#7dbd6a', '#8dca75', '#9fd682'], p: ['#b08d5e', '#e2c88f', '#cfb179'], f: ['#f4d442', '#9a7be0', '#ffffff'], snow: -0.1 },
  { g: ['#74c274', '#84cf80', '#97db8d'], p: ['#b48f68', '#e8cfa0', '#d6ba88'], f: ['#ff9fc0', '#ffffff', '#ffc9da'], snow: -0.1 },
  { g: ['#62b45c', '#72c267', '#86cf74'], p: ['#b08d5e', '#e6cc92', '#d2b57b'], f: ['#f0503f', '#ffffff', '#f5cf3d'], snow: -0.1 },
  { g: ['#79bb4f', '#8bc95a', '#9fd66a'], p: ['#b58e55', '#ecd08c', '#d9b974'], f: ['#f5cf3d', '#5b8fe0', '#ffffff'], snow: -0.1 },
  { g: ['#8fc152', '#a2cf5f', '#b5da72'], p: ['#c39a5c', '#f3dc9f', '#e2c584'], f: ['#ff7f5c', '#ffffff'], snow: -0.1 },
  { g: ['#93b14b', '#a7c158', '#bacd69'], p: ['#b58a55', '#e5c583', '#d2ae6c'], f: ['#f5b83d', '#e8743b'], snow: -0.1 },
  { g: ['#9aae4b', '#b0be59', '#c4ca6c'], p: ['#a9804f', '#dcb87c', '#c8a266'], f: ['#c0508a', '#f0b23a'], snow: -0.1 },
  { g: ['#b98a3f', '#cc9f4d', '#dab25f'], p: ['#8e6442', '#c59668', '#b08154'], f: ['#d9582c', '#e98a2d', '#a83c2c'], snow: -0.1 },
  { g: ['#8b8a62', '#9b9a6f', '#aaa87d'], p: ['#77675a', '#ab9a88', '#988776'], f: ['#8b5a4a', '#c08a4a'], snow: -0.1 },
  { g: ['#9fb8a4', '#aec5ae', '#bfd1bb'], p: ['#94a3bf', '#c5d1e4', '#b1bfd6'], f: ['#d6453d'], snow: 1.1 },
];
const SNOW = ['#d3e0f0', '#e9f0f8', '#fafcff'].map(rgba);
const CACHE = SEASONS.map((s) => ({ g: s.g.map(rgba), p: s.p.map(rgba) }));
const C = Object.fromEntries(Object.entries({
  sand: '#f4dfa6', sandDark: '#e0c485', sandLight: '#fcecc0', wet: '#d3b77c',
  water: '#4aa3dc', waterDeep: '#3d8fcd', waterLight: '#6fbdea', foam: '#eaf8ff', bank: '#7a6a5c',
  ice: '#bfe3f5', iceLight: '#e4f6ff', iceDark: '#97c6e4',
  cliff: '#9b8577', cliffDark: '#7c685f', cliffLight: '#b9a290', crack: '#61514f',
  plaza: '#c3cbe0', plazaLight: '#d9dff0', plazaDark: '#9aa5c4', soil: '#9c7350', soilDark: '#7f5b40', soilLight: '#b2875f',
  shade: '#1c275030',
}).map(([k, v]) => [k, rgba(v)])) as Record<string, number>;

const PW = W * TILE, PH = H * TILE;
/** Du dessous vers le dessus : le bord d'une couche recouvre toujours celle d'avant. */
const LAYERS: { id: number; has: (m: number, nearSea: boolean) => boolean }[] = [
  { id: Mat.Sand, has: (m, near) => m === Mat.Sand || (near && (m === Mat.Water || m === Mat.Deck || m === Mat.Path)) },
  { id: Mat.Soil, has: (m) => m === Mat.Soil },
  { id: Mat.Path, has: (m) => m === Mat.Path || m === Mat.Deck || m === Mat.Stairs || m === Mat.Plaza },
  { id: Mat.Plaza, has: (m) => m === Mat.Plaza },
  { id: Mat.Ice, has: (m) => m === Mat.Ice },
  { id: Mat.Water, has: (m) => m === Mat.Water || m === Mat.Deck || m === Mat.Fall },
  { id: Mat.Cliff, has: (m) => m === Mat.Cliff || m === Mat.Stairs || m === Mat.Fall },
];

export interface Ground {
  canvas: HTMLCanvasElement;
  /** Repeint seulement ce qui a changé. */
  update(world: World): void;
}

export function createGround(): Ground {
  let mat = new Uint8Array(W * H).fill(255), masks: Uint8Array[] = [];
  const fine = noiseField(3, 4), mid = noiseField(5, 16), big = noiseField(11, 32);
  const id = new Uint8Array(PW * PH);

  // 1. Matière de chaque pixel : les masques de tuiles sont interpolés, ce qui arrondit les bords.
  const tileMat = (x: number, y: number) => mat[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  const nearSand = (x: number, y: number) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (tileMat(x + i, y + j) === Mat.Sand) return true;
    return false;
  };
  const readMasks = () => LAYERS.map((l) => {
    const f = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f[y * W + x] = l.has(mat[y * W + x], l.id === Mat.Sand && nearSand(x, y)) ? 1 : 0;
    return f;
  });
  const val = (f: Uint8Array, x: number, y: number) => f[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  const classify = (x0: number, y0: number, x1: number, y1: number) => { for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
    const own = tileMat(tx, ty);
    const sharp = own === Mat.Deck || own === Mat.Stairs || own === Mat.Fall;
    // Couches présentes autour de cette tuile, et si leur masque est uniforme.
    const near = LAYERS.map((_, l) => {
      let sum = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += val(masks[l], tx + i, ty + j);
      return sum;
    });
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const px = tx * TILE + x, py = ty * TILE + y;
      let m: number = Mat.Ground;
      if (sharp) m = own;
      else {
        const u = (x + 0.5) / TILE - 0.5, v = (y + 0.5) / TILE - 0.5;
        const ix = u < 0 ? tx - 1 : tx, iy = v < 0 ? ty - 1 : ty, fx = u < 0 ? u + 1 : u, fy = v < 0 ? v + 1 : v;
        const wobble = (fine(px, py) - 0.5) * 0.22;
        for (let l = 0; l < LAYERS.length; l++) {
          if (!near[l]) continue;
          if (near[l] === 9) { m = LAYERS[l].id; continue; }
          const f = masks[l];
          const s = (val(f, ix, iy) * (1 - fx) + val(f, ix + 1, iy) * fx) * (1 - fy) + (val(f, ix, iy + 1) * (1 - fx) + val(f, ix + 1, iy + 1) * fx) * fy;
          if (s + wobble > 0.5) m = LAYERS[l].id;
        }
      }
      id[py * PW + px] = m;
    }
  } };

  // 2. Couleur : la saison glisse d'un mois à l'autre par plaques, et la neige fond de janvier à mars.
  const out = new Uint32Array(PW * PH);
  const seasonAt = (px: number, py: number) => {
    const x = px / TILE + (mid(px, py) - 0.5) * 9, y = py < 20.5 * TILE ? 5 : py < 39 * TILE ? 25 : 50;
    return zoneAt(Math.max(0, Math.min(W - 1, x)), y);
  };
  const snowAt = (px: number, py: number) => {
    const row = py < 20.5 * TILE ? 0 : py < 39 * TILE ? 1 : 2;
    if (row === 1) return false;
    const x = px / TILE / 28 - 0.5, a = Math.max(0, Math.min(3, Math.floor(x))), b = Math.min(3, a + 1);
    const s = SEASONS[row * 4 + a].snow, e = SEASONS[row * 4 + b].snow;
    return big(px, py) * 0.7 + mid(px, py) * 0.3 < s + (e - s) * Math.max(0, Math.min(1, (x - a) * 1.5 - 0.25));
  };
  /** Vrai si le ponton avance du nord au sud : les planches sont alors posées en travers. */
  const crossing = (tx: number, ty: number) => {
    let a = tx, b = tx;
    while (tileMat(a, ty) === Mat.Deck) a--;
    while (tileMat(b, ty) === Mat.Deck) b++;
    return tileMat(a, ty) === Mat.Water && tileMat(b, ty) === Mat.Water;
  };
  const at = (x: number, y: number) => (y < 0 || x < 0 || x >= PW || y >= PH ? Mat.Ground : id[y * PW + x]);
  const colour = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * PW + x, m = id[i], n = mid(x, y), g = fine(x * 3, y * 3);
    let c: number;
    if (m === Mat.Ground) {
      if (snowAt(x, y)) c = SNOW[n > 0.62 ? 2 : n < 0.3 || !snowAt(x, y + 2) ? 0 : 1];
      else c = CACHE[seasonAt(x, y)].g[n > 0.64 ? 2 : n < 0.32 ? 0 : 1];
      if (at(x, y - 1) === Mat.Cliff || at(x, y - 3) === Mat.Cliff) c = blend(c, 0.75);
    } else if (m === Mat.Path) {
      const p = CACHE[seasonAt(x, y)].p;
      const up = at(x, y - 1), edge = up !== m && up !== Mat.Stairs && up !== Mat.Deck && up !== Mat.Plaza;
      c = edge || (at(x, y - 2) === Mat.Ground) ? p[0] : g > 0.8 ? p[2] : p[1];
      if (at(x - 1, y) === Mat.Ground || at(x + 1, y) === Mat.Ground || at(x, y + 1) === Mat.Ground) c = p[2];
    } else if (m === Mat.Sand) {
      const wet = [3, 6].some((d) => at(x, y + d) === Mat.Water);
      c = wet ? C.wet : n > 0.62 ? C.sandLight : g > 0.86 ? C.sandDark : C.sand;
      if (at(x, y - 1) === Mat.Ground) c = C.sandDark;
    } else if (m === Mat.Soil) {
      c = y % 8 < 2 ? C.soilDark : y % 8 < 4 ? C.soilLight : C.soil;
    } else if (m === Mat.Plaza) {
      const row = Math.floor(y / 8), joint = y % 8 === 0 || (x + (row & 1) * 8) % 16 === 0;
      c = joint ? C.plazaDark : g > 0.72 ? C.plazaLight : C.plaza;
      if (at(x, y - 1) !== m || at(x, y + 1) !== m || at(x - 1, y) !== m || at(x + 1, y) !== m) c = C.plazaDark;
    } else if (m === Mat.Ice) {
      const streak = (x + y * 2) % 23 < 2 && n > 0.5;
      c = at(x, y - 1) !== m || at(x, y - 2) !== m ? C.iceDark : streak ? C.iceLight : n > 0.6 ? C.iceLight : C.ice;
    } else if (m === Mat.Water) {
      const north = [1, 2, 3].find((d) => at(x, y - d) !== Mat.Water && at(x, y - d) !== Mat.Deck);
      const touch = [[0, 1], [1, 0], [-1, 0], [0, 2], [2, 0], [-2, 0]].some(([dx, dy]) => ![Mat.Water, Mat.Deck, Mat.Fall].includes(at(x + dx, y + dy) as 3));
      const sandy = north && at(x, y - north) === Mat.Sand;
      c = north && !sandy ? (north < 3 ? C.bank : C.foam) : touch || sandy ? C.foam : n > 0.6 ? C.waterDeep : n < 0.24 ? C.waterLight : C.water;
    } else if (m === Mat.Fall) {
      const k = (x * 7 + (fine(x * 5, 3) > 0.5 ? 3 : 0)) % 5;
      c = k === 0 ? C.foam : k < 3 ? C.waterLight : C.water;
    } else if (m === Mat.Cliff) {
      let depth = 1;
      while (depth < 6 && at(x, y - depth) === Mat.Cliff) depth++;
      const v = fine(x * 2, y >> 2) * 0.65 + mid(x * 3, y) * 0.35;
      c = depth <= 2 ? C.cliffLight : depth === 3 ? C.crack : v < 0.3 ? C.crack : v < 0.45 ? C.cliffDark : v > 0.68 ? C.cliffLight : C.cliff;
      if (at(x, y + 1) !== m || at(x, y + 2) !== m) c = C.crack;
    } else if (m === Mat.Deck) {
      const k = crossing(x >> 4, y >> 4) ? y % 8 : x % 8;
      c = rgba(k === 0 ? '#6d4a37' : k === 1 ? '#d3a372' : g > 0.75 ? '#a9764d' : '#bb8a5b');
      if ([at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].includes(Mat.Water)) c = rgba(INK);
    } else {
      const k = y % 6; // escalier
      c = rgba(k === 0 ? '#6a5a56' : k < 3 ? '#e2d3bd' : '#c3b19c');
      if (at(x - 1, y) !== m || at(x + 1, y) !== m) c = C.crack;
    }
    out[i] = c;
  } };

  const canvas = document.createElement('canvas');
  canvas.width = PW; canvas.height = PH;
  const ctx = canvas.getContext('2d')!;
  const image = new ImageData(new Uint8ClampedArray(out.buffer), PW, PH);

  // 3. Brins d'herbe, fleurs et coquillages.
  const decorate = (world: World, x0: number, y0: number, x1: number, y1: number) => { for (const d of world.decals) {
    if (d.x < x0 - 8 || d.y < y0 - 8 || d.x > x1 || d.y > y1) continue;
    if (id[(d.y + 3) * PW + d.x + 2] !== (d.kind === 'shell' ? Mat.Sand : Mat.Ground)) continue;
    const z = seasonAt(d.x, d.y), s = SEASONS[z], snowy = snowAt(d.x + 2, d.y + 2);
    const dot = (x: number, y: number, c: string, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(d.x + x, d.y + y, w, h); };
    if (d.kind === 'shell') { dot(0, 1, '#ffffff', 3, 2); dot(1, 0, d.variant % 2 ? '#f5a58c' : '#ffffff'); dot(0, 3, '#c9a86a', 3); }
    else if (snowy) { if (d.variant % 3 === 0) { dot(0, 1, '#bccfe6', 3); dot(1, 0, '#ffffff', 3); } }
    else if (d.kind === 'tuft') { dot(0, 1, s.g[0], 1, 3); dot(2, 0, s.g[0], 1, 4); dot(4, 2, s.g[0], 1, 2); dot(1, 2, s.g[2], 1, 2); }
    else if (z === 9 || z === 10) { dot(0, 0, s.f[d.variant % s.f.length], 3, 2); dot(1, 2, s.f[d.variant % s.f.length]); }
    else {
      const f = s.f[d.variant % s.f.length];
      dot(1, 0, f, 1, 3); dot(0, 1, f, 3); dot(1, 1, f === '#f5cf3d' || f === '#f4d442' ? '#c97f1e' : '#f7c53b'); dot(1, 3, s.g[0], 1, 2);
    }
  } };

  return {
    canvas,
    update(world) {
      let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let i = 0; i < W * H; i++) {
        if (world.mat[i] === mat[i]) continue;
        const x = i % W, y = Math.floor(i / W);
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1);
      }
      if (x1 === 0) return;
      mat = world.mat.slice();
      masks = readMasks();
      // Deux tuiles de marge : la portée des arrondis et des ombres.
      x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(W, x1 + 2); y1 = Math.min(H, y1 + 2);
      classify(x0, y0, x1, y1);
      const [px0, py0, px1, py1] = [x0, y0, x1, y1].map((v) => v * TILE);
      colour(px0, py0, px1, py1);
      ctx.putImageData(image, 0, 0, px0, py0, px1 - px0, py1 - py0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(px0, py0, px1 - px0, py1 - py0);
      ctx.clip();
      decorate(world, px0, py0, px1, py1);
      ctx.restore();
    },
  };
}

/** Assombrit une couleur ABGR. */
function blend(c: number, k: number): number {
  return (0xff000000 | (Math.round(((c >> 16) & 255) * (k + 0.1)) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k)) >>> 0;
}
