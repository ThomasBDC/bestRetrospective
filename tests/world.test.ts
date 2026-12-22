import { describe, expect, it } from 'vitest';
import { DECORS, type Decor, type Retro } from '../src/retro/types';
import { parseRetro } from '../src/retro/load';
import { buildWorld, findPath, H, landingTile, Mat, reachableTiles, toCarte, W, zoneAt, type World } from '../src/modes/rpg/world/world';

function retroWith(perMonth: (m: number) => number, decor: (i: number) => Decor = (i) => DECORS[i % DECORS.length]): Retro {
  let i = 0;
  const evenements = Array.from({ length: 12 }, (_, m) => Array.from({ length: perMonth(m) }, (_, k) => ({
    date: `2026-${String(m + 1).padStart(2, '0')}-${String(k + 1).padStart(2, '0')}`,
    titre: `Événement ${m}-${k}`, decor: decor(i++), paroles: [{ qui: 'a', dit: 'Oui' }, { qui: 'a', dit: 'Non' }],
  }))).flat();
  return parseRetro('t', { titre: 'T', annee: 2026, personnages: [{ id: 'a', nom: 'A' }], evenements });
}

function unreachable(world: World) {
  const near = (t: { x: number; y: number; w: number; h: number }) => (x: number, y: number) =>
    (x >= t.x && x < t.x + t.w && (y === t.y - 1 || y === t.y + t.h)) || (y >= t.y && y < t.y + t.h && (x === t.x - 1 || x === t.x + t.w));
  return world.things.filter((t) => t.role && t.kind !== 'boat' && !findPath(world, world.spawns[0], near(t)))
    .map((t) => `${t.kind} ${t.x},${t.y}`);
}

describe('monde', () => {
  it.each<[string, (m: number) => number, ((i: number) => Decor) | undefined]>([
    ['année vide', () => 0, undefined],
    ['deux événements par mois', () => 2, undefined],
    ['six événements par mois', () => 6, undefined],
    ['douze par mois, tous en maisons', () => 12, () => 'maison'],
    ['neuf par mois, décors variés', () => 9, undefined],
    ['vingt par mois, objets étroits', () => 20, () => 'coeur'],
    ['mois inégaux', (m) => (m * 5) % 13, (i) => DECORS[(i * 7) % DECORS.length]],
  ])('%s : tout est accessible à pied depuis janvier', (_, per, decor) => {
    const retro = retroWith(per, decor);
    const world = buildWorld(retro);
    expect(unreachable(world)).toEqual([]);
    for (const s of world.spawns) expect(world.solid[s.y * W + s.x]).toBe(0);
    const placed = world.things.filter((t) => t.role === 'event');
    expect(placed.length + world.unplaced.length).toBe(retro.evenements.length);
    for (const t of placed) expect(zoneAt(t.x, t.y)).toBe(retro.evenements[t.event!].mois);
  });

  it('six événements par mois tiennent tous au sol', () => {
    expect(buildWorld(retroWith(() => 6)).unplaced).toEqual([]);
  });

  it("lâché n'importe où, on retombe sur la case accessible la plus proche", () => {
    const allowed = reachableTiles(buildWorld(retroWith(() => 3)));
    for (let y = -2; y < H + 2; y += 3) for (let x = -2; x < W + 2; x += 3) {
      const t = landingTile(allowed, x, y), d = (a: number, b: number) => (a - Math.max(0, Math.min(W - 1, x))) ** 2 + (b - Math.max(0, Math.min(H - 1, y))) ** 2;
      let min = Infinity;
      allowed.forEach((ok, i) => { if (ok) min = Math.min(min, d(i % W, Math.floor(i / W))); });
      expect(allowed[t.y * W + t.x]).toBe(1);
      expect(d(t.x, t.y)).toBe(min);
    }
  });

  describe('carte faite à la main', () => {
    const retro = retroWith(() => 3), origin = buildWorld(retro), carte = toCarte(origin, retro);
    const key = (t: { kind: string; x: number; y: number }) => `${t.kind} ${t.x},${t.y}`;

    it("reprendre la carte automatique telle quelle redonne le même monde", () => {
      const again = buildWorld({ ...retro, carte }), solid = (w: World) => w.things.filter((t) => t.kind !== 'npc').map(key);
      expect(solid(again)).toEqual(solid(origin));
      expect(again.unreachable).toEqual([]);
      expect(unreachable(again)).toEqual([]);
      const soil = (w: World) => w.mat.reduce((n, m) => n + (m === Mat.Soil ? 1 : 0), 0);
      expect(soil(again)).toBe(soil(origin));
    });

    it("n'importe quel objet peut porter un événement, et on peut le rejoindre", () => {
      const e = retro.evenements[4], linked = carte.filter((c) => c.evenement !== e.id).map((c) => (c.type === 'fountain' ? { ...c, evenement: e.id } : c));
      const world = buildWorld({ ...retro, carte: linked });
      expect(world.things.filter((t) => t.event === 4 && t.role === 'event').map((t) => t.kind)).toEqual(['fountain']);
      expect(unreachable(world)).toEqual([]);
    });

    it('un événement sans objet est placé tout seul, sauf dans l’éditeur', () => {
      const bare = carte.filter((c) => c.type === 'sign' || c.type === 'summary');
      const world = buildWorld({ ...retro, carte: bare });
      expect(new Set(world.things.filter((t) => t.role === 'event').map((t) => t.event)).size + world.unplaced.length).toBe(retro.evenements.length);
      expect(unreachable(world)).toEqual([]);
      expect(buildWorld({ ...retro, carte: bare }, false).things.some((t) => t.role === 'event')).toBe(false);
    });

    it('un fichier incomplet ou incohérent ne casse rien', () => {
      const world = buildWorld({ ...retro, carte: [
        { type: 'licorne', x: 3, y: 3, v: 0 }, { type: 'gateau', x: 500, y: 2, v: 0 }, { type: 'gateau', x: 20, y: 5, v: 0, evenement: 'inconnu' },
        { type: 'velo', x: 20, y: 5, v: 0 }, { type: 'bateau', x: 34, y: 39, v: 0, evenement: retro.evenements[0].id },
      ] });
      expect(world.spawns).toHaveLength(12);
      expect(world.things.filter((t) => t.role === 'sign')).toHaveLength(12);
      expect(world.things.filter((t) => t.role === 'summary')).toHaveLength(1);
      expect(world.things.find((t) => t.kind === 'gateau' && t.x === 20)!.role).toBeUndefined();
      expect(world.unreachable).toEqual([0]);
    });
  });
});
