import type { Obj } from '../../retro/load';
import type { Evenement, Personnage } from '../../retro/types';
import { el } from '../rpg/ui/dom';

export interface FormContext {
  /** L'événement tel qu'écrit dans retro.json, à jour. */
  brut(): Obj;
  /** Le même, vérifié et complété. */
  lu(): Evenement;
  personnages: Personnage[];
  objets: { type: string; nom: string }[];
  /** Type de l'objet posé sur la carte, s'il y en a un. */
  objet(): { type: string; nom: string } | null;
  /** Applique une modification. `champ` regroupe les retouches successives d'un même champ en une seule annulation. */
  patch(change: Obj, champ?: string): void;
  setObjet(type: string): void;
  /** Range des photos et rend leurs chemins. */
  envoyer(files: File[], progress: (text: string) => void): Promise<string[]>;
  dire(text: string): void;
  supprimer(): void;
  fermer(): void;
}

let serial = 0;

/**
 * Formulaire d'un événement. Chaque champ s'applique dès qu'on le quitte. Les listes se redessinent seules :
 * redessiner tout le formulaire ferait disparaître le bouton sur lequel on est en train de cliquer.
 */
export function eventForm(ctx: FormContext): HTMLElement {
  const field = (label: string, input: HTMLElement, note?: string) => {
    input.id = `ed-f${++serial}`;
    return el('div', { class: 'ed-field' }, el('label', { for: input.id, text: label }), input, note ? el('p', { text: note }) : null);
  };
  const line = (key: 'titre' | 'lieu', label: string, note?: string) => {
    const input = el('input', { type: 'text', autocomplete: 'off', onchange: () => {
      const v = input.value.trim();
      if (key === 'titre' && !v) { input.value = ctx.lu().titre; ctx.dire('Un événement doit garder un titre.'); return; }
      ctx.patch({ [key]: v }, key);
    } });
    input.value = ctx.lu()[key];
    return field(label, input, note);
  };

  const start = el('input', { type: 'date', required: true }), end = el('input', { type: 'date' });
  start.value = ctx.lu().date;
  end.value = ctx.lu().dateFin ?? '';
  end.min = start.value;
  // Pendant la frappe de l'année, le navigateur annonce des dates comme « 0002-03-14 » : on attend la suite.
  const typing = (v: string) => v !== '' && v < '1000';
  start.addEventListener('change', () => {
    if (typing(start.value)) return;
    if (!start.value) { ctx.dire('Un événement doit garder une date.'); return; }
    end.min = start.value;
    if (end.value && end.value < start.value) end.value = '';
    ctx.patch({ date: start.value, dateFin: end.value }, 'date');
  });
  start.addEventListener('blur', () => { start.value = ctx.lu().date; });
  end.addEventListener('change', () => {
    if (typing(end.value)) return;
    if (end.value && end.value < start.value) { ctx.dire('La fin ne peut pas venir avant le début.'); return; }
    ctx.patch({ dateFin: end.value }, 'dateFin');
  });
  end.addEventListener('blur', () => { end.value = ctx.lu().dateFin ?? ''; });

  const story = el('textarea', { rows: 4, onchange: () => ctx.patch({ texte: story.value.trim() }, 'texte') });
  story.value = ctx.lu().texte;

  const thing = el('select', { onchange: () => { ctx.setObjet(thing.value); paintThing(); } });
  const paintThing = () => {
    const on = ctx.objet(), listed = ctx.objets.some((o) => o.type === on?.type);
    thing.replaceChildren(...(on && !listed ? [on, ...ctx.objets] : ctx.objets).map((o) => el('option', { value: o.type, text: o.nom })));
    thing.value = on?.type ?? ctx.lu().decor;
  };
  paintThing();

  const big = el('select', { onchange: () => ctx.patch({ tempsFort: big.value === '' ? '' : big.value === 'oui' }, 'tempsFort') },
    el('option', { value: '', text: 'Automatique' }), el('option', { value: 'oui', text: 'En grand' }), el('option', { value: 'non', text: 'Dans la grille' }));
  const fort = ctx.lu().tempsFort;
  big.value = fort === undefined ? '' : fort ? 'oui' : 'non';

  // ——— Photos ———
  const photos = el('ul', { class: 'ed-photos' });
  const rawPhotos = () => (Array.isArray(ctx.brut().photos) ? (ctx.brut().photos as (string | Obj)[]) : []);
  const paintPhotos = () => photos.replaceChildren(...ctx.lu().photos.map((p, i) => {
    const n = i + 1, change = (list: (string | Obj)[]) => { ctx.patch({ photos: list }); paintPhotos(); };
    const caption = el('textarea', { rows: 2, placeholder: 'Légende', 'aria-label': `Légende de la photo ${n}`, onchange: () => ctx.patch({
      photos: rawPhotos().map((r, j) => {
        if (j !== i) return r;
        const o: Obj = typeof r === 'string' ? { src: r } : { ...r };
        if (caption.value.trim()) o.legende = caption.value.trim(); else delete o.legende;
        return o;
      }),
    }, `legende${i}`) });
    caption.value = p.legende;
    return el('li', {}, el('img', { src: p.src, alt: '' }), el('div', {}, caption, el('div', { class: 'ed-links' },
      i > 0 ? el('button', { type: 'button', text: 'En premier', 'aria-label': `Mettre la photo ${n} en premier`, onclick: () => change([rawPhotos()[i], ...rawPhotos().filter((_, j) => j !== i)]) }) : null,
      el('button', { type: 'button', text: 'Retirer', 'aria-label': `Retirer la photo ${n}`, onclick: () => change(rawPhotos().filter((_, j) => j !== i)) }))));
  }));
  paintPhotos();
  const files = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const add = el('button', { type: 'button', class: 'key', text: 'Ajouter des photos', onclick: () => files.click() });
  files.addEventListener('change', async () => {
    const chosen = [...(files.files ?? [])];
    files.value = '';
    if (!chosen.length) return;
    add.disabled = true;
    const paths = await ctx.envoyer(chosen, (t) => { add.textContent = t; });
    add.disabled = false;
    add.textContent = 'Ajouter des photos';
    if (paths.length) { ctx.patch({ photos: [...rawPhotos(), ...paths] }); paintPhotos(); }
  });

  // ——— Paroles ———
  const words = el('ul', { class: 'ed-words' });
  const rawWords = () => (Array.isArray(ctx.brut().paroles) ? (ctx.brut().paroles as Obj[]) : []);
  const paintWords = () => {
    const row = (p: { qui: string; dit: string } | null, i: number) => {
      let isNew = !p;
      const who = el('select', { 'aria-label': p ? `Qui dit la phrase ${i + 1}` : 'Qui parle' }, ...ctx.personnages.map((x) => el('option', { value: x.id, text: x.nom })));
      const says = el('textarea', { rows: 2, placeholder: p ? 'Laisser vide pour retirer' : 'Ajouter une phrase', 'aria-label': p ? `Phrase ${i + 1}` : 'Nouvelle phrase' });
      if (p) { who.value = p.qui; says.value = p.dit; }
      const apply = () => {
        const dit = says.value.trim(), next = { qui: who.value, dit };
        if (isNew) {
          if (!dit) return;
          // La ligne reste en place, on peut encore changer qui parle ; une nouvelle ligne vide la suit.
          isNew = false;
          ctx.patch({ paroles: [...rawWords(), next] });
          words.append(row(null, i + 1));
          return;
        }
        ctx.patch({ paroles: dit ? rawWords().map((r, j) => (j === i ? { ...r, ...next } : r)) : rawWords().filter((_, j) => j !== i) }, dit ? `parole${i}` : undefined);
        if (!dit) paintWords();
      };
      who.addEventListener('change', apply);
      says.addEventListener('change', apply);
      return el('li', {}, who, says);
    };
    const list = ctx.lu().paroles;
    words.replaceChildren(...list.map(row), row(null, list.length));
  };
  paintWords();

  return el('form', { class: 'ed-form', 'aria-label': "Modifier l'événement", onsubmit: (e) => e.preventDefault() },
    el('div', { class: 'ed-form-head' }, el('h2', { text: "Modifier l'événement" }), el('button', { type: 'button', class: 'key', text: 'Terminé', onclick: () => ctx.fermer() })),
    el('div', { class: 'ed-warns' }),
    line('titre', 'Titre'),
    el('div', { class: 'ed-dates' }, field('Date', start), field('Fin (facultatif)', end)),
    line('lieu', 'Lieu'),
    field('Texte', story),
    field('Objet sur la carte', thing),
    field('Dans la keynote', big),
    el('fieldset', {}, el('legend', { text: 'Photos' }), photos, files, add),
    ctx.personnages.length ? el('fieldset', {}, el('legend', { text: 'Ce que disent les personnages' }), words) : null,
    el('div', { class: 'ed-actions' }, el('button', { type: 'button', class: 'key', text: "Supprimer l'événement", onclick: () => ctx.supprimer() })));
}

/** Réduit une photo d'appareil et retire ses données cachées, dont le lieu de la prise de vue. */
export async function shrink(file: File, max = 1800): Promise<Blob> {
  const image = await createImageBitmap(file), k = Math.min(1, max / Math.max(image.width, image.height));
  const c = el('canvas', { width: Math.max(1, Math.round(image.width * k)), height: Math.max(1, Math.round(image.height * k)) }), g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, c.width, c.height);
  image.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('image illisible'))), 'image/jpeg', 0.86));
}
