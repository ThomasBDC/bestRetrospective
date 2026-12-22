import type { Decor } from '../../../retro/types';
import type { Thing } from '../world/world';
import { darker, INK, lighter, mix, Pix } from './pix';

export interface Sprite {
  frames: HTMLCanvasElement[];
  /** Images par seconde. */
  fps: number;
  /** Lueur : centre (depuis le coin haut gauche du sprite), rayon et couleur. */
  glow?: { x: number; y: number; r: number; c: string };
}

const WOOD = '#a8734a', WOOD_D = '#7d5138', CREAM = '#fff3dc', RED = '#d9483b', BLUE = '#3b7fc4', GOLD = '#f2b632', LEAF = '#4f9d57';
const still = (p: Pix, glow?: Sprite['glow']): Sprite => ({ frames: [p.canvas()], fps: 0, glow });
const anim = (n: number, fps: number, draw: (i: number) => Pix, glow?: Sprite['glow']): Sprite =>
  ({ frames: Array.from({ length: n }, (_, i) => draw(i).canvas()), fps, glow });

// ——— Arbres ———
type TreeKind = 'fir' | 'round' | 'bare' | 'blossom' | 'palm' | 'poplar';
const GREENS: Record<string, string[]> = {
  winter: ['#2b5d5c', '#3a7a6b', '#4f9478', '#74b08a'],
  spring: ['#3d8a4c', '#58ab55', '#7cc564', '#a9dd7e'],
  may: ['#2f7f4a', '#469e50', '#66b859', '#94d272'],
  june: ['#3f8344', '#5b9f48', '#7eb954', '#aed470'],
  pine: ['#2c6349', '#3d7f50', '#579859', '#83b566'],
  blossom: ['#c9668f', '#e98fb0', '#f9b7cd', '#ffe0ea'],
  white: ['#c69bb8', '#e6c3d8', '#f8e2ee', '#ffffff'],
  red: ['#8f3329', '#bd4a2d', '#da6b34', '#f09a4d'],
  orange: ['#a65322', '#d07a2a', '#e99e39', '#f9c862'],
  yellow: ['#a37a22', '#cda032', '#e6bf45', '#f8de7a'],
  olive: ['#5c7a34', '#7b9840', '#9cb14e', '#c4cb6c'],
};
/** Essences plantées chaque mois : une même essence peut revenir pour peser plus. */
const FOREST: { k: TreeKind; g: string; snow?: boolean }[][] = [
  [{ k: 'fir', g: 'winter', snow: true }, { k: 'fir', g: 'winter', snow: true }, { k: 'bare', g: '', snow: true }],
  [{ k: 'fir', g: 'winter' }, { k: 'bare', g: '' }, { k: 'fir', g: 'pine', snow: true }],
  [{ k: 'round', g: 'spring' }, { k: 'round', g: 'spring' }, { k: 'bare', g: '' }],
  [{ k: 'blossom', g: 'blossom' }, { k: 'blossom', g: 'blossom' }, { k: 'blossom', g: 'white' }, { k: 'round', g: 'spring' }],
  [{ k: 'round', g: 'may' }, { k: 'round', g: 'may' }, { k: 'round', g: 'spring' }],
  [{ k: 'poplar', g: 'june' }, { k: 'round', g: 'june' }],
  [{ k: 'palm', g: 'june' }],
  [{ k: 'fir', g: 'pine' }, { k: 'fir', g: 'pine' }, { k: 'round', g: 'june' }],
  [{ k: 'round', g: 'olive' }, { k: 'poplar', g: 'olive' }, { k: 'round', g: 'yellow' }],
  [{ k: 'round', g: 'red' }, { k: 'round', g: 'orange' }, { k: 'round', g: 'yellow' }],
  [{ k: 'bare', g: '' }, { k: 'bare', g: '' }, { k: 'fir', g: 'pine' }],
  [{ k: 'fir', g: 'winter', snow: true }, { k: 'fir', g: 'winter', snow: true }],
];

/** Essences qu'on choisit une par une dans l'éditeur, quel que soit le mois. */
const TREES: Record<string, { k: TreeKind; g: string; snow?: boolean }> = {
  sapin: { k: 'fir', g: 'pine' }, sapinNeige: { k: 'fir', g: 'winter', snow: true }, arbreVert: { k: 'round', g: 'may' },
  cerisier: { k: 'blossom', g: 'blossom' }, palmier: { k: 'palm', g: 'june' }, peuplier: { k: 'poplar', g: 'june' },
  arbreRouge: { k: 'round', g: 'red' }, arbreOrange: { k: 'round', g: 'orange' }, arbreJaune: { k: 'round', g: 'yellow' }, arbreNu: { k: 'bare', g: '' },
};

