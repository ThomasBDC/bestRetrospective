import { el } from '../rpg/ui/dom';

export interface Champ {
  nom: string;
  valeur: string;
  long?: boolean;
  /** Vide, il reprend sa valeur d'avant et ce message s'affiche. */
  requis?: string;
  poser(valeur: string): void;
}
export interface TexteContext {
  titre: string;
  note?: string;
  champs: Champ[];
  actions?: { nom: string; run(): void }[];
  dire(text: string): void;
  fermer(): void;
}

let serial = 0;

/** Petit formulaire de textes : le titre de la rétrospective, un mois ou un chiffre. Chaque champ s'applique dès qu'on le quitte. */
export function texteForm(ctx: TexteContext): HTMLElement {
  return el('form', { class: 'ed-form', 'aria-label': ctx.titre, onsubmit: (e) => e.preventDefault() },
    el('div', { class: 'ed-form-head' }, el('h2', { text: ctx.titre }), el('button', { type: 'button', class: 'key', text: 'Terminé', onclick: () => ctx.fermer() })),
    ...ctx.champs.map((c) => {
      const id = `ed-t${++serial}`, input = c.long ? el('textarea', { id, rows: 4 }) : el('input', { id, type: 'text', autocomplete: 'off' });
      let last = c.valeur;
      input.value = last;
      input.addEventListener('change', () => {
        const v = input.value.trim();
        if (!v && c.requis) { input.value = last; ctx.dire(c.requis); return; }
        last = v;
        c.poser(v);
      });
      return el('div', { class: 'ed-field' }, el('label', { for: id, text: c.nom }), input);
    }),
    ctx.note ? el('p', { class: 'ed-note', text: ctx.note }) : null,
    ctx.actions?.length ? el('div', { class: 'ed-actions' }, ...ctx.actions.map((a) => el('button', { type: 'button', class: 'key', text: a.nom, onclick: () => a.run() }))) : null);
}
