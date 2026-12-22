import '@fontsource-variable/inter/opsz.css';
import '@fontsource/jersey-15/400.css';
import './style.css';
import { EN_LIGNE, estPartage, estProjet, PAGE_PROJETS } from '../enligne/adresse';
import { apercu } from '../modes/rpg/apercu';
import { el } from '../modes/rpg/ui/dom';
import { PERSO, RetroError } from '../retro/load';
import { importFile, pickFile, readPerso } from '../retro/perso';
import type { Retro } from '../retro/types';

/** La page d'accueil : on y choisit comment regarder la rétrospective. */
export function mount(root: HTMLElement, retro: Retro): () => void {
  const to = (mode: string) => `?mode=${mode}&retro=${retro.id}`;
  const problem = el('p', { class: 'ac-probleme', role: 'alert', hidden: true });
  const importRetro = async () => {
    const file = await pickFile();
    if (!file) return;
    problem.hidden = true;
    try {
      const got = await importFile(file);
      if (got === 'importee') location.href = `?retro=${PERSO}`;
      else if (got !== 'annule') throw new RetroError("Ce fichier ne contient qu'une carte. Ouvre « Modifier » pour l'importer.");
    } catch (e) {
      problem.textContent = e instanceof RetroError ? [e.message, ...e.details.slice(0, 3)].join(' ') : `Le fichier n'a pas pu être importé : ${(e as Error).message}.`;
      problem.hidden = false;
    }
  };

  const map = el('canvas', { 'aria-hidden': 'true' });
  root.append(el('div', { class: 'ac' },
    el('header', {}, el('h1', { text: `${retro.titre} ${retro.annee}` }), retro.sousTitre ? el('p', { text: retro.sousTitre }) : null),
    el('main', {},
      el('a', { class: 'ac-carte ac-jeu', href: to('rpg') }, map,
        el('div', {}, el('h2', { text: 'Aventure' }), el('p', { text: "Se promener dans l'année et retrouver chaque souvenir." }))),
      el('a', { class: 'ac-carte ac-keynote', href: to('keynote') }, el('span', { class: 'ac-annee', 'aria-hidden': 'true', text: String(retro.annee) }),
        el('div', {}, el('h2', { text: 'Keynote' }), el('p', { text: "Faire défiler l'année, ou la présenter en plein écran." })))),
    el('footer', {},
      estPartage(retro.id) ? null : el('a', { href: to('editeur'), text: 'Modifier' }),
      el('button', { type: 'button', text: 'Importer un fichier', onclick: () => void importRetro() }),
      EN_LIGNE ? el('a', { href: PAGE_PROJETS, text: 'Mes projets en ligne' }) : null,
      retro.id === PERSO || estProjet(retro.id) || estPartage(retro.id) ? el('a', { href: './', text: 'Voir celle du site' }) : readPerso() ? el('a', { href: `?retro=${PERSO}`, text: 'Ouvrir la mienne' }) : null,
      problem)));
  const stop = apercu(map, retro, matchMedia('(prefers-reduced-motion: reduce)').matches);
  return () => { stop(); root.replaceChildren(); };
}
