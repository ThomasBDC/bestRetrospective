import type { ElementCarte, Retro } from '../../../retro/types';
import { ASSET, DECOR_SIZE, FLAVOR, footprint, type Asset } from './catalog';
import { noiseField, rng } from './noise';

export const TILE = 16;
export const ZW = 28;
export const ZH = 20;
export const W = ZW * 4;
export const H = ZH * 3;

export const Mat = { Ground: 0, Path: 1, Sand: 2, Water: 3, Ice: 4, Cliff: 5, Deck: 6, Stairs: 7, Plaza: 8, Soil: 9, Fall: 10 } as const;

export interface Thing {
  kind: string;
  /** Emprise au sol, en tuiles. */
  x: number; y: number; w: number; h: number;
  zone: number;
  variant: number;
  role?: 'event' | 'npc' | 'sign' | 'summary' | 'flavor';
  /** Indice dans retro.evenements (souvenirs et personnages qui les accompagnent). */
  event?: number;
  /** Indice dans evenement.paroles. */
  parole?: number;
  /** Indice dans retro.carte, pour les objets posés à la main. */
  element?: number;
}

export interface Decal { kind: string; x: number; y: number; variant: number }
export interface Tile { x: number; y: number }

export interface World {
  mat: Uint8Array;
  solid: Uint8Array;
  /** Indice dans things de l'élément interactif présent sur chaque tuile, ou -1. */
  thingAt: Int16Array;
  things: Thing[];
  decals: Decal[];
  /** Point d'arrivée dans chaque mois, sur le chemin. */
  spawns: Tile[];
  /** Le chemin principal, de janvier à décembre. */
  route: Tile[];
  /** Souvenirs qui n'ont pas trouvé de place au sol : le panneau du mois et le carnet y donnent accès. */
  unplaced: number[];
  /** Souvenirs posés à la main qu'on ne peut pas rejoindre à pied. */
  unreachable: number[];
}

/** Le chemin serpente : janvier→avril vers la droite, mai→août vers la gauche, septembre→décembre vers la droite. */
export function zoneOrigin(m: number): Tile {
  const row = Math.floor(m / 4);
  const col = row === 1 ? 3 - (m % 4) : m % 4;
  return { x: col * ZW, y: row * ZH };
}

export function zoneAt(x: number, y: number): number {
  const row = y < 20 ? 0 : y < 40 ? 1 : 2;
  const col = Math.max(0, Math.min(3, Math.floor(x / ZW)));
  return row * 4 + (row === 1 ? 3 - col : col);
}

const EAST = 98;
const WEST = 13;
const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
/** 1 au cœur de la plage de juillet, 0 loin de là. */
const beach = (x: number) => smooth((x - 25) / 6) * smooth((58 - x) / 6);

export function pathY(row: number, x: number): number {
  const wave = Math.round(1.4 * Math.sin(x * 0.19 + row * 2));
  return row === 0 ? 10 + wave : row === 1 ? Math.round(28 + wave - 2 * beach(x)) : 49 + wave;
}

const at = (x: number, y: number) => y * W + x;
const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;