function tree(kind: TreeKind, tone: string[], snow: boolean, seed: number): Pix {
  const p = new Pix(36, 48);
  const trunk = (x: number, y: number, w: number, h: number) => p.rect(x, y, w, h, '#8a5e43').rect(x + w - 2, y, 2, h, '#674433').rect(x, y, 1, h, '#a97a57');
  if (kind === 'fir') {
    trunk(15, 38, 6, 7);
    for (const [top, bottom, half] of [[20, 40, 15], [11, 31, 12], [2, 20, 9]]) {
      for (let y = top; y < bottom; y++) {
        const t = (y - top) / (bottom - top), w = half * t + 0.6;
        for (let x = Math.ceil(18 - w); x <= 17 + w; x++) {
          const jag = y > bottom - 4 && (x + seed) % 5 < 2 && y > bottom - 3;
          if (jag) continue;
          const side = (x - 18) / half;
          p.px(x, y, tone[t > 0.82 ? 0 : side < -0.25 && t < 0.7 ? 2 : side > 0.35 ? 0 : 1]);
        }
      }
      if (snow) for (let y = top; y < bottom - 3; y++) {
        const w = half * ((y - top) / (bottom - top)) + 0.6;
        for (let x = Math.ceil(18 - w); x <= 17 + w; x++) if (y - top < 5 || x < 18 - w + 4 || (x > 14 + w && y % 3)) p.px(x, y, x > 18 ? '#cddcf0' : '#ffffff');
      }
    }
  } else if (kind === 'bare') {
    trunk(16, 24, 4, 21);
    const b = '#8a5e43';
    p.line(17, 28, 8, 16, b, 2).line(18, 26, 27, 13, b, 2).line(17, 25, 17, 8, b, 2).line(11, 20, 5, 18, b).line(9, 17, 10, 9, b)
      .line(24, 17, 31, 17, b).line(26, 14, 24, 7, b).line(17, 15, 13, 9, b).line(18, 13, 21, 6, b).line(20, 34, 27, 26, b, 1);
    if (snow) p.snow(1, 0, 34);
  } else if (kind === 'palm') {
    for (let y = 16; y < 45; y++) { const x = 17 + Math.round(3 * Math.sin((y - 16) / 13)); p.rect(x, y, 4, 1, y % 4 === 0 ? '#80583a' : '#b98a58').px(x, y, '#d3a772'); }
    for (const [ex, ey] of [[2, 20], [4, 9], [14, 2], [27, 3], [34, 12], [32, 23], [9, 27]]) {
      const n = 14;
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = 19 + (ex - 19) * t, y = 14 + (ey - 14) * t - Math.sin(t * Math.PI) * 4, w = Math.round(3 * Math.sin(Math.min(1, t * 1.4) * 2.6));
        p.rect(x - 1, y, 2, Math.max(1, w + 1), tone[1]).px(x, y, tone[3]).px(x, y + w, tone[0]);
      }
    }
    p.ball(17, 17, 2, 2, '#8a5a35').ball(21, 18, 2, 2, '#8a5a35');
  } else if (kind === 'poplar') {
    trunk(16, 37, 5, 8);
    p.foliage([[18, 30, 9], [18, 21, 9], [18, 12, 7.5]], tone, seed);
  } else {
    trunk(15, 34, 6, 11);
    const s = seed % 2 ? 1 : -1;
    p.foliage([[18, 17, 13], [10, 24, 9.5], [26, 24, 9.5], [18 + s * 5, 11, 9]], tone, seed);
    if (kind === 'blossom') for (let i = 0; i < 12; i++) p.px(8 + ((i * 37 + seed) % 21), 8 + ((i * 53) % 20), '#ffffff');
  }
  return p.outline().shadow(18, 45, 14, 2.4);
}

// ——— Décor des mois ———
function house(o: { wall: string; roof: string; snow?: boolean; lit?: boolean }): Pix {
  const p = new Pix(68, 60);
  p.rect(48, 4, 8, 14, '#a5695a').rect(47, 3, 10, 3, '#c98672');
  p.rect(6, 30, 56, 26, o.wall).rect(6, 30, 56, 4, darker(o.wall, 0.3)).rect(6, 52, 56, 4, '#9a8c8f');
  for (let x = 12; x < 62; x += 8) p.rect(x, 34, 1, 18, darker(o.wall, 0.12));
  p.poly([[12, 9], [56, 9], [66, 32], [2, 32]], o.roof);
  for (let y = 14; y < 32; y += 5) for (let x = 0; x < 68; x++) if (p.get(x, y)) p.px(x, y, darker(o.roof, 0.3));
  for (let y = 9; y < 32; y++) for (let x = (y % 10 < 5 ? 3 : 7); x < 68; x += 8) if (p.get(x, y) && y % 5 !== 4) p.px(x, y, darker(o.roof, 0.18));
  p.rect(12, 9, 44, 2, lighter(o.roof));
  p.rect(28, 37, 12, 19, WOOD_D).rect(29, 38, 10, 18, WOOD).rect(36, 47, 2, 2, GOLD).rect(31, 41, 6, 4, o.lit ? '#ffe08a' : '#a9d6ee');
  for (const x of [11, 45]) p.rect(x, 37, 12, 11, CREAM).rect(x + 1, 38, 10, 9, o.lit ? '#ffd873' : '#8fc7ea').rect(x + 6, 38, 1, 9, CREAM).rect(x + 1, 42, 10, 1, CREAM).rect(x, 48, 12, 2, WOOD);
  if (o.snow) p.snow(4, 0, 34);
  return p.outline().shadow(34, 56, 33, 3);
}
const stall = (a: string, snow: boolean) => {
  const p = new Pix(52, 42);
  p.rect(5, 16, 3, 22, WOOD_D).rect(44, 16, 3, 22, WOOD_D).rect(4, 26, 44, 12, WOOD).rect(4, 26, 44, 2, lighter(WOOD)).rect(4, 32, 44, 1, WOOD_D);
  for (let i = 0; i < 6; i++) {
    const c = i % 2 ? CREAM : a;
    p.rect(2 + i * 8, 6, 8, 12, c).rect(3 + i * 8, 18, 6, 2, darker(c, 0.15));
  }
  p.rect(2, 6, 48, 2, '#ffffff');
  [RED, GOLD, LEAF, '#e98fb0', BLUE].forEach((c, i) => p.ball(11 + i * 7.5, 24, 3, 3, c));
  if (snow) p.snow(3, 0, 12);
  return p.outline().shadow(26, 39, 25, 2);
};
const sign = (snow: boolean) => {
  const p = new Pix(20, 24).rect(8, 12, 4, 10, WOOD_D).block(1, 3, 18, 12, '#c79263');
  p.rect(4, 6, 12, 1, WOOD_D).rect(4, 9, 9, 1, WOOD_D).rect(4, 12, 11, 1, WOOD_D);
  if (snow) p.snow(2, 0, 6);
  return p.outline().shadow(10, 22, 7, 1.6);
};
const bush = (tone: string[], snow: boolean, berry?: string) => {
  const p = new Pix(18, 18).foliage([[9, 10, 6.5], [5, 12, 4], [13, 12, 4]], tone, 4);
  if (berry) for (const [x, y] of [[6, 9], [11, 8], [9, 13], [13, 12]]) p.rect(x, y, 2, 2, berry);
  if (snow) p.snow(3, 0, 10);
  return p.outline().shadow(9, 16, 8, 1.5);
};
const rock = (snow: boolean) => {
  const p = new Pix(18, 16).ball(8, 9, 7, 5, '#a3a6b8').ball(13, 11, 4, 3, '#94979f');
  if (snow) p.snow(3, 0, 9);
  return p.outline().shadow(9, 14, 8, 1.5);
};
const lamp = (snow: boolean) => {
  const p = new Pix(16, 38).rect(7, 12, 2, 23, '#4c5674').rect(5, 34, 6, 2, '#4c5674').block(3, 3, 10, 9, '#4c5674').rect(5, 5, 6, 6, '#ffe28a').rect(6, 6, 2, 3, '#ffffff');
  if (snow) p.snow(2, 0, 5);
  return p.outline().shadow(8, 35, 6, 1.6);
};
const BUNTING = [RED, GOLD, BLUE, '#58b368', '#e98fb0'];
const garland = () => {
  const p = new Pix(100, 36).rect(5, 4, 3, 30, WOOD_D).rect(92, 4, 3, 30, WOOD_D).rect(4, 2, 5, 3, GOLD).rect(91, 2, 5, 3, GOLD);
  for (let x = 8; x < 92; x++) p.px(x, 6 + 9 * Math.sin(((x - 8) / 84) * Math.PI), INK);
  for (let i = 0; i < 9; i++) {
    const x = 12 + i * 9, y = 7 + 9 * Math.sin(((x - 6) / 84) * Math.PI);
    p.poly([[x - 3, y], [x + 4, y], [x + 0.5, y + 8]], BUNTING[i % 5]);
  }
  return p.outline();
};
const fountain = (f: number) => {
  const p = new Pix(52, 46).ell(26, 33, 24, 10, '#aeb6cc').ell(26, 31, 24, 10, '#d3d9e8').ell(26, 31, 20, 7, '#4aa3dc').ell(26, 32, 17, 5, '#6fbdea');
  p.rect(23, 14, 6, 18, '#b9c1d6').rect(27, 14, 2, 18, '#969fb9').ell(26, 14, 10, 3, '#d3d9e8').ell(26, 13, 8, 2, '#6fbdea');
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) {
    const x = 26 + s * (2 + i * 1.1), y = 6 + ((i - 2) ** 2) * 0.32;
    if ((i + f) % 3) p.px(x, y, '#e9f8ff').px(x, y + 1, '#9ad6f5');
  }
  p.rect(25, 4 + (f % 2), 2, 9, '#e9f8ff');
  for (let i = 0; i < 5; i++) p.rect(12 + ((i * 7 + f * 3) % 28), 29 + (i % 3) * 2, 3, 1, '#ffffff');
  return p.outline().shadow(26, 41, 25, 4);
};
const kiosk = () => {
  const p = new Pix(68, 64).rect(6, 46, 56, 12, '#c3cbe0').rect(6, 46, 56, 2, '#ffffff').rect(6, 53, 56, 1, '#8d97b5');
  p.rect(12, 38, 44, 1, '#ffffff').rect(12, 45, 44, 1, '#ffffff');
  for (let x = 13; x < 56; x += 4) p.rect(x, 39, 1, 6, '#ffffff');
  for (const x of [10, 24, 42, 56]) p.rect(x, 24, 3, 23, '#ffffff').rect(x + 2, 24, 1, 23, '#b8c2dc');
  p.rect(28, 46, 12, 12, '#a9b3cf').rect(28, 50, 12, 1, '#7d88a8').rect(28, 54, 12, 1, '#7d88a8');
  p.poly([[34, 4], [64, 25], [4, 25]], '#4a9c94').poly([[34, 4], [44, 25], [24, 25]], '#69b8ab').rect(4, 25, 60, 3, '#ffffff').ball(34, 4, 2.5, 2.5, GOLD);
  return p.outline().shadow(34, 58, 32, 3);
};
const boatHull = (p: Pix, x: number, y: number, w: number) =>
  p.poly([[x, y], [x + w, y], [x + w - 7, y + 10], [x + 6, y + 10]], '#b8643f').rect(x, y, w, 2, CREAM).rect(x + 5, y + 5, w - 10, 1, darker('#b8643f'));
