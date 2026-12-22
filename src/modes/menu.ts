import './menu.css';
import { EN_LIGNE, PAGE_PROJETS } from '../enligne/adresse';
import type { Retro } from '../retro/types';
import { pixels } from './pixels';
import { el } from './rpg/ui/dom';

const ICONE = '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M0 0h6v6H0zM8 0h6v6H8zM0 8h6v6H0zM8 8h6v6H8z"/></svg>';

const DESSINS = {
  projets: ['.####.......', '######......', '############', '############', '############', '############', '############', '############', '.##########.'],
  accueil: ['.....##.....', '...######...', '..########..', '############', '.##########.', '.##########.', '.###....###.', '.###....###.', '.###....###.'],
};

/** Le petit menu en haut à droite : mes projets, ou l'accueil de la rétrospective ouverte. Chaque mode le place dans sa barre. */
export function menuHaut({ id, titre }: Pick<Retro, 'id' | 'titre'>): HTMLElement {
  const link = (href: string, text: string, dessin: keyof typeof DESSINS) => {
    const a = el('a', { href }, el('span', { class: 'mm-icone' }), text);
    a.firstElementChild!.innerHTML = pixels(DESSINS[dessin], 2, 10);
    return a;
  };
  // Là, on choisit de regarder ou de modifier. Le nom dit de quelle rétrospective il s'agit.
  const accueil = link(`?retro=${id}`, 'Accueil', 'accueil');
  accueil.append(el('span', { class: 'mm-projet', text: titre }));
  const list = el('nav', { class: 'mm-liste', 'aria-label': 'Menu', hidden: true }, EN_LIGNE ? link(PAGE_PROJETS, 'Mes projets', 'projets') : null, accueil);
  const button = el('button', { type: 'button', class: 'mm-bouton key', title: 'Menu', 'aria-label': 'Menu', 'aria-expanded': 'false', onclick: () => open(!!list.hidden) }, el('span', { class: 'mm-nom', text: 'Menu' }));
  button.insertAdjacentHTML('afterbegin', ICONE);
  const box = el('div', { class: 'mm' }, button, list);

  const outside = (e: Event) => { if (!box.contains(e.target as Node)) open(false); };
  const open = (on: boolean) => {
    list.hidden = !on;
    button.setAttribute('aria-expanded', String(on));
    if (on) document.addEventListener('pointerdown', outside, true); else document.removeEventListener('pointerdown', outside, true);
  };
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || list.hidden) return;
    e.stopPropagation();
    open(false);
    button.focus();
  });
  box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget as Node)) open(false); });
  return box;
}
