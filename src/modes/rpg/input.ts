import type { Dir } from './render/people';

const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  // Touches physiques : ZQSD sur un clavier français, WASD ailleurs.
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
};

export interface Input {
  /** Direction tenue en ce moment, la plus récente d'abord. */
  dir(): Dir | null;
  running(): boolean;
  clear(): void;
  pad: HTMLElement;
  destroy(): void;
}

export function createInput(on: { action(): void; menu(): void; enabled(): boolean }): Input {
  const held: Dir[] = [];
  let shift = false, touch: Dir | null = null;
  const press = (e: KeyboardEvent) => {
    shift = e.shiftKey;
    if (!on.enabled() || e.ctrlKey || e.metaKey || e.altKey) return;
    const d = KEYS[e.code];
    if (d) {
      e.preventDefault();
      if (!held.includes(d)) held.unshift(d);
      return;
    }
    if (e.repeat) return;
    const onButton = e.target instanceof HTMLElement && !!e.target.closest('a, button');
    if ((e.key === 'Enter' || e.key === ' ' || e.code === 'KeyE') && !onButton) { e.preventDefault(); on.action(); }
    if (e.code === 'KeyC') on.menu();
  };
  const release = (e: KeyboardEvent) => {
    shift = e.shiftKey;
    const i = held.indexOf(KEYS[e.code]);
    if (i >= 0) held.splice(i, 1);
  };
  const clear = () => { held.length = 0; touch = null; shift = false; pad.dataset.dir = ''; };

  const pad = document.createElement('div');
  pad.className = 'pad';
  pad.setAttribute('aria-hidden', 'true');
  pad.innerHTML = '<i class="u"></i><i class="l"></i><i class="r"></i><i class="d"></i><i class="c"></i>';
  const steer = (e: PointerEvent) => {
    const b = pad.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
    touch = Math.hypot(x, y) < 12 ? null : Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
    pad.dataset.dir = touch ?? '';
  };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); steer(e); });
  pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) steer(e); });
  for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, () => { touch = null; pad.dataset.dir = ''; });

  addEventListener('keydown', press);
  addEventListener('keyup', release);
  addEventListener('blur', clear);
  return {
    dir: () => (on.enabled() ? touch ?? held[0] ?? null : null),
    running: () => shift,
    clear, pad,
    destroy() {
      removeEventListener('keydown', press);
      removeEventListener('keyup', release);
      removeEventListener('blur', clear);
    },
  };
}
