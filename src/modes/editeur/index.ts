import '@fontsource/jersey-15/400.css';
import '../rpg/style.css';
import './style.css';
import { eventIds, formatDate, innerCarte, isObj, parseCarte, parseRetro, PERSO, retroFolder, RetroError, slug, writeCarte, writeRetro, type Obj } from '../../retro/load';
import { DECORS, type ElementCarte, type Evenement, type Personnage, type Retro } from '../../retro/types';
import { DEFAULT_RETRO } from '../../config';
import { EN_LIGNE, estProjet, PAGE_PROJETS } from '../../enligne/adresse';
import { fusionner } from '../../enligne/fusion';
import type { Version } from '../../enligne/projets';
import { exportFile, importFile, keepPhoto, pickFile, readPerso, writePerso } from '../../retro/perso';
import { keynote, type Keynote } from '../keynote';
import keynoteCss from '../keynote/style.css?inline';
import { chapitre } from '../keynote/plan';
import type { Mount } from '../registry';
import { demander } from './conflits';
import { eventForm, shrink } from './evenement';
import { icone, menuPlus } from './outils';
import { texteForm } from './textes';
import { createGround } from '../rpg/render/ground';
import { buildCharacter } from '../rpg/render/people';
import { createThumbs, layOut, type Item } from '../rpg/render/scene';
import { createSprites } from '../rpg/render/sprites';
import { el } from '../rpg/ui/dom';
import { ASSET, ASSETS, footprint, GROUPES, type Asset, type Groupe } from '../rpg/world/catalog';
import { buildTerrain, buildWorld, fitsTerrain, H, TILE, toCarte, W, zoneAt, zoneOrigin, type Thing, type World } from '../rpg/world/world';

const PW = W * TILE, PH = H * TILE;

/** Ce qu'on est en train de poser : un objet neuf, un objet déplacé, ou un événement tiré de la liste. */
type Load =
  | { how: 'new'; type: string; v: number; evenement?: string }
  | { how: 'move'; index: number; fromX: number; fromY: number };

/** Ce qu'on modifie quand ce n'est pas un événement : les textes de la rétrospective, un mois (0 à 11) ou un chiffre. */
type Place = { genre: 'titre' } | { genre: 'mois' | 'chiffre'; i: number };
type Vue = 'rpg' | 'keynote';

