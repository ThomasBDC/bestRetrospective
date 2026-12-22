import { H, W, TILE, zoneAt } from '../world/world';

type Fall = { n: number; vx: number; vy: number; sway: number; colors: string[]; size: [number, number] };
/** Ce qui flotte dans l'air chaque mois. */
const AIR: (Fall | null)[] = [
  { n: 60, vx: -6, vy: 20, sway: 5, colors: ['#ffffff', '#dfeaf8'], size: [2, 2] },
  { n: 34, vx: 5, vy: 24, sway: 8, colors: ['#d9483b', '#f2b632', '#3b7fc4', '#58b368', '#e98fb0'], size: [2, 3] },
  null,
  { n: 40, vx: -12, vy: 15, sway: 10, colors: ['#ffb9cf', '#ffe0ea', '#f796b6'], size: [3, 2] },
  { n: 16, vx: 7, vy: -3, sway: 9, colors: ['#ffffff'], size: [2, 2] },
  { n: 12, vx: 4, vy: -4, sway: 12, colors: ['#ffe28a', '#ffffff'], size: [2, 2] },
  null,
  { n: 18, vx: 3, vy: -4, sway: 14, colors: ['#fff2a0'], size: [2, 2] },
  { n: 16, vx: -9, vy: 14, sway: 12, colors: ['#e6bf45', '#c4cb6c'], size: [3, 2] },
  { n: 44, vx: -11, vy: 17, sway: 14, colors: ['#d9582c', '#e98a2d', '#f3bd52', '#a83c2c'], size: [3, 3] },
  { n: 70, vx: -26, vy: 170, sway: 0, colors: ['#c3d2ea'], size: [1, 6] },
  { n: 60, vx: 5, vy: 18, sway: 6, colors: ['#ffffff', '#dfeaf8'], size: [2, 2] },
];
/** Lumière du mois, posée en multiplication sur la scène. */
const LIGHT: [r: number, g: number, b: number][] = [
  [236, 244, 255], [244, 244, 252], [255, 255, 255], [255, 252, 252], [255, 255, 250], [255, 248, 230],
  [255, 253, 240], [226, 222, 250], [255, 243, 222], [255, 238, 216], [186, 194, 220], [150, 160, 214],
];
/** Force des lueurs (fenêtres, lampadaires, feux) : fortes quand le mois est sombre. */
const GLOW = [0.1, 0.1, 0, 0, 0, 0.15, 0, 0.35, 0.08, 0.1, 0.42, 0.55];

export function createWeather(calm: boolean) {
  const light = [255, 255, 255];
  let glow = 0;
  return {
    get glow() { return glow; },
    step(dt: number, zone: number, jump: boolean) {
      const k = jump ? 1 : Math.min(1, dt * 1.6);
      for (let i = 0; i < 3; i++) light[i] += (LIGHT[zone][i] - light[i]) * k;
      glow += (GLOW[zone] - glow) * k;
    },
    drawLight(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgb(${light.map((v) => Math.round(255 - (255 - v) * strength)).join()})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    },
    drawAir(ctx: CanvasRenderingContext2D, t: number, camX: number, camY: number, vw: number, vh: number) {
      if (calm) return;
      const zones = new Set<number>();
      // Pas d'une demi-zone : aucune n'est oubliée, même vue de loin.
      for (let y = 0; ; y = Math.min(vh, y + 160)) {
        for (let x = 0; ; x = Math.min(vw, x + 224)) { zones.add(zoneAt((camX + x) / TILE, (camY + y) / TILE)); if (x >= vw) break; }
        if (y >= vh) break;
      }
      const area = Math.min(6, (vw * vh) / (360 * 220));
      for (const z of zones) {
        const a = AIR[z];
        if (!a) continue;
        for (let i = 0; i < a.n * area; i++) {
          const speed = 0.7 + ((i * 37) % 10) / 16, w = vw + 20, h = vh + 20;
          const x = mod(i * 137.5 + a.vx * speed * t + Math.sin(t * 1.3 + i) * a.sway - camX, w) - 10;
          const y = mod(i * 91.7 + a.vy * speed * t - camY, h) - 10;
          const wx = (camX + x) / TILE, wy = (camY + y) / TILE;
          if (wx < 0 || wx > W || wy < 0 || wy > H || zoneAt(wx, wy) !== z) continue;
          if (z === 7 && Math.sin(t * 3 + i * 1.7) < 0.1) continue; // lucioles
          const flip = a.sway > 7 && Math.sin(t * 4 + i) > 0;
          ctx.fillStyle = a.colors[i % a.colors.length];
          ctx.fillRect(Math.round(x), Math.round(y), flip ? a.size[1] : a.size[0], flip ? a.size[0] : a.size[1]);
        }
      }
    },
  };
}
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Feux d'artifice du bilan. */
export function createFireworks() {
  const sparks: { x: number; y: number; vx: number; vy: number; life: number; c: string }[] = [];
  let until = 0, next = 0;
  return {
    start(now: number, seconds: number) { until = now + seconds; },
    draw(ctx: CanvasRenderingContext2D, now: number, dt: number, x0: number, y0: number, vw: number, vh: number) {
      if (now < until && now > next) {
        next = now + 0.35 + Math.random() * 0.4;
        const x = x0 + vw * (0.12 + Math.random() * 0.76), y = y0 + vh * (0.08 + Math.random() * 0.35);
        const c = ['#ff7ab0', '#7cd6ff', '#ffe28a', '#a7f0c5', '#ffffff'][Math.floor(Math.random() * 5)];
        for (let i = 0; i < 44; i++) {
          const a = (i / 22) * Math.PI, v = i < 22 ? 62 : 34;
          sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.2 + Math.random() * 0.3, c: i < 22 ? c : '#ffffff' });
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.vx *= 1 - dt * 1.6; s.vy = s.vy * (1 - dt * 1.6) + 26 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.life < 0.5 && Math.floor(s.life * 20) % 2) continue;
        ctx.fillStyle = s.c;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
      }
    },
  };
}