const ROWS: Record<string, (v: number) => Pix> = {
  sprout: () => new Pix(16, 14).rect(7, 7, 2, 5, LEAF).ell(4.5, 6, 3, 2, '#7cc564').ell(11.5, 5, 3, 2, '#7cc564').px(4, 5, '#c2ea9b').px(11, 4, '#c2ea9b'),
  tulip: (v) => {
    const c = ['#ef5a5a', '#f8c33c', '#e67fb5'][v % 3], p = new Pix(16, 18);
    for (const x of [2, 7, 12]) p.rect(x + 1, 8, 1, 8, LEAF).px(x, 13, LEAF).px(x + 2, 12, LEAF).rect(x, 4, 3, 5, c).px(x + 1, 3, lighter(c)).rect(x, 4, 1, 3, lighter(c)).px(x + 2, 8, darker(c));
    return p.outline('#2f6b45');
  },
  lavender: () => {
    const p = new Pix(18, 18).foliage([[9, 13, 6]], ['#4c7a52', '#5f9159', '#7aa765', '#8fb56f'], 2);
    for (let x = 2; x < 17; x += 2) { const h = 6 + ((x * 7) % 5); p.rect(x, 12 - h + 2, 1, h, '#8f72d6').px(x, 12 - h + 2, '#c5b0f5').px(x + 1, 14 - h + 2, '#6f54b8'); }
    return p;
  },
  sunflower: (v) => {
    const p = new Pix(18, 34).rect(8, 14, 2, 18, LEAF).ell(4.5, 22, 3.5, 2, '#7cb954').ell(13, 25, 3.5, 2, '#7cb954');
    return p.ell(8.5, 9, 7, 7, '#f7c02e').ell(8.5, 8, 6, 5.5, '#ffd95a').ell(8.5, 9, 3.5, 3.5, v % 2 ? '#7a4a2b' : '#86532f').outline().shadow(9, 31, 6, 1.5);
  },
  vine: () => {
    const p = new Pix(18, 24).rect(8, 8, 2, 14, WOOD_D).foliage([[5, 9, 4.5], [12, 8, 5], [9, 11, 5]], GREENS.olive, 3);
    for (const [x, y] of [[4, 12], [12, 12]]) p.ball(x, y, 1.6, 1.6, '#7b4a9e').ball(x + 2, y, 1.6, 1.6, '#7b4a9e').ball(x + 1, y + 2, 1.6, 1.6, '#693c8c');
    return p.outline().shadow(9, 21, 7, 1.5);
  },
  pumpkin: () => new Pix(18, 18).ball(4.5, 11, 4, 4.5, '#df7426').ball(12.5, 11, 4, 4.5, '#df7426').ball(8.5, 11, 4, 5, '#f08c33').rect(8, 3, 2, 4, '#5f8a3f').px(10, 3, '#5f8a3f').outline().shadow(9, 15, 8, 1.6),
};
const campTent = (c: string, f = false) => {
  const p = new Pix(52, 38).poly([[26, 3], [50, 34], [2, 34]], c).poly([[26, 3], [34, 34], [18, 34]], darker(c, 0.35)).poly([[26, 8], [31, 34], [21, 34]], f ? '#ffd873' : '#3a3350');
  p.line(26, 3, 3, 33, lighter(c), 2).line(26, 1, 26, 4, WOOD_D);
  for (let i = 0; i < 4; i++) p.rect(8 + i * 3, 30 - i * 5, 5, 1, lighter(c, 0.2));
  return p.outline().shadow(26, 35, 25, 2);
};
const parasol = (c: string) => {
  const p = new Pix(36, 40).rect(17, 12, 2, 26, '#f5f0e6').ell(18, 13, 16, 10, c);
  for (let y = 15; y < 24; y++) for (let x = 0; x < 36; x++) p.d[y * 36 + x] = 0;
  p.rect(17, 15, 2, 22, '#f5f0e6');
  p.poly([[18, 3], [24, 15], [12, 15]], CREAM).ell(18, 3, 1.5, 1.5, CREAM);
  p.rect(22, 34, 13, 4, c).rect(24, 34, 2, 4, CREAM).rect(30, 34, 2, 4, CREAM);
  return p.outline().shadow(18, 37, 14, 2);
};
const snowman = () => {
  const p = new Pix(24, 34).ball(12, 24, 9, 8, '#f3f8ff').ball(12, 12, 6.5, 6, '#f3f8ff');
  p.rect(8, 1, 8, 5, '#3a4260').rect(6, 5, 12, 2, '#3a4260').rect(8, 4, 8, 1, RED).rect(9, 11, 2, 2, INK).rect(14, 11, 2, 2, INK).rect(12, 13, 5, 2, '#f08c33');
  p.rect(6, 17, 12, 3, RED).rect(15, 18, 3, 7, RED).rect(11, 23, 2, 2, INK).rect(11, 27, 2, 2, INK).line(3, 20, 0, 14, WOOD_D).line(20, 20, 23, 15, WOOD_D);
  return p.outline().shadow(12, 31, 10, 2);
};
const scarecrow = () => {
  const p = new Pix(28, 38).rect(13, 14, 2, 22, WOOD_D).rect(2, 17, 24, 2, WOOD_D).rect(7, 16, 14, 12, '#c05a45').rect(3, 16, 5, 4, '#c05a45').rect(20, 16, 5, 4, '#c05a45');
  for (let x = 8; x < 21; x += 4) p.rect(x, 16, 1, 12, '#e0a04a');
  p.rect(1, 17, 2, 3, '#f0cf6a').rect(25, 17, 2, 3, '#f0cf6a').rect(8, 28, 12, 2, '#f0cf6a').ball(14, 10, 5, 5, '#ecd59c').rect(11, 9, 2, 2, INK).rect(15, 9, 2, 2, INK).rect(12, 13, 4, 1, INK);
  return p.rect(6, 5, 16, 2, '#8a5e43').rect(9, 1, 10, 4, '#a8734a').outline().shadow(14, 36, 8, 1.6);
};
const bench = () => new Pix(18, 18).rect(2, 5, 14, 3, WOOD).rect(2, 10, 14, 3, lighter(WOOD, 0.2)).rect(3, 13, 2, 3, '#4c5674').rect(13, 13, 2, 3, '#4c5674').rect(3, 8, 1, 2, '#4c5674').rect(14, 8, 1, 2, '#4c5674').outline().shadow(9, 15, 8, 1.5);

