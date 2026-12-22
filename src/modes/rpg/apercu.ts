import type { Retro } from '../../retro/types';
import { createGround } from './render/ground';
import { buildCharacter } from './render/people';
import { layOut } from './render/scene';
import { createSprites } from './render/sprites';
import { buildWorld, H, TILE, W } from './world/world';

/** Fait défiler la carte du jeu, de janvier à décembre, dans une image. Rend la fonction qui l'arrête. */
export function apercu(canvas: HTMLCanvasElement, retro: Retro, calm: boolean): () => void {
  const world = buildWorld(retro), { canvas: ground, update } = createGround();
  update(world);
  const map = document.createElement('canvas');
  map.width = W * TILE; map.height = H * TILE;
  const g = map.getContext('2d')!;
  g.drawImage(ground, 0, 0);
  const looks = new Map(retro.personnages.map((p) => [p, buildCharacter(p)]));
  for (const it of layOut(world, retro, createSprites().spriteFor, looks)) g.drawImage(it.sprite ? it.sprite.frames[0] : it.look!.down[0], it.x, it.y);

  const ctx = canvas.getContext('2d')!, route = world.route, start = performance.now();
  let raf = 0;
  const draw = (now: number) => {
    const p = calm ? 20 : (((now - start) / 1000) * 1.6 + 8) % (route.length - 1), i = Math.floor(p), k = p - i;
    const scale = Math.max(1, Math.round(canvas.height / (13 * TILE))), vw = canvas.width / scale, vh = canvas.height / scale;
    const at = (a: number, b: number, view: number, max: number) => Math.round(Math.max(0, Math.min(max - view, (a + (b - a) * k) * TILE + 8 - view / 2)) * scale) / scale;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.drawImage(map, -at(route[i].x, route[i + 1].x, vw, map.width), -at(route[i].y, route[i + 1].y, vh, map.height));
    if (!calm) raf = requestAnimationFrame(draw);
  };
  const watcher = new ResizeObserver(() => {
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
    cancelAnimationFrame(raf);
    draw(performance.now());
  });
  watcher.observe(canvas);
  return () => { watcher.disconnect(); cancelAnimationFrame(raf); };
}