/** Le relief et le chemin principal : la partie du monde qui ne change jamais. */
export function buildTerrain(): { mat: Uint8Array; route: Tile[] } {
  const mat = new Uint8Array(W * H);
  const n = noiseField(7, 8);
  // ——— Relief : falaise entre les rangées 1 et 2, mer entre les rangées 2 et 3 ———
  for (let x = 0; x < W; x++) {
    const top = n(x * 2, 9) > 0.5 ? 18 : 19;
    for (let y = top; y <= 20; y++) mat[at(x, y)] = Mat.Cliff;
    const shore = Math.round(37 + (n(x * 3, 70) - 0.5) * 2 - 3.4 * beach(x));
    const south = Math.round(41 + (n(x * 3, 140) - 0.5) * 2);
    for (let y = shore; y <= south; y++) mat[at(x, y)] = Mat.Water;
    for (let y = Math.round(shore - 5 * beach(x)); y < shore; y++) mat[at(x, y)] = Mat.Sand;
  }
  // Ruisseau de mars, qui tombe en cascade et traverse juin jusqu'à la mer.
  for (let y = 0; y < 40; y++) {
    // Tout droit dans la falaise, pour une cascade d'un seul tenant.
    const sx = 64 + (y > 16 && y < 22 ? 0 : Math.round(1.2 * Math.sin(y * 0.35)));
    for (let x = sx; x < sx + 2; x++) mat[at(x, y)] = mat[at(x, y)] === Mat.Cliff ? Mat.Fall : Mat.Water;
  }
  const ellipse = (cx: number, cy: number, rx: number, ry: number, m: number) => {
    for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
      if (((x - cx) / (rx + 0.4)) ** 2 + ((y - cy) / (ry + 0.4)) ** 2 <= 1) mat[at(x, y)] = m;
    }
  };
  ellipse(21, 15, 4, 1, Mat.Ice);
  ellipse(101, 50, 7, 4, Mat.Plaza);

  // ——— Chemin principal ———
  const route: Tile[] = [];
  const walk = (x: number, y: number) => {
    route.push({ x, y });
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = at(x + dx, y + dy);
      if (mat[i] === Mat.Water) mat[i] = Mat.Deck;
      else if (mat[i] === Mat.Cliff) mat[i] = Mat.Stairs;
      else if (mat[i] !== Mat.Deck && mat[i] !== Mat.Plaza && mat[i] !== Mat.Stairs) mat[i] = Mat.Path;
    }
  };
  const along = (row: number, from: number, to: number) => {
    const dir = Math.sign(to - from);
    let y = pathY(row, from);
    for (let x = from; x !== to + dir; x += dir) {
      const next = pathY(row, x);
      while (y !== next) { walk(x, y); y += Math.sign(next - y); }
      walk(x, y);
    }
  };
  const down = (x: number, from: number, to: number) => { for (let y = from + 1; y < to; y++) walk(x, y); };
  along(0, 4, EAST);
  down(EAST, pathY(0, EAST), pathY(1, EAST));
  along(1, EAST, WEST);
  down(WEST, pathY(1, WEST), pathY(2, WEST));
  along(2, WEST, 98);
  // Le ponton de la plage.
  for (let y = 32; y <= 37; y++) if (mat[at(46, y)] === Mat.Water || mat[at(46, y)] === Mat.Sand) mat[at(46, y)] = Mat.Deck;
  return { mat, route };
}

/** Un objet peut-il tenir ici ? Le chemin principal, la falaise et l'eau restent libres. */
export function fitsTerrain(terrain: Uint8Array, a: Asset, x: number, y: number): boolean {
  if (!inside(x, y) || !inside(x + a.w - 1, y + a.h - 1)) return false;
  return footprint(a, x, y).every((c) => {
    const m = terrain[at(c.x, c.y)];
    return m === Mat.Ground || m === Mat.Sand || m === Mat.Ice || m === Mat.Plaza || (m === Mat.Water && !!a.eau);
  });
}