/** La grande horloge : elle marque la fin de l'année, et le balancier bat dans sa fenêtre. */
const clockTower = (f: number) => {
  const p = new Pix(76, 104), stone = '#d8d3dc', slate = '#4f6391';
  p.rect(8, 93, 60, 7, '#aeb6cc').rect(8, 93, 60, 2, '#e3e8f5').rect(13, 87, 50, 6, '#c3cbe0').rect(13, 87, 50, 1, '#f0f3fa');
  p.rect(19, 34, 38, 53, stone).rect(50, 34, 7, 53, darker(stone, 0.2));
  for (let y = 38; y < 87; y += 6) {
    p.rect(19, y, 38, 1, darker(stone, 0.18));
    for (let x = y % 12 === 2 ? 24 : 29; x < 56; x += 10) p.rect(x, y + 1, 1, 5, darker(stone, 0.18));
  }
  p.rect(16, 31, 44, 4, '#f0edf3').rect(16, 34, 44, 1, darker(stone, 0.3));
  // Beffroi, cloche et toit.
  p.rect(23, 21, 30, 10, stone).rect(29, 21, 18, 10, '#3a4260').ball(38, 25, 4, 4, GOLD).rect(33, 28, 11, 2, GOLD).rect(37, 30, 2, 1, darker(GOLD));
  p.poly([[38, 3], [58, 21], [18, 21]], slate).poly([[38, 3], [58, 21], [44, 21]], darker(slate)).rect(16, 20, 44, 2, darker(slate, 0.4));
  p.rect(37, 0, 2, 5, GOLD);
  // Cadran : minuit moins cinq.
  p.ell(38, 47, 13, 13, darker(GOLD)).ell(38, 47, 11.5, 11.5, '#fffaf0');
  for (let h = 0; h < 12; h++) p.px(38 + 9.6 * Math.sin((h * Math.PI) / 6), 47 - 9.6 * Math.cos((h * Math.PI) / 6), INK);
  p.line(38, 47, 34, 39, INK).line(38, 47, 38, 41, RED).rect(37, 46, 2, 2, INK);
  // Balancier.
  p.rect(31, 64, 14, 19, WOOD_D).rect(32, 65, 12, 17, '#ffe08a').line(38, 65, 38 + f * 3, 76, INK).ball(38 + f * 3, 77, 2.4, 2.4, GOLD);
  return p.snow(3, 0, 32).outline().shadow(38, 99, 33, 4);
};