export const mount: Mount = (root, initial, menu) => {
  const { mat: terrain } = buildTerrain();
  const { spriteFor } = createSprites();
  const looks = new Map(initial.personnages.map((p) => [p, buildCharacter(p)]));
  // Le même personnage garde le même dessin d'une lecture à l'autre. Un fichier importé peut en amener d'autres.
  const connus = new Map(initial.personnages.map((p) => [JSON.stringify(p), p]));
  const reconnaitre = (p: Personnage): Personnage => {
    const cle = JSON.stringify(p), deja = connus.get(cle);
    if (deja) return deja;
    connus.set(cle, p);
    looks.set(p, buildCharacter(p));
    return p;
  };
  const thumb = createThumbs(), ground = createGround();

  // ——— Document en cours : la carte, les événements et les autres textes. ———
  // Chaque modification crée de nouvelles listes : l'historique garde les anciennes.
  // `textes` : tout le reste de retro.json (titre, mois, chiffres, personnages, année…), tel qu'il est écrit.
  interface Doc { elements: ElementCarte[]; events: Obj[]; textes: Obj }
  const raw = JSON.parse(initial.source) as Obj, rawEvents = (raw.evenements ?? []) as Obj[], ids = eventIds(rawEvents);
  // En local, on écrit dans les fichiers du projet. Sur le site, tout reste dans le navigateur et repart en fichier.
  // Un projet en ligne s'enregistre sur le serveur, à plusieurs.
  const enLigne = EN_LIGNE && estProjet(initial.id), project = import.meta.env.DEV && initial.id !== PERSO && !enLigne;
  const distant = enLigne ? import('../../enligne/projets') : null;
  let version = 0;
  void distant?.then((d) => { version ||= d.versionOuverte; });
  let docId = initial.id;
  const baseId = initial.id === PERSO ? readPerso()?.base ?? DEFAULT_RETRO : initial.id;
  const chrono = (list: Obj[]) => [...list].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const lesTextes = ({ evenements: _, carte: __, ...reste }: Obj): Obj => reste;
  let textes = lesTextes(raw);
  /** retro.json avec d'autres textes. Un texte vidé disparaît du fichier. */
  const withTexts = (t: Obj): Obj => { const o = { ...raw, ...t }; for (const k in lesTextes(o)) if (!(k in t)) delete o[k]; return o; };
  /** Les données du jeu pour une liste d'événements. */
  const read = (list: Obj[], t = textes): Retro => {
    const r = parseRetro(initial.id, { ...withTexts(t), evenements: list }, retroFolder(baseId));
    return { ...r, carte: initial.carte, personnages: r.personnages.map(reconnaitre) };
  };
  // Un id écrit noir sur blanc : changer la date ou le titre ne défait plus le lien avec la carte.
  let events: Obj[] = rawEvents.map((e, i) => ({ id: ids[i], ...e }));
  let retro = read(events), eventById = new Map(retro.evenements.map((e) => [e.id, e]));
  // On part du monde complet, événements placés d'office compris : tout devient modifiable.
  let elements: ElementCarte[] = toCarte(buildWorld(retro), retro);
  let saved: Doc = { elements, events, textes }, hasCarte = !!retro.carte, source = initial.source;
  let past: Doc[] = [], future: Doc[] = [], lastField = '';
  let world!: World, items: Item[] = [], selected = -1, armed: Load | null = null, editing: string | null = null;
  /** Le formulaire ouvert, quand ce n'est pas celui d'un événement. */
  let place: Place | null = null;
  let vue: Vue = new URLSearchParams(location.search).get('vue') === 'keynote' ? 'keynote' : 'rpg';
  const adresse = (id: string) => `?mode=editeur&retro=${id}${vue === 'keynote' ? '&vue=keynote' : ''}`;

  const dirty = () => elements !== saved.elements || events !== saved.events || textes !== saved.textes;
  const rebuild = () => {
    world = buildWorld({ ...retro, carte: elements }, false);
    items = layOut(world, retro, spriteFor, looks);
    ground.update(world);
    keepDraft();
    paintPanel();
    paintBar();
    paintKeynote();
  };
  const setData = (next: Obj[], t: Obj) => {
    if (next === events && t === textes) return;
    retro = read(next, t);
    events = next;
    textes = t;
    eventById = new Map(retro.evenements.map((e) => [e.id, e]));
  };
  /** `field` : des retouches successives du même champ ne comptent que pour une seule annulation. */
  const commit = (next: ElementCarte[], select = -1, nextEvents = events, field = '', nextTexts = textes) => {
    if (!field || field !== lastField) past = [...past.slice(-199), { elements, events, textes }];
    lastField = field;
    future = [];
    setData(nextEvents, nextTexts);
    elements = next;
    selected = select;
    rebuild();
  };
  const travel = (from: Doc[], to: Doc[]) => {
    const d = from.pop();
    if (!d) return;
    to.push({ elements, events, textes });
    setData(d.events, d.textes);
    elements = d.elements;
    selected = -1;
    lastField = '';
    rebuild();
    if (editing) openForm(editing, false); else if (place) openPlace(place, false);
  };
  const undo = () => travel(past, future), redo = () => travel(future, past);

  // Brouillon : le travail non enregistré survit à un rechargement ou à une fermeture.
  const draftKey = () => `brouillon:${docId}`, basis = `${initial.source}\n${JSON.stringify(initial.carte)}`;
  let draftKept = true;
  const keepDraft = () => {
    try {
      if (dirty()) localStorage.setItem(draftKey(), JSON.stringify({ basis: savedBasis, elements, events, textes, ...(enLigne ? { depart: saved, version } : {}) }));
      else localStorage.removeItem(draftKey());
      draftKept = true;
    } catch {
      draftKept = false;
    }
  };
  let savedBasis = basis;
  const restoreDraft = () => {
    try {
      const d = JSON.parse(localStorage.getItem(draftKey()) ?? 'null') as (Doc & { basis: string; depart?: Doc; version?: number }) | null;
      if (!d) return false;
      // En ligne, quelqu'un a pu enregistrer depuis : on repart de l'ancienne version, et l'enregistrement assemblera les deux.
      const ancien = enLigne && d.basis !== basis && d.depart && d.version ? { depart: d.depart, version: d.version } : null;
      if (d.basis !== basis && !ancien && !confirm("Un travail non enregistré existe, mais les fichiers ont changé depuis. Le reprendre quand même ? Sinon, il sera effacé.")) { localStorage.removeItem(draftKey()); return false; }
      const known = d.elements.filter((e) => ASSET.has(e.type));
      // Un brouillon d'avant ne contient pas l'année ni les personnages : ils n'ont pas pu changer.
      const complet = (x?: Obj): Obj => (x && 'annee' in x ? x : { ...Object.fromEntries(Object.entries(textes).filter(([k]) => !x || !['sousTitre', 'mois', 'chiffres'].includes(k))), ...x });
      const t = complet(d.textes);
      read(d.events, t);
      past = [{ elements, events, textes }];
      setData(d.events, t);
      elements = known;
      if (ancien) { saved = { ...ancien.depart, textes: complet(ancien.depart.textes) }; version = ancien.version; savedBasis = d.basis; }
      return true;
    } catch (e) {
      console.warn('Brouillon illisible', e);
      return false;
    }
  };

  const edit = (index: number, change: Partial<ElementCarte>) => commit(elements.map((e, i) => (i === index ? { ...e, ...change } : e)), index);
  const holderOf = (id: string) => elements.findIndex((e) => e.evenement === id);
  const isFixed = (index: number) => !!ASSET.get(elements[index]?.type)?.fixe;

  const canPlace = (a: Asset, x: number, y: number, ignore = -1): boolean => {
    if (!fitsTerrain(terrain, a, x, y)) return false;
    // Un panneau reste dans le mois qu'il annonce.
    if (a.type === 'sign' && zoneAt(x, y) !== (elements[ignore]?.mois ?? 0) - 1) return false;
    const cells = new Set(footprint(a, x, y).map((c) => c.y * W + c.x));
    return !elements.some((e, i) => i !== ignore && Math.abs(e.x - x) < 8 && Math.abs(e.y - y) < 4
      && footprint(ASSET.get(e.type)!, e.x, e.y).some((c) => cells.has(c.y * W + c.x)));
  };
  /** Relie un événement à un objet. Un événement n'a qu'un objet : l'ancien redevient un simple décor. */
  const link = (index: number, id: string | undefined) => {
    if (isFixed(index) || elements[index].evenement === id) return;
    commit(elements.map((e, i) => {
      if (i === index) return without({ ...e, evenement: id });
      return id && e.evenement === id ? without({ ...e, evenement: undefined }) : e;
    }), index);
  };
  const without = (e: ElementCarte): ElementCarte => { if (e.evenement === undefined) delete e.evenement; return e; };
  // ——— Événements ———
  const isKeepsake = (type: string) => (DECORS as readonly string[]).includes(type);
  /** Enlève l'objet d'un événement. Un arbre ou un banc qu'on lui avait relié reste, comme simple décor. */
  const withoutHolder = (list: ElementCarte[], id: string) => list.flatMap((e) => (e.evenement !== id ? [e] : isKeepsake(e.type) ? [] : [without({ ...e, evenement: undefined })]));
  /** Pose l'objet d'un événement là où le jeu le mettrait. */
  const autoPlace = (list: ElementCarte[], from: Obj[], id: string): ElementCarte[] => {
    const r = read(from), spot = toCarte(buildWorld({ ...r, carte: list }), r).find((e) => e.evenement === id);
    return spot ? [...list, spot] : list;
  };
  const patchEvent = (id: string, change: Obj, field?: string) => {
    const next = events.map((e) => {
      if (e.id !== id) return e;
      const o: Obj = { ...e, ...change };
      for (const k of Object.keys(change)) if (o[k] === '' || (Array.isArray(o[k]) && !(o[k] as unknown[]).length)) delete o[k];
      return o;
    });
    const before = eventById.get(id)!.mois, month = read(next).evenements.find((e) => e.id === id)!.mois, at = holderOf(id);
    let list = elements;
    // Nouveau mois : l'objet suit, sauf s'il était volontairement posé ailleurs.
    if (month !== before && at >= 0 && zoneAt(elements[at].x, elements[at].y) === before) {
      list = autoPlace(withoutHolder(elements, id), next, id);
      say(`L'objet est passé en ${retro.mois[month].nom.toLowerCase()}.`);
    }
    const chosen = selected >= 0 && selected === at;
    commit(list, chosen || editing === id ? list.findIndex((e) => e.evenement === id) : list === elements ? selected : -1, next, field && `${id}:${field}`);
    if (list !== elements || month !== before) show(id);
  };
  const setObject = (id: string, type: string) => {
    const at = holderOf(id), a = ASSET.get(type)!, next = events.map((e) => (e.id === id && isKeepsake(type) ? { ...e, decor: type } : e));
    if (at < 0) return commit(elements, -1, next);
    const old = elements[at], was = ASSET.get(old.type)!, x = old.x + Math.round((was.w - a.w) / 2), y = old.y + was.h - a.h;
    const dx = [0, 1, -1, 2, -2].find((d) => canPlace(a, x + d, y, at));
    if (dx !== undefined) return commit(elements.map((e, i) => (i === at ? { ...e, type, x: x + dx, y } : e)), at, next);
    const moved = autoPlace(elements.filter((_, i) => i !== at), next, id), now = moved.findIndex((e) => e.evenement === id);
    commit(moved, now, next);
    say(now >= 0 ? "Trop grand pour cet endroit : l'objet a été posé plus loin." : "Pas la place dans ce mois : l'objet est à poser.");
    show(id);
  };
  const addEvent = () => {
    const seen = vue === 'keynote' ? apercu?.mois() ?? -1 : -1, month = vue === 'keynote' ? Math.max(0, seen) : zoneAt(Math.max(0, Math.min(W - 1, Math.floor((camX + vw() / 2) / TILE))), Math.max(0, Math.min(H - 1, Math.floor((camY + vh() / 2) / TILE))));
    const id = `e-${Date.now().toString(36)}`, next = [...events, { id, date: `${retro.annee}-${String(month + 1).padStart(2, '0')}-01`, titre: 'Nouvel événement' }];
    const list = autoPlace(elements, next, id);
    commit(list, list.findIndex((e) => e.evenement === id), next);
    openForm(id);
    show(id);
  };
  const removeEvent = (id: string) => {
    editing = null;
    commit(withoutHolder(elements, id), -1, events.filter((e) => e.id !== id));
    say('Événement supprimé. « Annuler » le fait revenir.');
  };
  /** Amène la vue sur l'objet d'un événement. */
  const show = (id: string) => { const e = elements[holderOf(id)]; if (e) centre(e.x + 1, e.y); apercu?.montrer(`evenement:${id}`); };
  const sendPhotos = async (files: File[], progress: (t: string) => void) => {
    const done: string[] = [], failed: string[] = [];
    for (const [i, f] of files.entries()) {
      progress(files.length > 1 ? `Envoi ${i + 1} sur ${files.length}…` : 'Envoi…');
      try {
        const name = slug(f.name.replace(/\.[^.]*$/, '')) || 'photo';
        // Dans un fichier à échanger, chaque photo pèse : on les réduit davantage.
        done.push(project ? await put(`photos/${name}.jpg`, await shrink(f), 'image/jpeg')
          : distant ? await (await distant).ajouterPhoto(docId, name, await shrink(f, 1400)) : await keepPhoto(name, await shrink(f, 1400)));
      } catch (e) {
        console.warn(f.name, e);
        failed.push(e instanceof DOMException ? `${f.name} (format non reconnu)` : `${f.name} (${(e as Error).message})`);
      }
    }
    if (failed.length) say(`Pas ajouté : ${failed.join(', ')}`);
    return done;
  };
  let form: HTMLElement | null = null;
  /** Valide le champ en cours de saisie : un champ n'est pris en compte que quand on le quitte. */
  const flush = () => { const f = document.activeElement; if (form && f instanceof HTMLElement && form.contains(f)) f.blur(); };
  const openForm = (id: string, focus = true) => {
    if (focus) flush();
    if (!eventById.has(id)) return closeForm();
    const scroll = form?.scrollTop ?? 0, same = editing === id;
    editing = id;
    place = null;
    form?.remove();
    form = eventForm({
      brut: () => events.find((e) => e.id === id)!,
      lu: () => eventById.get(id)!,
      personnages: retro.personnages,
      objets: ASSETS.filter((a) => isKeepsake(a.type)),
      objet: () => { const e = elements[holderOf(id)]; return e ? ASSET.get(e.type)! : null; },
      patch: (change, field) => patchEvent(id, change, field),
      setObjet: (type) => setObject(id, type),
      envoyer: sendPhotos,
      dire: say,
      supprimer: () => removeEvent(id),
      fermer: () => { flush(); closeForm(); agenda.querySelector<HTMLElement>(`[data-edit="${CSS.escape(id)}"]`)?.focus(); },
    });
    panel.append(form);
    if (same) form.scrollTop = scroll;
    paintPanel();
    apercu?.montrer(cible());
    if (focus) { const t = form.querySelector('input')!; t.focus(); t.select(); }
  };
  const closeForm = () => { editing = null; place = null; paintPanel(); apercu?.montrer(''); };

  // ——— Titre, mois et chiffres ———
  /** Remplace un texte de premier niveau ; vide, il est retiré du fichier. */
  const patchTexts = (key: string, value: unknown, field = '') => {
    const next = { ...textes, [key]: value };
    if (value === '' || (Array.isArray(value) && !value.length) || (isObj(value) && !Object.keys(value).length)) delete next[key];
    commit(elements, selected, events, field && `texte:${field}`, next);
  };
  const patchMonth = (i: number, key: 'titre' | 'resume', value: string) => {
    const all = isObj(textes.mois) ? textes.mois : {}, n = String(i + 1), one: Obj = { ...(isObj(all[n]) ? all[n] : {}), [key]: value };
    if (!value) delete one[key];
    const next = { ...all, [n]: one };
    if (!Object.keys(one).length) delete next[n];
    patchTexts('mois', next, `mois${n}${key}`);
  };
  const figures = () => (Array.isArray(textes.chiffres) ? (textes.chiffres as Obj[]) : []);
  const addFigure = () => {
    patchTexts('chiffres', [...figures(), { valeur: '0', legende: 'nouveau chiffre' }]);
    openPlace({ genre: 'chiffre', i: figures().length - 1 });
  };
  const moveFigure = (i: number, to: number) => {
    const list = [...figures()];
    list.splice(to, 0, ...list.splice(i, 1));
    place = { genre: 'chiffre', i: to };
    patchTexts('chiffres', list);
    openPlace(place, false);
  };
  const openPlace = (p: Place, focus = true) => {
    if (focus) flush();
    if (p.genre === 'chiffre' && !retro.chiffres[p.i]) return closeForm();
    editing = null;
    place = p;
    form?.remove();
    const base = { dire: say, fermer: () => { flush(); closeForm(); } };
    if (p.genre === 'titre') {
      form = texteForm({ ...base, titre: 'Titre', champs: [
        { nom: 'Titre', valeur: retro.titre, requis: 'La rétrospective doit garder un titre.', poser: (v) => patchTexts('titre', v, 'titre') },
        { nom: 'Sous-titre', valeur: retro.sousTitre, poser: (v) => patchTexts('sousTitre', v, 'sousTitre') }] });
    } else if (p.genre === 'mois') {
      const m = retro.mois[p.i];
      form = texteForm({ ...base, titre: m.nom, note: "Dans le jeu, ces textes s'affichent à l'arrivée dans le mois et sur son panneau. Dans la keynote, ils ouvrent le mois.", champs: [
        { nom: 'Titre', valeur: m.titre, poser: (v) => patchMonth(p.i, 'titre', v) },
        { nom: 'Résumé', valeur: m.resume, long: true, poser: (v) => patchMonth(p.i, 'resume', v) }] });
    } else {
      const { i } = p, c = retro.chiffres[i], set = (key: string, v: string) => patchTexts('chiffres', figures().map((x, j) => (j === i ? { ...x, [key]: v } : x)), `chiffre${i}${key}`);
      form = texteForm({ ...base, titre: 'Chiffre', note: "Dans la keynote, une valeur de plus de 9 caractères prend un écran entier. Une légende qui commence par « devient une citation.", champs: [
        { nom: 'Valeur', valeur: c.valeur, requis: 'Un chiffre doit garder une valeur.', poser: (v) => set('valeur', v) },
        { nom: 'Légende', valeur: c.legende, long: true, requis: 'Un chiffre doit garder une légende.', poser: (v) => set('legende', v) }], actions: [
        ...(i > 0 ? [{ nom: 'Monter', run: () => moveFigure(i, i - 1) }] : []),
        ...(i < retro.chiffres.length - 1 ? [{ nom: 'Descendre', run: () => moveFigure(i, i + 1) }] : []),
        { nom: 'Supprimer', run: () => { closeForm(); patchTexts('chiffres', figures().filter((_, j) => j !== i)); say('Chiffre supprimé. « Annuler » le fait revenir.'); } }] });
    }
    panel.append(form);
    paintPanel();
    apercu?.montrer(cible());
    if (focus) { const t = form.querySelector('input')!; t.focus(); t.select(); }
  };

  const remove = (index: number) => {
    if (index < 0 || isFixed(index)) return;
    commit(elements.filter((_, i) => i !== index));
  };

  // ——— Interface ———
  const canvas = el('canvas', { class: 'world', tabindex: '0', 'aria-label': 'Carte à modifier' }), ctx = canvas.getContext('2d')!;
  const hint = el('div', { class: 'label ed-tip' });
  const stage = el('div', { class: 'ed-stage' }, canvas, hint);

  // ——— Aperçu de la keynote ———
  // Dans une racine à part : les styles du jeu et ceux de la keynote ne se mélangent pas.
  const host = el('div', { class: 'ed-keynote' }), ecran = el('div', { style: 'height:100%' });
  host.attachShadow({ mode: 'open' }).append(el('style', { text: `* { box-sizing: border-box; } ${keynoteCss}` }), ecran);
  let apercu: Keynote | null = null;
  /** Ce qui est ouvert dans le panneau, sous le nom que lui donne la keynote. */
  const cible = () => (editing ? `evenement:${editing}` : !place ? '' : place.genre === 'titre' ? 'titre' : `${place.genre}:${place.genre === 'mois' ? place.i + 1 : place.i}`);
  const paintKeynote = () => {
    if (vue !== 'keynote') return;
    const y = apercu?.page.scrollTop ?? 0;
    apercu?.fermer();
    apercu = keynote(ecran, retro, { edition: true });
    apercu.page.scrollTop = y;
    apercu.montrer(cible());
  };
  const choose = (name: string) => {
    const at = name.indexOf(':'), key = at < 0 ? name : name.slice(0, at), rest = name.slice(at + 1);
    if (key === 'evenement') openForm(rest);
    else if (key === 'mois') openPlace({ genre: 'mois', i: Number(rest) - 1 });
    else if (key === 'chiffre') openPlace({ genre: 'chiffre', i: Number(rest) });
    else openPlace({ genre: 'titre' });
  };
  // Appuyer ailleurs valide le champ en cours, donc redessine l'aperçu avant que le clic n'arrive :
  // on retient ce qui était sous le pointeur au moment d'appuyer.
  let pressed: { name: string; x: number; y: number } | null = null;
  const inPage = (e: Event) => e.composedPath().some((n) => n instanceof HTMLElement && n.tagName === 'MAIN');
  host.addEventListener('pointerdown', (e) => {
    const hit = e.composedPath().find((n): n is HTMLElement => n instanceof HTMLElement && !!n.dataset.cible);
    pressed = hit && e.button === 0 ? { name: hit.dataset.cible!, x: e.clientX, y: e.clientY } : null;
  });
  host.addEventListener('pointerup', (e) => { const p = pressed; pressed = null; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) setTimeout(() => choose(p.name)); });
  host.addEventListener('pointercancel', () => { pressed = null; });
  host.addEventListener('click', (e) => { if (inPage(e)) { e.preventDefault(); e.stopPropagation(); } }, true);

  const status = el('span', { class: 'ed-status', role: 'status' });
  const undoB = icone('annuler', 'Annuler (Ctrl+Z)', () => undo());
  const redoB = icone('retablir', 'Rétablir (Ctrl+Y)', () => redo());
  const autoB = el('button', { type: 'button', text: "Remettre la carte d'origine", title: 'Remet tout comme le jeu le place tout seul', onclick: () => commit(toCarte(buildWorld({ ...retro, carte: null }), retro)) });
  const clearB = el('button', { type: 'button', text: 'Vider la carte', title: "Ne garde que les panneaux et l'horloge", onclick: () => commit(elements.filter((e) => ASSET.get(e.type)?.fixe)) });
  /** Quitte l'éditeur pour un autre mode, ou l'accueil. Le travail en cours est enregistré avant, sinon on reste. */
  const leaveTo = async (href: string) => {
    flush();
    if (dirty() && !(project || enLigne ? await save() : keep())) return;
    const u = new URL(href, location.href);
    if (!u.searchParams.has('page')) u.searchParams.set('retro', docId);
    location.href = u.href;
  };
  menu.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    e.preventDefault();
    void leaveTo(a.href);
  });
  const give = (name: string, body: string) => {
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  /** Le contenu de retro.json. `carte` : avec la carte dedans, pour un fichier qui se suffit à lui-même. */
  const content = (doc: Doc, carte: boolean): Obj => {
    const o: Obj = { ...withTexts(doc.textes), evenements: chrono(doc.events), carte: doc.elements };
    if (!carte) delete o.carte;
    return o;
  };
  /** Donne à la personne un fichier unique : événements, carte et photos. */
  const giveFile = async () => {
    const { text, absentes } = await exportFile(content({ elements, events, textes }, true), baseId), name = `${slug(retro.titre) || 'retrospective'}-${retro.annee}.json`;
    give(name, text);
    say(absentes.length ? `${name} téléchargé, mais sans ${absentes.length > 1 ? `${absentes.length} photos introuvables` : 'une photo introuvable'} : ${absentes.join(', ')}` : `${name} téléchargé. Garde-le : il contient tout, photos comprises.`);
  };
  /** Remplace le contenu d'un projet en ligne. Comme toute modification : on peut annuler, et rien ne part avant « Enregistrer ». */
  const importOnline = async (file: File): Promise<boolean> => {
    let brut: unknown;
    try { brut = JSON.parse(await file.text()); } catch { brut = null; }
    if (!isObj(brut)) throw new RetroError(`« ${file.name} » n'est pas un fichier de rétrospective.`);
    if (parseCarte(brut)) return false;
    parseRetro(initial.id, brut);
    const { raw: pret, absentes } = await (await distant!).importerPhotos(docId, brut, (n) => say(`Envoi des photos… ${n}`));
    flush();
    const list = (pret.evenements ?? []) as Obj[], listIds = eventIds(list), nextEvents = list.map((e, i) => ({ id: listIds[i], ...e })), t = lesTextes(pret);
    const r = { ...read(nextEvents, t), carte: innerCarte(pret) };
    editing = null;
    place = null;
    commit(toCarte(buildWorld(r), r), -1, nextEvents, '', t);
    say(absentes.length ? `Fichier importé, sans ${absentes.length > 1 ? `${absentes.length} photos introuvables` : 'une photo introuvable'}. Reste à enregistrer.` : 'Fichier importé. Reste à enregistrer.');
    return true;
  };
  const importHere = async () => {
    flush();
    const file = await pickFile();
    if (!file) return;
    try {
      if (enLigne && (await importOnline(file))) return;
      const got = await importFile(file);
      if (got === 'annule') return;
      if (got === 'importee') { left = true; location.href = adresse(PERSO); return; }
      commit(got.carte.filter((e) => ASSET.has(e.type)).map((e) => (e.evenement && !eventById.has(e.evenement) ? without({ ...e, evenement: undefined }) : e)));
      say('Carte importée. « Annuler » revient à la précédente.');
    } catch (e) {
      say(e instanceof RetroError ? [e.message, ...e.details.slice(0, 3)].join(' ') : `Pas importé : ${(e as Error).message}.`);
    }
  };
  let left = false;
  const download = el('button', { type: 'button', text: 'Télécharger', title: 'Un seul fichier avec la carte, les événements et les photos', onclick: () => { flush(); void giveFile(); } });
  const importB = el('button', { type: 'button', text: 'Importer un fichier', title: enLigne ? 'Remplacer le contenu de ce projet par un fichier, ou seulement sa carte' : 'Ouvrir un fichier enregistré depuis le site, ou une carte seule', onclick: () => void importHere() });
  const saveB = el('button', { class: 'key next', type: 'button', text: 'Enregistrer', title: 'Ctrl+S', onclick: () => void save() });
  const playB = icone('jouer', 'Jouer', () => void leaveTo(`?mode=${vue}`));
  const onlineB = el('button', { type: 'button', text: 'Mettre en ligne', title: 'Pour y travailler à plusieurs, avec un compte', onclick: () => { flush(); if (keep()) location.href = PAGE_PROJETS; } });
  const vues = ([['rpg', 'Aventure'], ['keynote', 'Keynote']] as const).map(([id, text]) => el('button', { type: 'button', class: 'ed-tab', 'data-vue': id, text, onclick: () => showVue(id) }));
  const bar = el('header', { class: 'ed-bar' },
    el('h1', { class: 'sr', text: 'Éditeur' }), el('div', { class: 'ed-vues', role: 'group', 'aria-label': 'Ce que montre l\'éditeur' }, ...vues), status,
    undoB, redoB, playB, menuPlus([EN_LIGNE && !project && !enLigne ? onlineB : null, importB, project || enLigne ? download : null, autoB, clearB]), saveB, menu);

  let message = '', messageTimer = 0;
  const say = (text: string) => { message = text; clearTimeout(messageTimer); messageTimer = window.setTimeout(() => { message = ''; paintBar(); }, 6000); paintBar(); };
  const paintBar = () => {
    menu.querySelector('.mm-projet')!.textContent = retro.titre;
    undoB.disabled = !past.length;
    redoB.disabled = !future.length;
    status.textContent = message || (dirty() ? (draftKept ? 'Pas encore enregistré, brouillon gardé' : 'Modifications non enregistrées') : enLigne ? 'Enregistré en ligne' : docId === PERSO ? 'Gardé dans ce navigateur' : hasCarte ? 'Tout est enregistré' : 'Carte automatique');
  };
  /** Envoie un fichier au serveur local et rend le chemin où il l'a rangé. */
  const put = async (file: string, body: string | Blob, type = 'application/json'): Promise<string> => {
    const res = await fetch(`${import.meta.env.BASE_URL}__enregistrer/${initial.id}/${file}`, { method: 'PUT', headers: { 'content-type': type }, body }).catch(() => { throw new Error('le serveur local ne répond pas, relance npm run dev'); });
    const text = await res.text();
    if (!res.ok) throw new Error(text || 'le serveur local est trop ancien, arrête-le avec Ctrl+C puis relance npm run dev');
    return text;
  };
  let saving = false;
  const settle = () => {
    savedBasis = `${source}\n${JSON.stringify(hasCarte ? parseCarte({ elements: saved.elements }) : null)}`;
    keepDraft();
    paintBar();
  };
  /** Garde le travail dans ce navigateur. Partie de celle du site, elle devient la rétrospective de la personne. */
  const keep = (): boolean => {
    if (docId !== PERSO && readPerso() && !confirm('Une autre rétrospective est déjà ouverte dans ce navigateur. La remplacer par celle-ci ?')) return false;
    try {
      const text = writeRetro(content({ elements, events, textes }, true));
      writePerso(text, baseId);
      source = text;
      saved = { elements, events, textes };
      hasCarte = true;
      if (docId !== PERSO) {
        localStorage.removeItem(draftKey());
        localStorage.removeItem(`retro:${PERSO}`);
        docId = PERSO;
        history.replaceState(null, '', adresse(PERSO));
      }
      settle();
      return true;
    } catch (e) {
      say(`Pas enregistré : ${(e as Error).message}.`);
      return false;
    }
  };
  /** Assemble le travail en cours et la version enregistrée par quelqu'un d'autre. Faux si la personne renonce. */
  const assemble = async (v: Version): Promise<boolean> => {
    const brut = JSON.parse(v.source) as Obj, list = (brut.evenements ?? []) as Obj[], listIds = eventIds(list);
    await (await distant!).ouvrirPhotos(docId, brut);
    flush();
    const autre: Doc = { events: list.map((e, i) => ({ id: listIds[i], ...e })), textes: lesTextes(brut), elements: innerCarte(brut)?.filter((e) => ASSET.has(e.type)) ?? saved.elements };
    let next = autre;
    if (dirty()) {
      const f = fusionner(saved, { elements, events, textes }, autre), choix = f.conflits.length ? await demander(view, f.conflits) : undefined;
      if (choix === null) return false;
      next = f.resultat(choix);
    }
    setData(next.events, next.textes);
    elements = next.elements;
    saved = autre;
    source = v.source;
    version = v.version;
    hasCarte = true;
    // Revenir avant l'assemblage effacerait les changements de l'autre : l'historique repart d'ici.
    past = []; future = []; lastField = ''; selected = -1;
    rebuild();
    if (editing) openForm(editing, false); else if (place) openPlace(place, false);
    return true;
  };
  const saveOnline = async (): Promise<boolean> => {
    if (saving) return false;
    saving = true;
    let received = false, sentAny = false;
    say('Enregistrement…');
    try {
      const d = await distant!;
      for (;;) {
        if (dirty()) {
          const sent: Doc = { elements, events, textes }, text = writeRetro(content(sent, true)), v = await d.enregistrer(docId, text, version);
          if (v) { version = v; source = text; saved = sent; hasCarte = sentAny = true; break; }
        }
        const autre = await d.lire(docId);
        if (!autre) throw new Error("ce projet n'existe plus, ou ton compte n'y a plus accès");
        if (autre.version === version) { if (dirty()) throw new Error('le serveur a refusé'); break; }
        if (!(await assemble(autre))) { say("Pas enregistré : quelqu'un a changé la même chose. Enregistre de nouveau pour choisir."); return false; }
        received = true;
      }
      say(received ? (sentAny ? "Enregistré, avec les changements faits par quelqu'un d'autre" : "Les changements faits par quelqu'un d'autre ont été ajoutés") : sentAny ? 'Enregistré en ligne' : 'Tout est déjà enregistré');
      return true;
    } catch (e) {
      say(`Pas enregistré : ${(e as Error).message}.`);
      return false;
    } finally {
      saving = false;
      settle();
    }
  };
  const save = async (): Promise<boolean> => {
    flush();
    if (enLigne) return saveOnline();
    if (!project) { const ok = keep(); if (ok) await giveFile(); return ok; }
    if (saving) return false;
    saving = true;
    const sent: Doc = { elements, events, textes }, done: string[] = [];
    try {
      const inside = 'carte' in raw;
      if (sent.events !== saved.events || sent.textes !== saved.textes || inside) {
        // Modifié à la main entre-temps ? On n'écrase pas.
        const now = await fetch(`${retroFolder(initial.id)}retro.json`, { cache: 'no-store' }).then((r) => r.text()).catch(() => source);
        if (now !== source) throw new Error("retro.json a été modifié en dehors de l'éditeur. Recharge la page pour voir ses changements");
        const text = writeRetro(content(sent, false));
        await put('retro.json', text);
        source = text;
        saved = { ...saved, events: sent.events, textes: sent.textes };
        done.push('retro.json');
      }
      // Une carte écrite dans retro.json passe désormais dans son propre fichier.
      // Sans carte à soi et sans rien avoir déplacé, le jeu continue de tout placer lui-même.
      if (sent.elements !== saved.elements || inside || (!hasCarte && !done.length)) {
        await put('carte.json', writeCarte(sent.elements));
        saved = { ...saved, elements: sent.elements };
        hasCarte = true;
        delete raw.carte;
        done.push('carte.json');
      }
      say(done.length ? `Enregistré : ${done.join(' et ')}` : 'Tout est déjà enregistré');
      return true;
    } catch (e) {
      say(`Pas enregistré : ${(e as Error).message}.`);
      return false;
    } finally {
      saving = false;
      settle();
    }
  };

  // Palette
  const picture = (type: string, v = 0, zone = 4) => {
    const a = ASSET.get(type)!, src = spriteFor({ kind: type, x: 0, y: 0, w: a.w, h: a.h, zone, variant: v } as Thing).frames[0];
    const c = el('canvas', { width: src.width, height: src.height, 'aria-hidden': 'true' });
    c.getContext('2d')!.drawImage(src, 0, 0);
    // Agrandi d'un facteur entier quand il est petit, réduit quand il est trop grand pour la case.
    const k = Math.min(src.width <= 38 && src.height <= 36 ? 2 : 1, 84 / src.width, 72 / src.height);
    c.style.width = `${src.width * k}px`;
    return c;
  };
  const shelf = el('div', { class: 'ed-shelf' });
  const tabs = GROUPES.map((g) => el('button', { type: 'button', class: 'ed-tab', text: g, onclick: () => showGroup(g) }));
  const showGroup = (g: Groupe) => {
    tabs.forEach((t, i) => t.setAttribute('aria-pressed', String(GROUPES[i] === g)));
    shelf.replaceChildren(...ASSETS.filter((a) => a.groupe === g && !a.fixe).map((a) => {
      const b = el('button', { type: 'button', class: 'ed-asset', 'data-type': a.type }, el('span', { class: 'ed-pic' }, picture(a.type)), el('span', { text: a.nom }));
      carry(b, () => ({ how: 'new', type: a.type, v: Math.floor(Math.random() * 12) }));
      return b;
    }));
    paintArmed();
  };
  const paintArmed = () => {
    for (const b of shelf.querySelectorAll<HTMLElement>('.ed-asset')) b.setAttribute('aria-pressed', String(armed?.how === 'new' && !armed.evenement && armed.type === b.dataset.type));
    canvas.style.cursor = armed ? 'copy' : '';
  };
  const palette = el('aside', { class: 'ed-side', 'aria-label': 'Objets' },
    el('div', { class: 'ed-tabs' }, ...tabs), shelf,
    el('p', { class: 'ed-help', text: 'Glisse un objet sur la carte, ou clique dessus puis clique sur la carte autant de fois que tu veux. Échap pour arrêter.' }));

  // Panneau de droite : l'objet choisi, puis les événements.
  const inspector = el('section', { class: 'ed-inspector' }), agenda = el('section', { class: 'ed-agenda' });
  const panel = el('aside', { class: 'ed-side ed-right', 'aria-label': 'Contenu' }, inspector, agenda);

  const warnings = (index: number): string[] => {
    const e = elements[index], ev = e?.evenement ? eventById.get(e.evenement) : undefined, warn: string[] = [];
    if (ev && world.unreachable.includes(retro.evenements.indexOf(ev))) warn.push("On ne peut pas rejoindre cet objet à pied. Dégage un passage jusqu'au chemin.");
    if (ev && zoneAt(e.x, e.y) !== ev.mois) warn.push(`Cet événement est en ${retro.mois[ev.mois].nom.toLowerCase()}, mais l'objet est posé en ${retro.mois[zoneAt(e.x, e.y)].nom.toLowerCase()}.`);
    return warn;
  };
  const paintPanel = () => {
    if (!editing && !place) { form?.remove(); form = null; }
    panel.classList.toggle('editing', !!form);
    if (form && editing) form.querySelector('.ed-warns')!.replaceChildren(...warnings(holderOf(editing)).map((w) => el('p', { class: 'ed-warn', text: w })));
    const e = elements[selected], a = e && ASSET.get(e.type);
    if (vue === 'keynote') {
      inspector.replaceChildren(el('h2', { text: 'Keynote' }), el('p', { text: "Clique sur un écran ou une tuile pour le modifier. Le triangle, en haut, ouvre la vraie page avec ses animations." }));
    } else if (!e || !a) {
      inspector.replaceChildren(el('h2', { text: 'Aucun objet choisi' }), el('p', { text: "Clique sur un objet de la carte pour le relier à un événement. Glisse-le pour le déplacer." }));
    } else {
      const zone = e.mois ? e.mois - 1 : zoneAt(e.x, e.y), ev = e.evenement ? eventById.get(e.evenement) : undefined, warn = warnings(selected);
      const select = el('select', { id: 'ed-event', onchange: () => link(selected, select.value || undefined) }, el('option', { value: '', text: 'Aucun, simple décor' }),
        ...retro.mois.filter((m) => m.evenements.length).map((m) => el('optgroup', { label: m.nom }, ...m.evenements.map((x) => el('option', { value: x.id, text: x.titre })))));
      select.value = ev?.id ?? '';
      inspector.replaceChildren(...[
        el('div', { class: 'ed-what' }, el('span', { class: 'ed-pic' }, picture(e.type, e.v, zone)), el('div', {}, el('h2', { text: a.nom }), el('p', { text: a.type === 'sign' ? `Annonce ${retro.mois[zone].nom.toLowerCase()}` : a.type === 'summary' ? 'Ouvre le bilan' : retro.mois[zoneAt(e.x, e.y)].nom }))),
        a.fixe ? el('p', { text: 'Indispensable au jeu : tu peux le déplacer, pas le retirer.' }) : el('label', { for: 'ed-event', text: 'Événement à découvrir ici' }),
        a.fixe ? null : select,
        ...warn.map((w) => el('p', { class: 'ed-warn', text: w })),
        el('div', { class: 'ed-actions' },
          ev ? el('button', { class: 'key', type: 'button', text: "Modifier l'événement", onclick: () => openForm(ev.id) }) : null,
          a.variantes ? el('button', { class: 'key', type: 'button', text: 'Autre modèle', onclick: () => edit(selected, { v: nextLook(selected) }) }) : null,
          a.fixe ? null : el('button', { class: 'key', type: 'button', text: 'Retirer', title: 'Suppr', onclick: () => remove(selected) })),
      ].filter((n) => n !== null));
    }
    const on = retro.evenements.filter((x) => holderOf(x.id) >= 0).length, scroll = agenda.scrollTop;
    const big = new Set(vue === 'keynote' ? retro.mois.flatMap((m) => chapitre(m).forts.map((x) => x.id)) : []);
    const pencil = (label: string, name: string) => el('button', { type: 'button', class: 'ed-pen', 'aria-label': `Modifier « ${label} »`, title: 'Modifier', onclick: () => choose(name) }, pen());
    agenda.replaceChildren(
      el('div', { class: 'ed-ligne ed-titre' }, el('h2', { text: retro.titre }), pencil(retro.titre, 'titre')),
      el('div', { class: 'ed-form-head' }, el('h2', { text: 'Événements' }), el('button', { type: 'button', class: 'key', text: 'Ajouter', 'aria-label': 'Ajouter un événement', onclick: () => addEvent() })),
      el('p', { text: vue === 'keynote' ? `${big.size} en grand, les autres dans les grilles.` : !retro.evenements.length ? "Aucun pour l'instant." : on === retro.evenements.length ? 'Tous ont un objet sur la carte.' : `${on} sur ${retro.evenements.length} ont un objet. Les autres seront placés tout seuls dans le jeu.` }),
      ...retro.mois.flatMap((m) => [
        el('div', { class: 'ed-ligne' }, el('h3', { text: m.titre ? `${m.nom} : ${m.titre}` : m.nom }), pencil(m.nom, `mois:${m.index + 1}`)),
        el('ul', {}, ...m.evenements.map((x) => entry(x, big.has(x.id))))]),
      el('div', { class: 'ed-form-head ed-suite' }, el('h2', { text: 'Chiffres' }), el('button', { type: 'button', class: 'key', text: 'Ajouter', 'aria-label': 'Ajouter un chiffre', onclick: () => addFigure() })),
      el('ul', {}, ...retro.chiffres.map((c, i) => el('li', {}, el('button', { type: 'button', class: 'ed-event ed-chiffre', onclick: () => choose(`chiffre:${i}`) },
        el('span', { class: 'ed-text' }, el('strong', { text: c.valeur }), el('span', { text: c.legende })))))));
    agenda.scrollTop = scroll;
  };
  /** Le prochain numéro de variante dont le dessin est vraiment différent. */
  const nextLook = (index: number) => {
    const e = elements[index], a = ASSET.get(e.type)!, look = (v: number) => spriteFor({ kind: e.type, x: e.x, y: e.y, w: a.w, h: a.h, zone: zoneAt(e.x, e.y), variant: v } as Thing);
    for (let i = 1; i < 12; i++) if (look((e.v + i) % 12) !== look(e.v)) return (e.v + i) % 12;
    return e.v;
  };
  const pen = () => {
    const c = el('canvas', { width: 11, height: 11, 'aria-hidden': 'true' }), g = c.getContext('2d')!;
    g.fillStyle = '#27304a';
    ['.......##..', '......####.', '.....#.####', '....#...##.', '...#...#...', '..#...#....', '.#...#.....', '##..#......', '#.##.......', '###........'].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') g.fillRect(x, y, 1, 1); }));
    return c;
  };
  const entry = (ev: Evenement, big: boolean) => {
    const at = holderOf(ev.id), type = at >= 0 ? elements[at].type : ev.decor;
    const b = el('button', { type: 'button', class: 'ed-event', 'aria-pressed': String(at >= 0 && at === selected) },
      el('span', { class: 'ed-pic' }, picture(type, at >= 0 ? elements[at].v : 0, ev.mois)),
      el('span', { class: 'ed-text' }, el('strong', { text: ev.titre }), el('span', { text: formatDate(ev) })),
      vue === 'keynote' ? (big ? el('span', { class: 'ed-todo', text: 'En grand' }) : null) : at < 0 ? el('span', { class: 'ed-todo', text: 'À poser' }) : world.unreachable.includes(retro.evenements.indexOf(ev)) ? el('span', { class: 'ed-todo bad', text: 'Inaccessible' }) : null);
    // Dans la keynote, rien à poser : on ouvre l'événement.
    if (vue === 'keynote') b.addEventListener('click', () => openForm(ev.id));
    // Sans objet : on en pose un neuf. Déjà posé : on déplace le sien.
    else carry(b, () => ({ how: 'new', type, v: at >= 0 ? elements[at].v : 0, evenement: ev.id }), () => {
      if (at < 0) return false;
      selected = at;
      centre(elements[at].x + 1, elements[at].y);
      paintPanel();
      return true;
    });
    return el('li', {}, b, el('button', { type: 'button', class: 'ed-pen', 'data-edit': ev.id, 'aria-label': `Modifier « ${ev.titre} »`, title: 'Modifier', onclick: () => { selected = at; show(ev.id); openForm(ev.id); } }, pen()));
  };

  const view = el('div', { class: 'rpg editeur' }, bar, el('div', { class: 'ed-main' }, palette, stage, host, panel));
  root.append(view);
  const showVue = (next: Vue) => {
    flush();
    arm(null);
    vue = next;
    const kn = vue === 'keynote';
    view.classList.toggle('en-keynote', kn);
    for (const v of vues) v.setAttribute('aria-pressed', String(v.dataset.vue === vue));
    palette.hidden = stage.hidden = autoB.hidden = clearB.hidden = kn;
    host.hidden = !kn;
    playB.setAttribute('aria-label', kn ? 'Voir la keynote' : 'Jouer');
    if (!kn) { apercu?.fermer(); apercu = null; }
    history.replaceState(null, '', adresse(docId));
    paintPanel();
    paintKeynote();
    if (!kn && editing) show(editing);
  };

  // ——— Vue ———
  let scale = 2, camX = 0, camY = 0;
  const vw = () => canvas.width / scale, vh = () => canvas.height / scale;
  const clampCam = () => {
    const fit = (v: number, size: number, max: number) => (size >= max ? (max - size) / 2 : Math.max(-40, Math.min(max - size + 40, v)));
    camX = fit(camX, vw(), PW); camY = fit(camY, vh(), PH);
  };
  const centre = (x: number, y: number) => { camX = x * TILE - vw() / 2; camY = y * TILE - vh() / 2; clampCam(); };
  let ready = false;
  const resize = () => {
    if (stage.hidden) return;
    const dpr = devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(stage.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(stage.clientHeight * dpr));
    if (!ready) { ready = true; scale = Math.max(1, Math.round(2 * dpr)); centre(16, 10); }
    clampCam();
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(stage);
  const toWorld = (cx: number, cy: number) => {
    const b = canvas.getBoundingClientRect();
    return { x: camX + ((cx - b.left) / b.width) * vw(), y: camY + ((cy - b.top) / b.height) * vh(), over: cx >= b.left && cx < b.right && cy >= b.top && cy < b.bottom };
  };

  /** L'objet dont on touche un pixel dessiné, le plus en avant d'abord. */
  const pixels = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
  const pick = (wx: number, wy: number): number => {
    for (let k = items.length - 1; k >= 0; k--) {
      const it = items[k];
      if (!it.sprite || it.thing.element === undefined || wx < it.x || wy < it.y || wx >= it.x + it.w || wy >= it.y + it.h) continue;
      const img = it.sprite.frames[0];
      let data = pixels.get(img);
      if (!data) pixels.set(img, (data = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data));
      if (data[(Math.floor(wy - it.y) * img.width + Math.floor(wx - it.x)) * 4 + 3] > 100) return it.thing.element;
    }
    return -1;
  };

  // ——— Poser et déplacer ———
  let pointer = { x: 0, y: 0, over: false }, carrying: Load | null = null, hover = -1;
  interface Aim { a: Asset; x: number; y: number; v: number; ok: boolean; onto: number }
  /** Où tomberait ce qu'on tient, et s'il y a la place. */
  const aim = (load: Load): Aim => {
    if (load.how === 'move') {
      const e = elements[load.index], a = ASSET.get(e.type)!;
      const x = e.x + Math.round((pointer.x - load.fromX) / TILE), y = e.y + Math.round((pointer.y - load.fromY) / TILE);
      return { a, x, y, v: e.v, ok: canPlace(a, x, y, load.index), onto: -1 };
    }
    // Un événement lâché sur un objet existant se relie à lui.
    const own = load.evenement ? holderOf(load.evenement) : -1, under = load.evenement ? pick(pointer.x, pointer.y) : -1;
    const a = ASSET.get(load.type)!, tall = spriteFor({ kind: a.type, x: 0, y: 0, w: a.w, h: a.h, zone: 4, variant: load.v } as Thing).frames[0].height;
    const x = Math.round(pointer.x / TILE - a.w / 2), y = Math.round((pointer.y + tall / 2) / TILE) - a.h;
    if (under >= 0 && under !== own && !isFixed(under)) return { a, x, y, v: load.v, ok: true, onto: under };
    return { a, x, y, v: load.v, ok: canPlace(a, x, y, own), onto: -1 };
  };
  const drop = (load: Load) => {
    const t = aim(load);
    if (!t.ok) return say("Pas la place ici : le chemin, l'eau, la falaise et les autres objets doivent rester libres.");
    if (load.how === 'move') {
      const e = elements[load.index];
      if (e.x !== t.x || e.y !== t.y) edit(load.index, { x: t.x, y: t.y });
      return;
    }
    if (t.onto >= 0) return link(t.onto, load.evenement);
    const own = load.evenement ? holderOf(load.evenement) : -1;
    if (own >= 0) return edit(own, { x: t.x, y: t.y });
    commit([...elements, { type: t.a.type, x: t.x, y: t.y, v: t.v, ...(load.evenement ? { evenement: load.evenement } : {}) }], elements.length);
  };
  const arm = (load: Load | null) => { armed = load; paintArmed(); };

  /** Rend un bouton saisissable : glissé, il se pose là où on le lâche ; cliqué, il reste en main. */
  const carry = (b: HTMLElement, make: () => Load, onClick?: () => boolean) => {
    let dragged = false;
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
      let dragging = false;
      const move = (m: PointerEvent) => {
        if (m.pointerId !== id) return;
        if (!dragging && Math.hypot(m.clientX - x0, m.clientY - y0) > 5) { dragging = true; arm(null); carrying = make(); view.classList.add('dragging'); }
        if (dragging) pointer = toWorld(m.clientX, m.clientY);
      };
      const end = (m: PointerEvent) => {
        if (m.pointerId !== id) return;
        for (const [type, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]] as const) removeEventListener(type, f);
        view.classList.remove('dragging');
        const load = carrying;
        carrying = null;
        if (!dragging || !load) return;
        // Le clic qui suit un glissé ne doit pas prendre l'objet en main.
        dragged = true;
        setTimeout(() => { dragged = false; });
        pointer = toWorld(m.clientX, m.clientY);
        if (m.type === 'pointerup' && pointer.over) drop(load);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', end);
      addEventListener('pointercancel', end);
    });
    b.addEventListener('click', () => {
      if (dragged) return;
      if (onClick?.()) return arm(null);
      const load = make();
      arm(armed?.how === 'new' && load.how === 'new' && armed.type === load.type && armed.evenement === load.evenement ? null : load);
    });
  };

  let grip: { id: number; cx: number; cy: number; camX: number; camY: number; moved: boolean; load: Load | null } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 1 || grip) return;
    flush();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    pointer = toWorld(e.clientX, e.clientY);
    if (armed && e.button === 0) {
      drop(armed);
      // Un événement ne se pose qu'une fois ; un arbre, autant qu'on veut.
      if (armed.how === 'new' && armed.evenement) arm(null);
      else if (armed.how === 'new') armed = { ...armed, v: Math.floor(Math.random() * 12) };
      return;
    }
    const hit = e.button === 0 ? pick(pointer.x, pointer.y) : -1;
    if (hit !== selected) {
      selected = hit;
      // Le formulaire suit l'événement de l'objet touché ; le sol nu ne le ferme pas, on peut déplacer la vue.
      const id = elements[hit]?.evenement;
      if (editing && id) openForm(id, false); else if (editing && hit >= 0) closeForm(); else paintPanel();
    }
    grip = { id: e.pointerId, cx: e.clientX, cy: e.clientY, camX, camY, moved: false, load: hit >= 0 ? { how: 'move', index: hit, fromX: pointer.x, fromY: pointer.y } : null };
  });
  canvas.addEventListener('pointermove', (e) => {
    pointer = toWorld(e.clientX, e.clientY);
    if (!grip) { hover = armed ? -1 : pick(pointer.x, pointer.y); if (!armed) canvas.style.cursor = hover >= 0 ? 'grab' : ''; return; }
    if (grip.id !== e.pointerId) return;
    if (!grip.moved && Math.hypot(e.clientX - grip.cx, e.clientY - grip.cy) < 5) return;
    grip.moved = true;
    canvas.style.cursor = 'grabbing';
    if (grip.load) { carrying = grip.load; return; }
    const k = canvas.width / canvas.clientWidth / scale;
    camX = grip.camX - (e.clientX - grip.cx) * k;
    camY = grip.camY - (e.clientY - grip.cy) * k;
    clampCam();
  });
  const release = (e: PointerEvent) => {
    if (grip?.id !== e.pointerId) return;
    const { load, moved } = grip;
    grip = null;
    carrying = null;
    canvas.style.cursor = '';
    if (load && moved && e.type === 'pointerup') { pointer = toWorld(e.clientX, e.clientY); drop(load); }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { hover = -1; pointer.over = false; });
  let wheel = 0;
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = e.deltaY * (e.deltaMode === 1 ? 33 : 1) * (e.ctrlKey ? 8 : 1);
    wheel = Math.sign(d) === Math.sign(wheel) ? wheel + d : d;
    if (Math.abs(wheel) < 80) return;
    const before = toWorld(e.clientX, e.clientY), next = Math.max(1, Math.min(8, scale - Math.sign(wheel)));
    wheel = 0;
    scale = next;
    // Le point sous le curseur ne bouge pas.
    const after = toWorld(e.clientX, e.clientY);
    camX += before.x - after.x; camY += before.y - after.y;
    clampCam();
    pointer = toWorld(e.clientX, e.clientY);
  }, { passive: false });

  const onKey = (e: KeyboardEvent) => {
    // Une question est ouverte : le clavier est à elle.
    if (view.querySelector('dialog[open]')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 's') { e.preventDefault(); void save(); return; }
    const typing = e.target instanceof HTMLElement && e.target.matches('input, textarea, select');
    if (typing && e.key === 'Escape') { flush(); return; }
    // Dans un champ, Ctrl+Z et Suppr corrigent le texte.
    if (typing) return;
    if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (e.key === 'Escape') { arm(null); carrying = null; if (grip) grip.load = null; selected = -1; closeForm(); return; }
    if (mod) return;
    // La suite agit sur la carte.
    if (vue === 'keynote') return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(selected); return; }
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (!step || !(document.activeElement === canvas || document.activeElement === document.body)) return;
    e.preventDefault();
    const s = elements[selected];
    if (!s) { camX += step[0] * 48; camY += step[1] * 48; clampCam(); }
    else if (canPlace(ASSET.get(s.type)!, s.x + step[0], s.y + step[1], selected)) edit(selected, { x: s.x + step[0], y: s.y + step[1] });
  };
  const onLeave = (e: BeforeUnloadEvent) => { if (left) return; flush(); if (dirty() && !draftKept) e.preventDefault(); };
  addEventListener('keydown', onKey);
  addEventListener('beforeunload', onLeave);

  // ——— Dessin ———
  let raf = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (vue === 'keynote') return;
    const load = carrying ?? (armed && pointer.over ? armed : null), t = load && (pointer.over || load.how === 'move') ? aim(load) : null;
    const x0 = Math.round(camX * scale) / scale, y0 = Math.round(camY * scale) / scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1f2a44';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, Math.round(-x0 * scale), Math.round(-y0 * scale));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(ground.canvas, 0, 0);

    const onlyLook = (it: Item) => it.thing.element === undefined;
    for (const it of items) {
      if (it.x > x0 + vw() || it.x + it.w < x0 || it.y > y0 + vh() || it.y + it.h < y0) continue;
      const lifted = load?.how === 'move' && carrying && it.thing.element === load.index;
      ctx.globalAlpha = lifted ? 0.3 : 1;
      if (it.look) ctx.drawImage(it.look.down[0], it.x, it.y);
      else ctx.drawImage(it.sprite!.frames[it.sprite!.fps ? Math.floor((now / 1000) * it.sprite!.fps) % it.sprite!.frames.length : 0], it.x, it.y);
      const photo = it.photo && thumb(it.photo);
      if (photo) ctx.drawImage(photo, it.x + 5, it.y + 6);
      ctx.globalAlpha = 1;
    }
    for (const it of items) if (it.thing.role === 'event' && !onlyLook(it)) {
      // Repère des objets qui portent un événement, rouge s'il est inaccessible.
      const bad = world.unreachable.includes(it.thing.event!), mx = Math.round(it.x + it.w / 2) - 4, my = it.y - 9;
      ctx.fillStyle = '#27304a'; ctx.fillRect(mx - 1, my - 1, 10, 10);
      ctx.fillStyle = bad ? '#d9483b' : '#ffd24a'; ctx.fillRect(mx, my, 8, 8);
      ctx.fillStyle = bad ? '#ffffff' : '#27304a';
      if (bad) { ctx.fillRect(mx + 3, my + 1, 2, 3); ctx.fillRect(mx + 3, my + 5, 2, 2); }
      else { ctx.fillRect(mx + 3, my + 1, 2, 6); ctx.fillRect(mx + 1, my + 3, 6, 2); }
    }
    const bracket = (it: Item, c: string) => {
      const [a, b, w, h] = [it.x - 2, it.y - 2, it.w + 4, it.h + 4];
      ctx.fillStyle = c;
      for (const [dx, dy, ww, hh] of [[0, 0, 7, 2], [0, 0, 2, 7], [w - 7, 0, 7, 2], [w - 2, 0, 2, 7], [0, h - 2, 7, 2], [0, h - 7, 2, 7], [w - 7, h - 2, 7, 2], [w - 2, h - 7, 2, 7]]) ctx.fillRect(a + dx, b + dy, ww, hh);
    };
    const byElement = (i: number) => items.find((it) => it.thing.element === i);
    const chosen = selected >= 0 ? byElement(selected) : null, target = t && t.onto >= 0 ? byElement(t.onto) : null;
    if (chosen && !(carrying && load?.how === 'move')) bracket(chosen, '#ffffff');
    if (target) bracket(target, '#ffd24a');
    else if (t) {
      ctx.fillStyle = t.ok ? 'rgb(70 200 110 / .5)' : 'rgb(225 60 50 / .55)';
      for (const c of footprint(t.a, t.x, t.y)) ctx.fillRect(c.x * TILE, c.y * TILE, TILE, TILE);
      const zone = zoneAt(Math.max(0, t.x), Math.max(0, t.y)), s = spriteFor({ kind: t.a.type, x: t.x, y: t.y, w: t.a.w, h: t.a.h, zone, variant: t.v } as Thing).frames[0];
      ctx.globalAlpha = t.ok ? 0.85 : 0.5;
      ctx.drawImage(s, Math.round(t.x * TILE + (t.a.w * TILE - s.width) / 2), (t.y + t.a.h) * TILE - s.height + 1);
      ctx.globalAlpha = 1;
    }

    // Étiquette de l'objet survolé, ou de celui auquel on va relier l'événement.
    const named = target ?? (hover >= 0 && !carrying ? byElement(hover) : null);
    hint.classList.toggle('show', !!named);
    if (named) {
      const e = elements[named.thing.element!], ev = e.evenement ? eventById.get(e.evenement) : undefined;
      const text = target ? `Relier à : ${ASSET.get(e.type)!.nom}` : ev?.titre ?? (e.mois ? `Panneau de ${retro.mois[e.mois - 1].nom.toLowerCase()}` : ASSET.get(e.type)!.nom);
      if (hint.textContent !== text) hint.textContent = text;
      const k = (scale * canvas.clientWidth) / canvas.width, half = hint.offsetWidth / 2 + 6;
      hint.style.transform = `translate(-50%, -100%) translate(${Math.max(half, Math.min(stage.clientWidth - half, (named.x + named.w / 2 - x0) * k))}px, ${Math.max(44, (named.y - y0) * k - (ev ? 30 : 8))}px)`;
    }
  };

  // Raccourcis vers chaque mois.
  const jump = el('nav', { class: 'ed-jump', 'aria-label': 'Aller à un mois' }, ...retro.mois.map((m) => el('button', {
    type: 'button', text: m.nom,
    onclick: () => { const o = zoneOrigin(m.index); centre(o.x + 14, o.y + 10); },
  })));
  stage.append(jump);

  showGroup('Souvenirs');
  const found = restoreDraft();
  rebuild();
  showVue(vue);
  resize();
  if (found) say("Ton travail non enregistré a été repris. « Annuler » revient à la version enregistrée.");
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    apercu?.fermer();
    watcher.disconnect();
    removeEventListener('keydown', onKey);
    removeEventListener('beforeunload', onLeave);
    clearTimeout(messageTimer);
    root.replaceChildren();
  };
};