/** Le monde du jeu. `auto` place les événements qui n'ont pas d'objet sur la carte faite à la main. */
export function buildWorld(retro: Retro, auto = true): World {
  const { mat, route } = buildTerrain();
  const terrain = mat.slice();
  const { carte } = retro;
  const solid = new Uint8Array(W * H);
  /** Tuiles où plus rien de solide ne doit être posé. */
  const kept = new Uint8Array(W * H);
  const thingAt = new Int16Array(W * H).fill(-1);
  const things: Thing[] = [];
  const decals: Decal[] = [];
  const unplaced: number[] = [], unreachable: number[] = [];
  const rand = rng(2026);
  const n = noiseField(7, 8);

  const isPath = (i: number) => mat[i] === Mat.Path || mat[i] === Mat.Deck || mat[i] === Mat.Stairs || mat[i] === Mat.Plaza;
  for (let i = 0; i < W * H; i++) {
    if (mat[i] === Mat.Water || mat[i] === Mat.Cliff || mat[i] === Mat.Fall) solid[i] = 1;
    if (isPath(i) || mat[i] === Mat.Ice) kept[i] = 1;
  }

  // ——— Pose des éléments ———
  const put = (kind: string, x: number, y: number, w = 1, h = 1, extra: Partial<Thing> = {}): Thing => {
    const t: Thing = { kind, x, y, w, h, zone: zoneAt(x, y), variant: Math.floor(rand() * 1e6), ...extra };
    const id = things.push(t) - 1;
    const cells = footprint(ASSET.get(kind) ?? { type: kind, nom: '', groupe: 'Souvenirs', w, h }, x, y);
    for (const c of cells) {
      solid[at(c.x, c.y)] = 1;
      kept[at(c.x, c.y)] = 1;
      if (t.role) thingAt[at(c.x, c.y)] = id;
    }
    return t;
  };
  const keep = (x: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (inside(i, j)) kept[at(i, j)] = 1;
  };
  const free = (x: number, y: number, w: number, h: number, sand = true) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      if (!inside(i, j) || solid[at(i, j)] || kept[at(i, j)]) return false;
      if (mat[at(i, j)] !== Mat.Ground && !(sand && mat[at(i, j)] === Mat.Sand)) return false;
    }
    return true;
  };
  /** Pose un arbre s'il ne cache ni chemin ni souvenir (le feuillage couvre deux rangées au-dessus du pied). */
  const tree = (x: number, y: number, force = false) => {
    if (!inside(x + 1, y) || !free(x, y, 2, 1)) return false;
    if (!force) for (let j = Math.max(0, y - 2); j < y; j++) if (kept[at(x, j)] || kept[at(x + 1, j)]) return false;
    put('tree', x, y, 2, 1);
    return true;
  };
  const field = (kind: string, x: number, y: number, w: number, h: number, step = 1, soil = true) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const cell = at(x + i, y + j);
      if (mat[cell] !== Mat.Ground || solid[cell]) continue;
      if (soil) mat[cell] = Mat.Soil;
      kept[cell] = 1;
      if (j % step === 0) put(kind, x + i, y + j, 1, 1, { variant: j / step });
    }
    keep(x - 1, y - 1, w + 2, h + 2);
  };
  const landmark = (kind: string, x: number, y: number, w = 1, h = 1) => {
    put(kind, x, y, w, h, { role: 'flavor' });
    keep(x - 1, y - 1, w + 2, h + 2);
  };
  const lamp = (x: number, y: number) => { if (free(x, y, 1, 1)) { put('lamp', x, y); keep(x, y - 2, 1, 2); } };

  const sealEdges = () => {
    for (let i = 0; i < W * H; i++) {
      const x = i % W, y = Math.floor(i / W);
      if ((x < 2 || x >= W - 2 || y < 2 || y >= H - 1) && !isPath(i)) solid[i] = 1;
    }
  };
  if (!carte) {
    // Bords du monde et haies entre les mois : on ne passe que par le chemin.
    for (let x = 0; x < W; x += 2) { tree(x, 1, true); tree(x, H - 1, true); }
    for (const x of [0, W - 2]) for (let y = 3; y < H; y += 2) tree(x, y, true);
    sealEdges();
    for (let row = 0; row < 3; row++) for (const x of [ZW, ZW * 2, ZW * 3]) {
      const gate = pathY(row, x);
      for (let y = row * ZH + 1; y < (row + 1) * ZH; y++) {
        if (Math.abs(y - gate - 0.5) < 3) continue;
        if ((y & 1) === 1) tree(x - 1, y, true);
        for (const i of [x - 1, x]) if (mat[at(i, y)] !== Mat.Sand) solid[at(i, y)] = 1;
      }
    }

    // ——— Repères de chaque mois ———
    landmark('cottage', 5, 5, 4, 2);
    landmark('snowman', 15, 15);
    landmark('stall', 32, 5, 3, 1);
    landmark('stall', 48, 15, 3, 1);
    for (let x = 31; x < 54; x += 6) { const y = pathY(0, x) - 2; if (free(x, y, 6, 1)) { put('garland', x, y, 6, 1); keep(x, y, 6, 1); } }
    field('sprout', 72, 14, 7, 3);
    field('tulip', 87, 14, 8, 3);
    landmark('fountain', 88, 32, 3, 2);
    put('bench', 86, 33, 1, 1); put('bench', 92, 33, 1, 1);
    field('lavender', 71, 32, 8, 3, 1);
    landmark('kiosk', 74, 23, 4, 2);
    for (const [x, y] of [[34, 31], [40, 32], [50, 31]]) if (free(x, y, 1, 1)) put('parasol', x, y);
    put('boat', 43, 36, 3, 1, { role: 'flavor' });
    put('campTent', 3, 25, 3, 1); put('campTent', 7, 23, 3, 1);
    field('sunflower', 18, 33, 7, 2, 1, false);
    field('vine', 3, 46, 8, 7, 2);
    field('pumpkin', 45, 54, 7, 3, 2);
    landmark('scarecrow', 42, 55);
    landmark('cottage', 60, 43, 4, 2);
    for (let x = 58; x < 83; x += 6) lamp(x, pathY(2, x) - 1);
    put('summary', 99, 47, 4, 2, { role: 'summary' });
    keep(97, 42, 8, 5);
    for (const [x, y] of [[94, 46], [108, 46], [94, 54], [108, 54]]) lamp(x, y);
    landmark('cottage', 87, 43, 4, 2);
    put('bench', 96, 48); put('bench', 105, 48);
  } else {
    // ——— Carte faite à la main ———
    sealEdges();
    const used = new Uint8Array(W * H);
    carte.forEach((c, element) => {
      const a = ASSET.get(c.type);
      const cells = a ? footprint(a, c.x, c.y) : [];
      if (!a || !fitsTerrain(terrain, a, c.x, c.y) || cells.some((t) => used[at(t.x, t.y)])) return console.warn('carte.json : objet impossible à poser', c);
      for (const t of cells) used[at(t.x, t.y)] = 1;
      const event = c.evenement ? retro.evenements.findIndex((e) => e.id === c.evenement) : -1;
      const role = c.type === 'sign' ? 'sign' : c.type === 'summary' ? 'summary' : event >= 0 ? 'event' : FLAVOR[c.type] ? 'flavor' : undefined;
      put(c.type, c.x, c.y, a.w, a.h, {
        role, element, variant: c.v,
        ...(role === 'event' ? { event } : {}),
        ...(role === 'sign' && c.mois ? { zone: c.mois - 1 } : {}),
      });
    });
    // La terre labourée suit les cultures, et relie les rangs espacés d'une tuile.
    const crop = new Map(things.filter((t) => ASSET.get(t.kind)?.terre).map((t) => [at(t.x, t.y), t.kind]));
    for (let i = 0; i < W * H; i++) {
      if (mat[i] === Mat.Ground && (crop.has(i) || (crop.has(i - W) && crop.get(i - W) === crop.get(i + W)))) { mat[i] = Mat.Soil; kept[i] = 1; }
    }
    if (!things.some((t) => t.role === 'summary')) put('summary', 99, 47, 4, 2, { role: 'summary' });
  }

  // ——— Panneaux d'entrée ———
  const spawns: Tile[] = [];
  for (let m = 0; m < 12; m++) {
    const o = zoneOrigin(m), row = Math.floor(m / 4);
    const mine = things.find((t) => t.role === 'sign' && t.zone === m);
    const [tx, ty] = m === 4 ? [EAST - 1, 23] : m === 8 ? [WEST - 1, 44]
      : row === 1 ? [o.x + ZW - 4, pathY(1, o.x + ZW - 4) - 1] : [o.x + 4, pathY(row, o.x + 4) - 1];
    const spot = mine ?? nearest(tx, ty, (x, y) => zoneAt(x, y) === m && free(x, y, 1, 1) && isPath(at(x, y + 1)))
      ?? nearest(tx, ty, (x, y) => zoneAt(x, y) === m && free(x, y, 1, 1))!;
    if (!mine) put('sign', spot.x, spot.y, 1, 1, { role: 'sign', zone: m });
    spawns.push(route.filter((p) => zoneAt(p.x, p.y) === m)
      .reduce((a, b) => (dist(b, spot.x, spot.y + 1) < dist(a, spot.x, spot.y + 1) ? b : a)));
  }

  // ——— Souvenirs : répartis dans le sens de la marche, en alternant les deux côtés du chemin ———
  /** Tuiles dont dépend un accès : rien de solide ne doit plus s'y poser. */
  const trod = new Uint8Array(W * H);
  const joinRoad = (from: Tile, carve = true) => {
    if (solid[at(from.x, from.y)]) return false;
    const prev = new Map<number, number>([[at(from.x, from.y), -1]]);
    const queue = [at(from.x, from.y)];
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      if (isPath(i)) {
        for (let j = i; j !== -1; j = prev.get(j)!) { if (carve && mat[j] === Mat.Ground) mat[j] = Mat.Path; kept[j] = trod[j] = 1; }
        return true;
      }
      for (const d of [W, -W, 1, -1]) if (i + d >= 0 && i + d < W * H && !solid[i + d] && !prev.has(i + d)) { prev.set(i + d, i); queue.push(i + d); }
    }
    return false;
  };
  const hosts: { index: number; x: number; y: number; w: number }[] = [];
  // Ceux de la carte d'abord : on trace un sentier jusqu'à eux, par-devant si possible.
  const placed = new Set<number>();
  for (const t of things.filter((x) => x.role === 'event')) {
    const mid = t.x + (t.w >> 1), fronts: Tile[] = [{ x: mid, y: t.y + t.h }];
    for (let i = 0; i < t.w; i++) fronts.push({ x: t.x + i, y: t.y + t.h });
    for (let j = t.h - 1; j >= 0; j--) fronts.push({ x: t.x - 1, y: t.y + j }, { x: t.x + t.w, y: t.y + j });
    for (let i = 0; i < t.w; i++) fronts.push({ x: t.x + i, y: t.y - 1 });
    placed.add(t.event!);
    if (fronts.some((f) => inside(f.x, f.y) && joinRoad(f))) hosts.push({ index: t.event!, x: t.x, y: t.y + t.h - 1, w: t.w });
    else unreachable.push(t.event!);
    keep(t.x - 1, t.y - 1, t.w + 2, t.h + 2);
  }
  for (const month of retro.mois) {
    const o = zoneOrigin(month.index), row = Math.floor(month.index / 4);
    const list = auto ? month.evenements.filter((e) => !placed.has(retro.evenements.indexOf(e))) : [];
    list.forEach((e, k) => {
      const index = retro.evenements.indexOf(e);
      const [w, h] = DECOR_SIZE[e.decor];
      const t = (k + 0.7) / (list.length + 0.4);
      const tx = o.x + (row === 1 ? ZW * (1 - t) : ZW * t) - w / 2;
      const ty = pathY(row, Math.round(tx)) + (k % 2 ? 5 : -4) - h + 1;
      const fits = (x: number, y: number) => x >= o.x + 2 && x + w <= o.x + ZW - 2 && zoneAt(x, y) === month.index
        && Math.abs(y + h / 2 - pathY(row, x + (w >> 1))) > 2;
      // Une rangée d'avance derrière, une devant pour s'approcher, une colonne de chaque côté pour les personnages.
      const spot = nearest(tx, ty, (x, y) => fits(x, y) && free(x - 1, y - 1, w + 2, h + 2))
        // Mois chargé : on se contente de la place de l'objet et de l'accès devant lui.
        ?? nearest(tx, ty, (x, y) => fits(x, y) && free(x, y, w, h) && !solid[at(x + (w >> 1), y + h)]);
      if (!spot) return unplaced.push(index);
      const front = { x: spot.x + (w >> 1), y: spot.y + h };
      const mark = things.length;
      put(e.decor, spot.x, spot.y, w, h, { role: 'event', event: index });
      if (!joinRoad(front)) {
        // Coin enclavé : on retire l'objet.
        things.length = mark;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          solid[at(spot.x + i, spot.y + j)] = 0;
          thingAt[at(spot.x + i, spot.y + j)] = -1;
        }
        return unplaced.push(index);
      }
      keep(spot.x - 1, spot.y - 1, w + 2, h + 2);
      hosts.push({ index, x: spot.x, y: spot.y + h - 1, w });
    });
  }
  // Les personnages viennent en dernier, là où ils ne barrent aucun accès et où l'on peut les rejoindre.
  for (const { index, x: hx, y, w } of hosts) {
    retro.evenements[index].paroles.slice(0, 2).forEach((_, p) => {
      const x = p === 0 ? hx + w : hx - 1, i = at(x, y);
      if (!inside(x, y) || solid[i] || trod[i] || isPath(i)) return;
      solid[i] = 1;
      if ([[x, y + 1], [x + 1, y], [x - 1, y], [x, y - 1]].some(([a, b]) => inside(a, b) && joinRoad({ x: a, y: b }, false))) put('npc', x, y, 1, 1, { role: 'npc', event: index, parole: p });
      else solid[i] = 0;
    });
  }

  // ——— Végétation ———
  if (!carte) {
    const DENSITY = [0.3, 0.2, 0.22, 0.4, 0.22, 0.14, 0.14, 0.4, 0.16, 0.5, 0.3, 0.28];
    for (let y = 3; y < H - 2; y++) for (let x = 2; x < W - 3; x++) {
      const m = zoneAt(x, y), grove = n(x * 5, y * 5 + 40);
      if (grove > 0.45 && rand() < DENSITY[m] && (mat[at(x, y)] !== Mat.Sand || rand() < 0.3)) tree(x, y);
    }
    for (let y = 2; y < H - 1; y++) for (let x = 2; x < W - 2; x++) {
      if (rand() < 0.035 && free(x, y, 1, 1)) put(rand() < 0.65 ? 'bush' : 'rock', x, y);
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const m = mat[at(x, y)];
    if (m !== Mat.Ground && m !== Mat.Sand) continue;
    // Un tirage par tuile : modifier un endroit ne change pas les fleurs d'ailleurs.
    const rand = rng(at(x, y) + 9000), patch = n(x * 9 + 30, y * 9);
    const count = m === Mat.Sand ? (rand() < 0.16 ? 1 : 0) : patch > 0.58 ? 3 : rand() < 0.45 ? 1 : 0;
    for (let k = 0; k < count; k++) {
      decals.push({
        kind: m === Mat.Sand ? 'shell' : patch > 0.58 && k < 2 ? 'flower' : 'tuft',
        x: x * TILE + 1 + Math.floor(rand() * 11), y: y * TILE + 2 + Math.floor(rand() * 10), variant: Math.floor(rand() * 1000),
      });
    }
  }
  return { mat, solid, thingAt, things, decals, spawns, route, unplaced, unreachable };
}