// ——— Objets-souvenirs ———
const easel = () => {
  const p = new Pix(36, 38).line(8, 26, 4, 35, WOOD_D, 2).line(26, 26, 30, 35, WOOD_D, 2).rect(17, 26, 2, 9, WOOD_D);
  return p.block(2, 3, 32, 24, '#c79263').rect(5, 6, 26, 18, '#8fc7ea').outline().shadow(18, 35, 15, 2);
};
const WAGON = (p: Pix, x: number, y: number, c: string) => {
  p.block(x, y, 27, 17, c).rect(x + 1, y + 10, 25, 2, CREAM);
  for (let i = 0; i < 3; i++) p.rect(x + 3 + i * 8, y + 3, 6, 5, '#bfe6fb').rect(x + 3 + i * 8, y + 3, 2, 2, '#ffffff');
};
const wheel = (p: Pix, x: number, y: number, r: number) => p.ell(x, y, r, r, '#3a3d55').ell(x, y, r * 0.45, r * 0.45, '#c9cfe0');

const DECOR_ART: Record<Decor, () => Sprite> = {
  tableau: () => still(easel()),
  gateau: () => anim(2, 4, (f) => {
    const p = new Pix(34, 34).ell(17, 28, 15, 3.5, '#d3d9e8').rect(5, 18, 24, 10, '#f6d9a8').rect(5, 22, 24, 2, '#e98fb0').ell(17, 28, 12, 2, '#e8c48b').rect(4, 14, 26, 5, '#ffb9cf').rect(4, 14, 26, 1, '#ffe0ea');
    for (let x = 5; x < 29; x += 4) p.rect(x, 19, 2, 2 + (x % 3), '#ffb9cf');
    for (const [i, x] of [9, 16, 23].entries()) p.rect(x, 7, 2, 7, [BLUE, GOLD, RED][i]).rect(x, 3 + ((f + i) % 2), 2, 3, '#ffd23f').px(x, 3 + ((f + i) % 2), '#fff6c9');
    return p.outline().shadow(17, 30, 15, 2);
  }, { x: 17, y: 8, r: 18, c: '#a8741c' }),
  cadeau: () => still(new Pix(32, 32).block(4, 14, 24, 16, RED).block(2, 10, 28, 6, lighter(RED, 0.15)).rect(14, 10, 4, 20, GOLD).rect(4, 21, 24, 1, darker(RED, 0.15))
    .ell(11, 6, 5, 3.5, GOLD).ell(21, 6, 5, 3.5, GOLD).ell(11, 6, 2, 1, darker(GOLD)).ell(21, 6, 2, 1, darker(GOLD)).rect(14, 6, 4, 5, darker(GOLD, 0.12)).outline().shadow(16, 30, 14, 2)),
  maison: () => still(house({ wall: '#fbe9cd', roof: '#d9583f', lit: true })),
  tente: () => still(campTent('#eaa23a')),
  feu: () => anim(3, 7, (f) => {
    const p = new Pix(32, 34);
    for (const x of [3, 9, 16, 23]) p.ball(x + 2.5, 29, 3.5, 2.5, '#a3a6b8');
    p.line(6, 27, 24, 22, WOOD_D, 3).line(8, 22, 25, 27, WOOD, 3);
    const s = [0, 1, -1][f];
    p.poly([[16 + s * 2, 2 + f], [24, 16], [22, 25], [10, 25], [8, 16]], '#e8553f').poly([[16 - s, 9], [21, 18], [19, 25], [12, 25], [11, 18]], '#f79a32').poly([[16, 15 + (f % 2)], [18.5, 21], [17, 25], [14, 25], [13, 21]], '#ffe27a');
    return p.outline().shadow(16, 30, 14, 2);
  }, { x: 16, y: 18, r: 44, c: '#b8561c' }),
  valise: () => still(new Pix(34, 32).rect(12, 3, 10, 2, WOOD_D).rect(11, 4, 2, 6, WOOD_D).rect(21, 4, 2, 6, WOOD_D).block(3, 9, 28, 20, '#c9743d').rect(8, 9, 3, 20, '#8a4a2b').rect(23, 9, 3, 20, '#8a4a2b')
    .rect(8, 16, 3, 3, GOLD).rect(23, 16, 3, 3, GOLD).ell(17, 15, 4, 3.5, '#5bb0e0').ell(17, 15, 2, 1.5, CREAM).rect(13, 22, 7, 4, '#58b368').outline().shadow(17, 29, 15, 2)),
  avion: () => still(new Pix(68, 40).poly([[6, 4], [14, 4], [20, 18], [8, 18]], BLUE).ell(34, 22, 31, 8, '#f4f7fd').ell(34, 26, 28, 4, '#c9d3e8').rect(6, 21, 54, 2, BLUE)
    .poly([[28, 24], [44, 24], [30, 37], [20, 37]], '#aab6d2').poly([[28, 24], [44, 24], [42, 27], [27, 27]], '#dfe6f3').poly([[56, 16], [62, 19], [56, 20]], '#6fbdea').rect(6, 16, 9, 2, '#dfe6f3')
    .rect(18, 17, 3, 3, '#6fbdea').rect(24, 16, 3, 3, '#6fbdea').rect(30, 16, 3, 3, '#6fbdea').rect(36, 16, 3, 3, '#6fbdea').rect(42, 16, 3, 3, '#6fbdea').rect(48, 17, 3, 3, '#6fbdea').outline().shadow(34, 36, 30, 3)),
  train: () => {
    const p = new Pix(68, 34);
    p.rect(0, 29, 68, 2, '#8d8fa3');
    for (let x = 1; x < 68; x += 7) p.rect(x, 31, 4, 2, WOOD_D);
    WAGON(p, 3, 9, '#3b7fc4');
    p.poly([[32, 9], [53, 9], [65, 20], [65, 26], [32, 26]], '#3b7fc4').rect(32, 9, 21, 1, '#9cc8ef').rect(32, 19, 32, 2, CREAM).rect(35, 12, 6, 5, '#bfe6fb').rect(43, 12, 6, 5, '#bfe6fb').poly([[52, 11], [54, 11], [61, 18], [52, 18]], '#bfe6fb').rect(62, 21, 3, 3, '#ffe28a');
    for (const x of [8, 25, 38, 57]) wheel(p, x, 27, 3);
    return still(p.outline().shadow(34, 32, 33, 1.5));
  },
  voiture: () => {
    const p = new Pix(52, 34).block(3, 14, 46, 13, RED).poly([[13, 15], [18, 4], [36, 4], [43, 15]], RED).poly([[17, 14], [20, 7], [26, 7], [26, 14]], '#bfe6fb').poly([[28, 14], [28, 7], [34, 7], [39, 14]], '#bfe6fb').rect(18, 4, 18, 1, lighter(RED));
    p.rect(46, 17, 3, 4, '#ffe28a').rect(3, 17, 2, 4, '#ff9a86').rect(24, 18, 4, 1, darker(RED)).rect(3, 23, 46, 2, darker(RED, 0.35)).rect(16, 1, 20, 3, WOOD).rect(20, 0, 8, 2, BLUE);
    wheel(p, 13, 27, 4.5); wheel(p, 39, 27, 4.5);
    return still(p.outline().shadow(26, 31, 24, 1.8));
  },
  velo: () => {
    const p = new Pix(38, 30);
    for (const x of [9, 28]) {
      for (let a = 0; a < 48; a++) p.px(x + 7 * Math.cos((a * Math.PI) / 24), 20 + 7 * Math.sin((a * Math.PI) / 24), '#3a3d55');
      p.line(x - 5, 20, x + 5, 20, '#c9cfe0').line(x, 15, x, 25, '#c9cfe0').rect(x - 1, 19, 2, 2, '#3a3d55');
    }
    p.line(9, 20, 14, 9, '#2fa58b', 2).line(14, 10, 25, 9, '#2fa58b', 2).line(9, 20, 18, 20, '#2fa58b', 2).line(18, 20, 14, 10, '#2fa58b', 2).line(18, 20, 25, 10, '#2fa58b', 2).line(28, 20, 24, 5, '#2fa58b', 2);
    p.rect(10, 6, 8, 3, WOOD_D).rect(22, 3, 7, 2, '#3a3d55').block(27, 5, 9, 7, '#c79263').ell(18, 20, 2.5, 2.5, GOLD).rect(29, 3, 2, 2, RED).rect(32, 3, 2, 2, GOLD);
    return still(p.shadow(19, 27, 17, 1.6));
  },
  bateau: () => {
    const p = new Pix(52, 52).rect(24, 4, 2, 34, WOOD_D).poly([[27, 5], [44, 32], [27, 32]], '#ffffff').poly([[22, 9], [22, 32], [9, 32]], '#ffb35c').rect(27, 24, 13, 2, RED).rect(20, 2, 5, 3, RED);
    return still(boatHull(p, 4, 36, 44).outline().shadow(26, 47, 24, 2.5));
  },
  scene: () => anim(2, 3, (f) => {
    const p = new Pix(68, 60).rect(4, 6, 60, 36, '#4a3f73').rect(4, 6, 60, 4, '#6f63a3').rect(3, 4, 3, 40, '#8d8fa3').rect(62, 4, 3, 40, '#8d8fa3').rect(3, 3, 62, 3, '#c9cfe0');
    const c = f ? ['#ff9fc0', '#ffe28a', '#7cd6ff'] : ['#7cd6ff', '#ff9fc0', '#ffe28a'];
    [16, 34, 52].forEach((x, i) => p.poly([[x - 1, 10], [x + 2, 10], [x + 8, 42], [x - 7, 42]], mix('#4a3f73', c[i], 0.45)).rect(x - 2, 6, 5, 4, c[i]));
    p.rect(2, 42, 64, 14, '#a8734a').rect(2, 42, 64, 2, '#d3a372').rect(2, 49, 64, 1, WOOD_D);
    p.block(7, 28, 11, 14, '#33384f').ell(12, 32, 2.5, 2.5, '#7d85a3').ell(12, 38, 3, 3, '#7d85a3').block(50, 28, 11, 14, '#33384f').ell(55, 32, 2.5, 2.5, '#7d85a3').ell(55, 38, 3, 3, '#7d85a3');
    p.rect(33, 26, 2, 16, '#d5dbea').rect(30, 41, 8, 1, '#d5dbea').ball(34, 24, 2.6, 2.6, '#d5dbea');
    return p.outline().shadow(34, 56, 33, 3);
  }, { x: 34, y: 28, r: 46, c: '#6a3aa0' }),
  trophee: () => still(new Pix(32, 36).rect(8, 28, 16, 5, '#5b6076').rect(8, 28, 16, 1, '#8d93ab').rect(14, 21, 4, 7, darker(GOLD)).rect(11, 26, 10, 2, GOLD).ell(6.5, 9, 4, 4.5, GOLD).ell(25, 9, 4, 4.5, GOLD).ell(6.5, 9, 2, 2.5, '#c98a1e').ell(25, 9, 2, 2.5, '#c98a1e')
    .ell(16, 14, 8, 8.5, GOLD).rect(8, 3, 17, 11, GOLD).rect(8, 3, 17, 2, '#ffe9a6').rect(10, 6, 3, 9, '#ffe9a6').rect(21, 5, 3, 12, '#cf9322').outline().shadow(16, 33, 12, 2), { x: 16, y: 10, r: 20, c: '#8a6418' }),
  fusee: () => anim(2, 6, (f) => {
    const p = new Pix(32, 50).poly([[16, 2], [23, 14], [23, 36], [9, 36], [9, 14]], '#f4f7fd').rect(19, 14, 4, 22, '#c9d3e8').poly([[16, 2], [22, 13], [10, 13]], RED).poly([[9, 24], [9, 38], [3, 42], [4, 32]], RED).poly([[23, 24], [23, 38], [29, 42], [28, 32]], darker(RED, 0.2));
    p.ell(16, 20, 4, 4, '#3a4f7a').ell(16, 20, 2.8, 2.8, '#7cd6ff').rect(9, 30, 14, 2, BLUE).rect(11, 36, 10, 3, '#5b6076');
    p.poly([[12, 39], [21, 39], [16.5, 46 + f * 2]], '#f79a32').poly([[14, 39], [19, 39], [16.5, 43 + f]], '#ffe27a');
    return p.outline().shadow(16, 46, 13, 2.4);
  }, { x: 16, y: 41, r: 22, c: '#b8561c' }),
  ordinateur: () => still(new Pix(36, 34).rect(2, 23, 32, 3, WOOD).rect(4, 26, 3, 6, WOOD_D).rect(29, 26, 3, 6, WOOD_D).block(7, 3, 22, 16, '#3a4260').rect(9, 5, 18, 12, '#2c6e9b')
    .rect(11, 7, 8, 1, '#a7f0c5').rect(11, 9, 12, 1, '#ffe28a').rect(13, 11, 9, 1, '#ff9fc0').rect(11, 13, 6, 1, '#a7f0c5').rect(16, 19, 4, 3, '#5b6484').rect(9, 21, 15, 2, '#d5dbea').block(28, 17, 5, 6, RED).outline().shadow(18, 31, 16, 2)),
  livre: () => still(new Pix(34, 30).block(4, 20, 26, 6, '#3b7fc4').rect(6, 22, 23, 2, CREAM).block(6, 14, 24, 6, '#58b368').rect(8, 16, 21, 2, CREAM).poly([[17, 5], [4, 3], [3, 12], [17, 14]], CREAM).poly([[17, 5], [30, 3], [31, 12], [17, 14]], '#ffffff')
    .rect(17, 5, 1, 9, '#bcae95').rect(7, 6, 7, 1, '#b9ab93').rect(7, 9, 7, 1, '#b9ab93').rect(21, 6, 7, 1, '#b9ab93').rect(21, 9, 5, 1, '#b9ab93').outline().shadow(17, 26, 15, 2)),
  table: () => still(new Pix(52, 34).rect(7, 22, 3, 9, WOOD_D).rect(42, 22, 3, 9, WOOD_D).ell(26, 18, 23, 7, '#ffffff').ell(26, 16, 23, 7, '#f7eedd').rect(5, 19, 3, 5, '#ffffff').ell(14, 15, 5, 2.5, '#d5dbea').ell(14, 14.5, 3, 1.5, '#e98a2d').ell(38, 15, 5, 2.5, '#d5dbea').ell(38, 14.5, 3, 1.5, '#58b368')
    .rect(24, 4, 4, 11, '#3f8f5e').rect(25, 1, 2, 4, '#3f8f5e').rect(24, 8, 4, 4, CREAM).rect(31, 8, 3, 4, '#d9483b').rect(32, 12, 1, 3, '#d5dbea').rect(19, 8, 3, 4, '#d9483b').rect(20, 12, 1, 3, '#d5dbea').outline().shadow(26, 31, 22, 2)),
  coeur: () => still(new Pix(32, 36).rect(7, 28, 18, 5, '#aeb6cc').rect(7, 28, 18, 1, '#e3e8f5').rect(11, 25, 10, 3, '#c3cbe0').ball(10.5, 10, 7, 7, '#ee5a72').ball(21.5, 10, 7, 7, '#ee5a72').poly([[4, 12], [28, 12], [16, 26]], '#ee5a72')
    .poly([[28, 13], [17, 26], [16, 24], [24, 13]], '#c23f5c').rect(7, 6, 3, 3, '#ffd2da').rect(6, 8, 2, 3, '#ffd2da').outline().shadow(16, 33, 13, 2)),
  landau: () => {
    const p = new Pix(36, 34).ell(17, 14, 13, 11, '#7cb8e6');
    for (let y = 3; y < 14; y++) for (let x = 0; x < 16; x++) p.d[y * 36 + x] = 0;
    p.ell(17, 16, 14, 9, '#5a9fd6').rect(3, 13, 28, 3, CREAM);
    for (let y = 3; y < 13; y++) for (let x = 0; x < 16; x++) p.d[y * 36 + x] = 0;
    p.line(31, 14, 34, 6, '#5b6484', 2).ell(12, 12, 3.5, 3, '#f7d3b4').rect(11, 12, 1, 1, INK).rect(14, 12, 1, 1, INK);
    wheel(p, 9, 28, 4); wheel(p, 25, 28, 4);
    return still(p.outline().shadow(17, 32, 14, 1.6));
  },
  chat: () => anim(2, 1.5, (f) => {
    const p = new Pix(32, 32), c = '#e9973f';
    p.ell(17, 23, 9, 7.5, c).ell(15, 26, 5, 4.5, CREAM).poly([[6, 2], [11, 7], [6, 12]], c).poly([[21, 2], [21, 12], [16, 7]], c).ell(13.5, 12, 8.5, 7, c).rect(12, 5, 1, 4, darker(c)).rect(15, 5, 1, 4, darker(c));
    p.rect(9, 11, 2, f ? 1 : 3, INK).rect(16, 11, 2, f ? 1 : 3, INK).rect(13, 14, 2, 1, '#ee5a72').rect(12, 28, 3, 2, CREAM).rect(17, 28, 3, 2, CREAM);
    p.line(25, 26, 28, 18 - f, c, 3).rect(27, 15 - f, 3, 3, CREAM).rect(23, 19, 3, 1, darker(c)).rect(23, 22, 3, 1, darker(c));
    return p.outline().shadow(16, 30, 12, 1.8);
  }),
  stade: () => anim(2, 2, (f) => {
    const p = new Pix(76, 62), shirts = [RED, CREAM, BLUE, GOLD, '#ffffff', '#33406a'];
    // Projecteurs du fond, puis le mur extérieur, plus haut devant.
    for (const x of [9, 65]) p.rect(x, 8, 2, 24, '#8d93ab').rect(x - 4, 3, 10, 6, '#5b6484').rect(x - 3, 4, 8, 1, '#fff6c9').rect(x - 3, 6, 8, 1, '#fff6c9');
    p.ell(38, 40, 35, 17, '#aeb6cc').rect(3, 28, 71, 12, '#aeb6cc').ell(38, 28, 35, 17, '#e3e8f5');
    // Tribunes : un spectateur tous les deux pixels, qui change de place d'une image à l'autre.
    p.ell(38, 28, 33, 15, '#4a5578');
    for (let y = 14; y < 43; y += 2) for (let x = 6; x < 71; x += 2) {
      if (((x - 38) / 32) ** 2 + ((y - 28) / 14) ** 2 < 1) p.px(x + ((y >> 1) % 2), y + ((x * 7 + y * 3) % 5 === f ? -1 : 0), shirts[(x * 5 + y * 11 + (x * y) % 7) % 6]);
    }
    // Pelouse tondue en bandes et ses lignes.
    p.ell(38, 28, 23, 9.5, '#c9704a').rect(20, 21, 37, 15, '#5fb04f');
    for (let x = 20; x < 57; x += 8) p.rect(x, 21, 4, 15, '#7cc564');
    p.rect(21, 22, 35, 1, '#ffffff').rect(21, 34, 35, 1, '#ffffff').rect(21, 22, 1, 13, '#ffffff').rect(55, 22, 1, 13, '#ffffff').rect(38, 22, 1, 13, '#ffffff');
    p.rect(22, 26, 4, 1, '#ffffff').rect(22, 30, 4, 1, '#ffffff').rect(25, 26, 1, 5, '#ffffff').rect(51, 26, 4, 1, '#ffffff').rect(51, 30, 4, 1, '#ffffff').rect(51, 26, 1, 5, '#ffffff');
    p.rect(37, 25, 3, 1, '#ffffff').rect(37, 31, 3, 1, '#ffffff').rect(35, 27, 1, 3, '#ffffff').rect(41, 27, 1, 3, '#ffffff');
    // Façade : arches et grande entrée.
    for (const [x, y] of [[8, 41], [16, 45], [24, 47], [49, 47], [57, 45], [65, 41]]) p.rect(x, y, 4, 7, '#5b6484').rect(x + 1, y - 1, 2, 1, '#5b6484');
    p.rect(31, 43, 15, 4, RED).rect(33, 44, 11, 1, CREAM).rect(33, 48, 11, 8, '#33384f').rect(38, 48, 1, 8, '#8d93ab');
    return p.outline().shadow(38, 56, 36, 4);
  }, { x: 38, y: 24, r: 46, c: '#7a6a2c' }),
  cravate: () => {
    const p = new Pix(32, 44), c = '#c8344a';
    p.rect(8, 37, 16, 5, '#5b6076').rect(8, 37, 16, 1, '#8d93ab');
    p.poly([[13, 11], [19, 11], [23, 29], [16, 37], [9, 29]], c);
    // Rayures en biais, seulement sur le tissu.
    for (let y = 11; y < 37; y++) for (let x = 8; x < 24; x++) if (p.get(x, y) && (x + y) % 8 < 2) p.px(x, y, GOLD);
    for (let y = 12; y < 36; y++) for (let x = 23; x > 8; x--) if (p.get(x, y)) { p.px(x, y, darker(c)); break; }
    p.poly([[11, 4], [21, 4], [19, 11], [13, 11]], lighter(c, 0.12)).rect(13, 10, 6, 1, darker(c, 0.4)).rect(13, 5, 2, 3, lighter(c, 0.5));
    // Col de chemise.
    p.poly([[4, 2], [12, 2], [14, 5], [8, 12]], '#ffffff').poly([[28, 2], [20, 2], [18, 5], [24, 12]], '#dfe6f3').rect(11, 1, 10, 2, '#c9d3e8');
    return still(p.outline().shadow(16, 41, 12, 2));
  },
};

