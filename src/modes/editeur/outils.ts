import { pixels } from '../pixels';
import { el } from '../rpg/ui/dom';

/** Icônes de la barre, dessinées case par case comme le reste du jeu. */
const FLECHE = ['....#.......', '...##.......', '..########..', '.##########.', '..########.#', '...##....###', '....#.....##', '..........##', '.........###', '...########.', '...#######..'];
const DESSINS = {
  annuler: FLECHE,
  retablir: FLECHE.map((l) => [...l].reverse().join('')),
  jouer: ['..##........', '..####......', '..######....', '..########..', '..##########', '..##########', '..########..', '..######....', '..####......', '..##........'],
  plus: ['###..###..###', '###..###..###', '###..###..###'],
};

/** Une icône seule, sans cadre. Son nom s'affiche au survol et au clavier. */
export function icone(dessin: keyof typeof DESSINS, nom: string, onclick: () => void): HTMLButtonElement {
  const b = el('button', { type: 'button', class: 'ed-icone', 'aria-label': nom, onclick });
  b.insertAdjacentHTML('afterbegin', pixels(DESSINS[dessin], 2, 12));
  return b;
}

/** Le menu « ⋯ » : ce qui sert de temps en temps. Il se referme dès qu'on choisit. */
export function menuPlus(actions: (HTMLButtonElement | null)[]): HTMLElement {
  const list = el('div', { class: 'mm-liste', hidden: true }, ...actions);
  const button = icone('plus', "Plus d'actions", () => open(!!list.hidden)), box = el('div', { class: 'mm ed-plus' }, button, list);
  const outside = (e: Event) => { if (!box.contains(e.target as Node)) open(false); };
  const open = (on: boolean) => {
    list.hidden = !on;
    button.setAttribute('aria-expanded', String(on));
    if (on) document.addEventListener('pointerdown', outside, true); else document.removeEventListener('pointerdown', outside, true);
  };
  button.setAttribute('aria-expanded', 'false');
  list.addEventListener('click', () => { open(false); button.focus(); });
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || list.hidden) return;
    e.stopPropagation();
    open(false);
    button.focus();
  });
  box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget as Node)) open(false); });
  return box;
}
