import '@fontsource-variable/inter/opsz.css';
import '@fontsource/jersey-15/400.css';
import './style.css';
import { EN_LIGNE, modifiable, PAGE_PROJETS } from '../enligne/adresse';
import { apercu } from '../modes/rpg/apercu';
import { el } from '../modes/rpg/ui/dom';
import type { Retro } from '../retro/types';

/** La page d'accueil : on y choisit comment regarder la rétrospective. */
export function mount(root: HTMLElement, retro: Retro): () => void {
  const to = (mode: string) => `?mode=${mode}&retro=${retro.id}`;
  const map = el('canvas', { 'aria-hidden': 'true' });
  root.append(el('div', { class: 'ac' },
    el('header', {}, el('h1', { text: `${retro.titre} ${retro.annee}` }), retro.sousTitre ? el('p', { text: retro.sousTitre }) : null),
    el('main', {},
      el('a', { class: 'ac-carte ac-jeu', href: to('rpg') }, map,
        el('div', {}, el('h2', { text: 'Aventure' }), el('p', { text: "Se promener dans l'année et retrouver chaque souvenir." }))),
      el('a', { class: 'ac-carte ac-keynote', href: to('keynote') }, el('span', { class: 'ac-annee', 'aria-hidden': 'true', text: String(retro.annee) }),
        el('div', {}, el('h2', { text: 'Keynote' }), el('p', { text: "Faire défiler l'année, ou la présenter en plein écran." })))),
    el('footer', {},
      modifiable(retro.id) ? el('a', { href: to('editeur'), text: 'Modifier' }) : null,
      EN_LIGNE ? el('a', { href: PAGE_PROJETS, text: 'Mes projets' }) : null)));
  const stop = apercu(map, retro, matchMedia('(prefers-reduced-motion: reduce)').matches);
  return () => { stop(); root.replaceChildren(); };
}
