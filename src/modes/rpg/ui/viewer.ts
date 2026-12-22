import type { Audio } from '../audio';
import type { Photo } from '../../../retro/types';
import { el, trapFocus } from './dom';

export interface Slide {
  photo?: Photo;
  chiffre?: string;
  /** Si le texte est le même que celui de la page d'avant, il n'est pas retapé. */
  texte: string;
}
export interface Page {
  titre: string;
  /** Date et lieu, ou nom du mois. */
  detail?: string;
  slides: Slide[];
  /** Bouton supplémentaire, proposé à la dernière page. */
  extra?: { label: string; run: () => void };
  onClose?: () => void;
}

/** La boîte de dialogue du jeu, surmontée si besoin d'une photo ou d'un grand chiffre. */
export function openViewer(root: HTMLElement, page: Page, audio: Audio, calm: boolean): () => void {
  let index = 0, timer = 0, reveal = 0, shown = '', closed = false;
  const before = document.activeElement as HTMLElement | null;
  const stage = el('div', { class: 'stage' });
  const typed = el('span'), rest = el('span', { class: 'untyped' }), spoken = el('p', { class: 'sr', 'aria-live': 'polite' });
  const count = el('span', { class: 'count' });
  const prev = el('button', { class: 'key', type: 'button', 'aria-label': 'Précédent', text: '◀', onclick: () => go(index - 1) });
  const next = el('button', { class: 'key next', type: 'button', onclick: () => advance() });
  const extra = page.extra ? el('button', { class: 'key', type: 'button', text: page.extra.label, onclick: () => { close(); page.extra!.run(); } }) : null;
  const box = el('div', { class: 'viewer', role: 'dialog', 'aria-modal': 'true', 'aria-label': page.titre },
    stage,
    el('div', { class: 'box' },
      el('header', {}, el('h2', { text: page.titre }), page.detail ? el('p', { class: 'detail', text: page.detail }) : null),
      el('p', { class: 'text', 'aria-hidden': 'true' }, typed, rest), spoken,
      el('footer', {}, count, extra, prev, next)),
    el('button', { class: 'close', type: 'button', 'aria-label': 'Fermer', text: '✕', onclick: () => close() }));

  const type = (text: string) => {
    clearInterval(timer);
    timer = 0;
    if (text === shown) return;
    shown = text;
    spoken.textContent = text;
    let n = calm ? text.length : 0;
    const paint = () => { typed.textContent = text.slice(0, n); rest.textContent = text.slice(n); };
    paint();
    if (calm) return;
    timer = window.setInterval(() => {
      n = Math.min(text.length, n + 1);
      if (n % 3 === 0 && text[n] !== ' ') audio.play('blip');
      paint();
      if (n === text.length) { clearInterval(timer); timer = 0; }
    }, 22);
  };
  const finishTyping = () => {
    if (!timer) return false;
    clearInterval(timer);
    timer = 0;
    typed.textContent = shown;
    rest.textContent = '';
    return true;
  };

  const showPhoto = (photo: Photo) => {
    const img = el('img', { alt: photo.legende || page.titre, src: photo.src });
    const frame = el('div', { class: 'frame' }, img);
    const figure = el('figure', { class: 'print' }, frame, photo.legende ? el('figcaption', { text: photo.legende }) : null);
    stage.replaceChildren(figure);
    img.addEventListener('error', () => frame.replaceChildren(el('p', { class: 'missing', text: `Photo introuvable : ${decodeURI(photo.src)}` })));
    if (calm) return;
    // La photo se précise par paliers, comme une image de cartouche qui devient réelle.
    const mosaic = el('canvas', { 'aria-hidden': 'true' });
    frame.append(mosaic);
    img.addEventListener('load', () => {
      const steps = [10, 18, 34, 66, 130];
      let s = 0;
      const tick = () => {
        if (s === steps.length) return mosaic.remove();
        mosaic.width = steps[s];
        mosaic.height = Math.max(1, Math.round((steps[s] * img.naturalHeight) / img.naturalWidth));
        mosaic.getContext('2d')!.drawImage(img, 0, 0, mosaic.width, mosaic.height);
        s++;
        reveal = window.setTimeout(tick, 95);
      };
      tick();
    });
  };

  const go = (i: number) => {
    if (i < 0 || i >= page.slides.length) return;
    index = i;
    clearTimeout(reveal);
    const s = page.slides[i];
    box.classList.toggle('bare', !s.photo && !s.chiffre);
    box.classList.toggle('stat', !!s.chiffre);
    if (s.photo) showPhoto(s.photo);
    else if (s.chiffre) stage.replaceChildren(el('p', { class: 'figure', text: s.chiffre }));
    else stage.replaceChildren();
    type(s.texte);
    const last = i === page.slides.length - 1;
    prev.hidden = page.slides.length < 2;
    prev.disabled = i === 0;
    count.textContent = page.slides.length > 1 ? `${i + 1} / ${page.slides.length}` : '';
    next.textContent = last ? 'Fermer' : 'Suite ▶';
    if (extra) extra.hidden = !last;
    if (!last && page.slides[i + 1].photo) new Image().src = page.slides[i + 1].photo!.src;
  };
  const advance = () => {
    if (finishTyping()) return;
    if (index === page.slides.length - 1) return close();
    go(index + 1);
  };
  const onKey = (e: KeyboardEvent) => {
    trapFocus(box, e);
    if (e.key === 'ArrowRight' && index < page.slides.length - 1) go(index + 1);
    else if (e.key === 'ArrowLeft') go(index - 1);
    else if (e.key === 'Escape') close();
    else if ((e.key === 'Enter' || e.key === ' ' || e.code === 'KeyE') && !e.repeat && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); advance(); }
  };
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    clearTimeout(reveal);
    removeEventListener('keydown', onKey);
    box.remove();
    audio.play('close');
    if (before?.isConnected) before.focus({ preventScroll: true });
    page.onClose?.();
  };
  root.append(box);
  addEventListener('keydown', onKey);
  go(0);
  next.focus({ preventScroll: true });
  return close;
}
