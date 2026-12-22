import './menu.css';
import { estPartage } from '../enligne/adresse';
import { MODES } from './registry';
import { el } from './rpg/ui/dom';

const ICONE = '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M0 0h6v6H0zM8 0h6v6H8zM0 8h6v6H0zM8 8h6v6H8z"/></svg>';

/** Le petit bouton « changer de mode ». Chaque mode le place dans sa barre du haut. */
export function modeMenu(current: string, retroId: string): HTMLElement {
  const link = (href: string, text: string, on = false) => el('a', { href, text, 'aria-current': on ? 'page' : undefined });
  const list = el('nav', { class: 'mm-liste', 'aria-label': 'Modes', hidden: true },
    ...MODES.filter((m) => m.id !== 'editeur' || !estPartage(retroId)).map((m) => link(`?mode=${m.id}&retro=${retroId}${m.id === 'editeur' && current === 'keynote' ? '&vue=keynote' : ''}`, m.nom, m.id === current)), link(`?retro=${retroId}`, 'Accueil'));
  const nom = MODES.find((m) => m.id === current)!.nom;
  const button = el('button', { type: 'button', class: 'mm-bouton key', title: 'Changer de mode', 'aria-label': `Changer de mode (${nom})`, 'aria-expanded': 'false', onclick: () => open(!!list.hidden) }, el('span', { class: 'mm-nom', text: nom }));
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
  // Le mode déjà ouvert : rien à changer, on referme.
  list.querySelector('[aria-current]')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); open(false); button.focus(); });
  box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget as Node)) open(false); });
  return box;
}