/** Dessine chaque sprite une seule fois, à la demande. */
export function createSprites() {
  const cache = new Map<string, Sprite>();
  const memo = (key: string, make: () => Sprite) => {
    let s = cache.get(key);
    if (!s) cache.set(key, (s = make()));
    return s;
  };
  const snowy = (z: number) => z === 0 || z === 11;
  const spriteFor = (t: Thing): Sprite => {
    const z = t.zone, v = t.variant;
    if (t.kind in DECOR_ART) return memo(t.kind, DECOR_ART[t.kind as Decor]);
    const own = TREES[t.kind];
    if (own) return memo(`${t.kind}-${v % 3}`, () => still(tree(own.k, GREENS[own.g] ?? [], !!own.snow, v % 3)));
    switch (t.kind) {
      case 'tree': {
        const pick = FOREST[z][v % FOREST[z].length], seed = v % 3;
        return memo(`tree-${pick.k}-${pick.g}-${!!pick.snow}-${seed}`, () => still(tree(pick.k, GREENS[pick.g] ?? [], !!pick.snow, seed)));
      }
      case 'bush': {
        const tones = [GREENS.winter, GREENS.pine, GREENS.spring, GREENS.spring, GREENS.may, GREENS.june, GREENS.june, GREENS.pine, GREENS.olive, GREENS.orange, GREENS.red, GREENS.winter][z];
        const berry = [undefined, undefined, undefined, '#ffb9cf', '#ef5a5a', undefined, '#ff7f5c', undefined, '#7b4a9e', undefined, undefined, undefined][z];
        return memo(`bush-${z}`, () => still(bush(tones, snowy(z), berry)));
      }
      case 'rock': return memo(`rock-${snowy(z)}`, () => still(rock(snowy(z))));
      case 'sign': return memo(`sign-${snowy(z)}`, () => still(sign(snowy(z))));
      case 'lamp': return memo(`lamp-${snowy(z)}`, () => still(lamp(snowy(z)), { x: 8, y: 8, r: 30, c: '#a8741c' }));
      case 'cottage': return memo(`cottage-${z}`, () => still(snowy(z) ? house({ wall: '#c08a5e', roof: '#7a5a64', snow: true, lit: true }) : house({ wall: '#cfc6c0', roof: '#5f6f8f', lit: true }), { x: 34, y: 42, r: 46, c: '#a8741c' }));
      case 'stall': return memo(`stall-${z}-${v % 2}`, () => still(stall(v % 2 ? RED : '#2f9a6b', snowy(z))));
      case 'garland': return memo('garland', () => still(garland()));
      case 'fountain': return memo('fountain', () => anim(3, 6, fountain));
      case 'kiosk': return memo('kiosk', () => still(kiosk()));
      case 'snowman': return memo('snowman', () => still(snowman()));
      case 'scarecrow': return memo('scarecrow', () => still(scarecrow()));
      case 'bench': return memo('bench', () => still(bench()));
      case 'parasol': return memo(`parasol-${v % 3}`, () => still(parasol([RED, BLUE, '#2fa58b'][v % 3])));
      case 'campTent': return memo(`campTent-${v % 2}`, () => still(campTent(v % 2 ? '#4f9d8f' : '#d9684a', true), { x: 26, y: 24, r: 34, c: '#a8741c' }));
      case 'boat': return memo('boat', () => still(boatHull(new Pix(52, 20), 4, 5, 44).rect(14, 7, 4, 3, WOOD_D).rect(30, 7, 4, 3, WOOD_D).outline()));
      case 'summary': return memo('summary', () => anim(4, 2, (i) => clockTower([-1, 0, 1, 0][i]), { x: 38, y: 50, r: 46, c: '#7a5518' }));
      default: return memo(`${t.kind}-${v % 6}`, () => still(ROWS[t.kind](v)));
    }
  };
  return { spriteFor };
}