/** Les objets d'un monde sous forme de carte modifiable. */
export function toCarte(world: World, retro: Retro): ElementCarte[] {
  return world.things.filter((t) => t.role !== 'npc').map((t) => ({
    type: t.kind, x: t.x, y: t.y,
    // 12 : multiple commun de tous les nombres de variantes, le dessin reste donc le même.
    v: t.variant % 12,
    ...(t.role === 'sign' ? { mois: t.zone + 1 } : {}),
    ...(t.role === 'event' ? { evenement: retro.evenements[t.event!].id } : {}),
  }));
}

const dist = (p: Tile, x: number, y: number) => Math.abs(p.x - x) + Math.abs(p.y - y);

/** Tuile la plus proche de la cible qui satisfait le test, dans un rayon de la taille d'une zone. */
function nearest(tx: number, ty: number, ok: (x: number, y: number) => boolean): Tile | null {
  let best: Tile | null = null, bestCost = Infinity;
  const cx = Math.round(tx), cy = Math.round(ty);
  for (let y = Math.max(1, cy - ZH); y <= Math.min(H - 2, cy + ZH); y++) {
    for (let x = Math.max(1, cx - ZW); x <= Math.min(W - 2, cx + ZW); x++) {
      const cost = Math.abs(x - tx) + 1.3 * Math.abs(y - ty);
      if (cost < bestCost && ok(x, y)) { best = { x, y }; bestCost = cost; }
    }
  }
  return best;
}

