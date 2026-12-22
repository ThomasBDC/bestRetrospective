import { formatDate } from '../../../retro/load';
import type { Evenement, Retro } from '../../../retro/types';
import { zoneOrigin } from '../world/world';
import { el, trapFocus } from './dom';

/** Le carnet : la carte de l'année, et la liste des souvenirs de chaque mois. */
export function openNotebook(root: HTMLElement, o: {
  retro: Retro; map: HTMLCanvasElement; month: number; here: { x: number; y: number }; found: Set<string>;
  onGo(month: number): void; onEvent(e: Evenement): void; onClose(): void;
}): () => void {
  const { retro, found } = o;
  let closed = false;
  const before = document.activeElement as HTMLElement | null;
  const list = el('section', { class: 'month', 'aria-live': 'polite' });
  const zones = retro.mois.map((m) => {
    const { x, y } = zoneOrigin(m.index);
    const seen = m.evenements.filter((e) => found.has(e.id)).length;
    const b = el('button', { type: 'button', class: 'zone', onclick: () => select(m.index) },
      el('span', { class: 'zone-name', text: m.nom }),
      el('span', { class: 'zone-count', text: `${seen}/${m.evenements.length}`, 'aria-label': `${seen} souvenirs vus sur ${m.evenements.length}` }));
    b.style.left = `${(x / 112) * 100}%`;
    b.style.top = `${(y / 60) * 100}%`;
    return b;
  });
  const pin = el('i', { class: 'pin' });
  pin.style.left = `${o.here.x * 100}%`;
  pin.style.top = `${o.here.y * 100}%`;

  const select = (index: number) => {
    const m = retro.mois[index];
    zones.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    list.replaceChildren(
      el('header', {},
        el('div', {}, el('h3', { text: m.nom }), m.titre ? el('p', { class: 'detail', text: m.titre }) : null),
        el('button', { class: 'key next', type: 'button', text: 'Y aller', onclick: () => { close(); o.onGo(index); } })),
      m.evenements.length
        ? el('ul', {}, ...m.evenements.map((e) => el('li', {}, el('button', { type: 'button', class: 'entry', onclick: () => o.onEvent(e) },
          e.photos[0] ? el('img', { src: e.photos[0].src, alt: '', loading: 'lazy' }) : el('span', { class: 'nophoto' }),
          el('span', { class: 'entry-text' }, el('strong', { text: e.titre }), el('span', { text: formatDate(e) })),
          found.has(e.id) ? el('span', { class: 'seen', text: 'Vu' }) : null))))
        : el('p', { class: 'empty', text: 'Rien de noté ce mois-ci. Le paysage vaut quand même le détour.' }));
  };

  const mapBox = el('div', { class: 'map' }, o.map, ...zones, pin);
  const closeButton = el('button', { class: 'close', type: 'button', 'aria-label': 'Fermer', text: '✕', onclick: () => close() });
  const box = el('div', { class: 'notebook', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Carnet' },
    el('div', { class: 'sheet' },
      el('header', { class: 'sheet-head' }, el('h2', { text: `Carnet ${retro.annee}` }), el('p', { text: `${found.size} / ${retro.evenements.length} souvenirs` }), closeButton),
      mapBox, list));
  const onKey = (e: KeyboardEvent) => {
    if (root.querySelector('.viewer')) return;
    trapFocus(box, e);
    if (e.key === 'Escape' || e.code === 'KeyC') close();
  };
  const close = () => {
    if (closed) return;
    closed = true;
    removeEventListener('keydown', onKey);
    box.remove();
    if (before?.isConnected) before.focus({ preventScroll: true });
    o.onClose();
  };
  addEventListener('keydown', onKey);
  root.append(box);
  select(o.month);
  zones[o.month].focus({ preventScroll: true });
  return close;
}
