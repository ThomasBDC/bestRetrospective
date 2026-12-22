import type { Camp, Conflit } from '../../enligne/fusion';
import { el } from '../rpg/ui/dom';

/** Demande quelle version garder pour chaque conflit. Ne rend rien si la personne revient à l'éditeur. */
export function demander(parent: HTMLElement, conflits: Conflit[]): Promise<Map<string, Camp> | null> {
  const choix = new Map<string, Camp>(conflits.map((c) => [c.cle, 'moi']));
  const option = (c: Conflit, i: number, camp: Camp, nom: string) => el('label', { class: 'ed-version' },
    el('input', { type: 'radio', name: `conflit${i}`, checked: camp === 'moi', onchange: () => choix.set(c.cle, camp) }),
    el('span', {}, el('strong', { text: nom }), ...c[camp].map((t) => el('span', { text: t }))));
  return new Promise((ok) => {
    const fin = (r: Map<string, Camp> | null) => { box.close(); box.remove(); ok(r); };
    const box = el('dialog', { class: 'ed-conflits', 'aria-labelledby': 'ed-conflits-titre', oncancel: (e) => { e.preventDefault(); fin(null); } },
      el('h2', { id: 'ed-conflits-titre', text: 'Quelle version garder ?' }),
      el('p', { text: `Quelqu'un a enregistré pendant ton travail et a changé la même chose que toi. Le reste des changements est gardé des deux côtés.` }),
      el('div', { class: 'ed-conflits-liste' }, ...conflits.map((c, i) => el('fieldset', {}, el('legend', { text: c.nom }), option(c, i, 'moi', 'Ma version'), option(c, i, 'autre', "L'autre version")))),
      el('div', { class: 'ed-actions' },
        el('button', { type: 'button', class: 'key next', text: 'Enregistrer', onclick: () => fin(choix) }),
        el('button', { type: 'button', class: 'key', text: "Revenir à l'éditeur", onclick: () => fin(null) })));
    parent.append(box);
    box.showModal();
  });
}
