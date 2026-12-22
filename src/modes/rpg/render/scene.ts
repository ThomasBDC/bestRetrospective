import type { Personnage, Retro } from '../../../retro/types';
import { TILE, type Thing, type World } from '../world/world';
import type { CharSprites } from './people';
import type { Sprite } from './sprites';

/** Un élément prêt à dessiner : son image et sa place en pixels. */
export interface Item {
  thing: Thing;
  sprite: Sprite | null;
  look: CharSprites | null;
  x: number; y: number; w: number; h: number;
  /** Ligne de sol : ce qui est plus bas passe devant. */
  base: number;
  /** Photo montrée en miniature sur les tableaux. */
  photo?: string;
}

export function layOut(world: World, retro: Retro, spriteFor: (t: Thing) => Sprite, looks: Map<Personnage, CharSprites>): Item[] {
  return world.things.map((thing): Item => {
    if (thing.kind === 'npc') {
      const who = retro.personnages.find((p) => p.id === retro.evenements[thing.event!].paroles[thing.parole!].qui)!;
      return { thing, sprite: null, look: looks.get(who)!, x: thing.x * TILE, y: thing.y * TILE - 6, w: 16, h: 22, base: (thing.y + 1) * TILE };
    }
    const sprite = spriteFor(thing), { width: w, height: h } = sprite.frames[0];
    return {
      thing, sprite, look: null, w, h, base: (thing.y + thing.h) * TILE,
      x: Math.round(thing.x * TILE + (thing.w * TILE - w) / 2), y: (thing.y + thing.h) * TILE - h + 1,
      photo: thing.kind === 'tableau' && thing.event !== undefined ? retro.evenements[thing.event].photos[0]?.src : undefined,
    };
  }).sort((a, b) => a.base - b.base);
}

/** Miniatures de photos pour les tableaux, chargées à la demande. */
export function createThumbs() {
  const done = new Map<string, HTMLCanvasElement | null>();
  return (src: string): HTMLCanvasElement | null => {
    if (!done.has(src)) {
      done.set(src, null);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = 26; c.height = 18;
        const s = Math.max(26 / img.naturalWidth, 18 / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
        const g = c.getContext('2d')!;
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (26 - w) / 2, (18 - h) / 2, w, h);
        done.set(src, c);
      };
      img.src = src;
    }
    return done.get(src)!;
  };
}