/** Plus court trajet à pied. `goal` peut accepter plusieurs tuiles. Rend les tuiles à parcourir, départ exclu. */
export function findPath(world: World, from: Tile, goal: (x: number, y: number) => boolean): Tile[] | null {
  const prev = new Int32Array(W * H).fill(-2);
  const start = from.y * W + from.x;
  prev[start] = -1;
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], x = i % W, y = Math.floor(i / W);
    if (goal(x, y)) {
      const path: Tile[] = [];
      for (let j = i; j !== start; j = prev[j]) path.push({ x: j % W, y: Math.floor(j / W) });
      return path.reverse();
    }
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const nx = x + dx, ny = y + dy, j = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev[j] !== -2 || world.solid[j]) continue;
      prev[j] = i;
      queue.push(j);
    }
  }
  return null;
}

/** Tuiles qu'on peut rejoindre à pied depuis le départ. */
export function reachableTiles(world: World): Uint8Array {
  const seen = new Uint8Array(W * H), start = world.spawns[0].y * W + world.spawns[0].x, queue = [start];
  seen[start] = 1;
  for (let q = 0; q < queue.length; q++) {
    const x = queue[q] % W;
    for (const [d, ok] of [[1, x < W - 1], [-1, x > 0], [W, true], [-W, true]] as const) {
      const j = queue[q] + d;
      if (ok && j >= 0 && j < W * H && !seen[j] && !world.solid[j]) { seen[j] = 1; queue.push(j); }
    }
  }
  return seen;
}

/** Où atterrir quand on est lâché en (x, y) : la tuile autorisée la plus proche. */
export function landingTile(allowed: Uint8Array, x: number, y: number): Tile {
  const cx = Math.max(0, Math.min(W - 1, x)), cy = Math.max(0, Math.min(H - 1, y));
  let best = { x: cx, y: cy }, bestD = Infinity;
  for (let r = 0; r < W && r * r <= bestD; r++) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r || 1) {
      const tx = cx + i, ty = cy + j, d = i * i + j * j;
      if (d < bestD && tx >= 0 && ty >= 0 && tx < W && ty < H && allowed[ty * W + tx]) { best = { x: tx, y: ty }; bestD = d; }
    }
  }
  return best;
}
