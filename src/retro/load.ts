import {
  COIFFURES, DECORS, NOMS_MOIS,
  type Chiffre, type Coiffure, type Decor, type ElementCarte, type Evenement, type Mois, type Personnage, type Photo, type Retro,
} from './types';

/** Le fichier retro.json est absent ou mal rempli. `details` liste chaque point à corriger. */
export class RetroError extends Error {
  constructor(message: string, readonly details: string[] = []) {
    super(message);
  }
}

/** Nom réservé : celui de l'ancienne rétrospective gardée dans le navigateur (voir enligne/ancienne.ts). */
export const PERSO = 'importee';
/** L'adresse des photos d'un projet en ligne, par chemin : elles passent avant celles du site. */
export const localPhotos = new Map<string, string>();
export const retroFolder = (id: string) => `${import.meta.env.BASE_URL}retros/${id}/`;

export async function loadRetro(id: string): Promise<Retro> {
  if (!/^[\w-]+$/.test(id)) throw new RetroError(`Nom de rétrospective invalide : « ${id} ».`);
  const base = retroFolder(id);
  const missing = new RetroError(`Rétrospective « ${id} » introuvable.`, [`Fichier attendu : public/retros/${id}/retro.json`]);
  const [res, carte] = await Promise.all([fetch(`${base}retro.json`, { cache: 'no-cache' }), loadCarte(`${base}carte.json`)]);
  if (!res.ok) throw missing;
  const body = await res.text();
  // Beaucoup d'hébergeurs renvoient la page d'accueil au lieu d'une erreur 404.
  if (body.trimStart().startsWith('<')) throw missing;
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch (e) {
    throw new RetroError(`Le fichier retro.json de « ${id} » n'est pas du JSON valide.`, [(e as Error).message]);
  }
  // La carte peut aussi être dans retro.json : c'est le cas des fichiers enregistrés depuis le site.
  return { ...parseRetro(id, raw, base), carte: innerCarte(raw) ?? carte, source: body };
}

/** La carte écrite dans une rétrospective complète, sous la clé « carte ». */
export const innerCarte = (raw: unknown) => (isObj(raw) ? parseCarte({ elements: raw.carte }) : null);

/** La carte est facultative : absente ou illisible, le jeu place tout lui-même. */
async function loadCarte(url: string): Promise<ElementCarte[] | null> {
  const res = await fetch(url, { cache: 'no-cache' });
  const body = res.ok ? await res.text() : '';
  if (!body || body.trimStart().startsWith('<')) return null;
  try {
    return parseCarte(JSON.parse(body));
  } catch (e) {
    console.warn('carte.json est illisible, la carte automatique est utilisée.', e);
    return null;
  }
}

export function parseCarte(raw: unknown): ElementCarte[] | null {
  if (!isObj(raw) || !Array.isArray(raw.elements)) return null;
  return raw.elements.flatMap((e: unknown): ElementCarte[] => {
    if (!isObj(e) || typeof e.type !== 'string' || !Number.isInteger(e.x) || !Number.isInteger(e.y)) {
      console.warn('carte.json : objet ignoré', e);
      return [];
    }
    const mois = Number(e.mois);
    return [{
      type: e.type, x: e.x as number, y: e.y as number, v: Number.isInteger(e.v) ? Math.abs(e.v as number) : 0,
      ...(mois >= 1 && mois <= 12 ? { mois } : {}),
      ...(typeof e.evenement === 'string' ? { evenement: e.evenement } : {}),
    }];
  });
}

/** Un objet par ligne : le fichier reste lisible et ses changements se suivent bien dans git. */
export function writeCarte(elements: ElementCarte[]): string {
  return `{\n  "version": 1,\n  "elements": [\n${elements.map((e) => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]\n}\n`;
}

/** Réécrit retro.json avec une ligne par événement, personnage, mois… comme dans le modèle. */
export function writeRetro(raw: Obj): string {
  const inline = (v: unknown): string => {
    if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
    if (!isObj(v)) return JSON.stringify(v);
    const parts = Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`);
    return parts.length ? `{ ${parts.join(', ')} }` : '{}';
  };
  const block = (v: unknown): string => {
    const lines = Array.isArray(v) ? v.map(inline) : isObj(v) ? Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`) : [];
    if (!lines.length) return inline(v);
    const [open, close] = Array.isArray(v) ? '[]' : '{}';
    return `${open}\n    ${lines.join(',\n    ')}\n  ${close}`;
  };
  return `{\n${Object.entries(raw).map(([k, v]) => `  ${JSON.stringify(k)}: ${block(v)}`).join(',\n')}\n}\n`;
}

/** Repère de chaque événement : son id, sinon sa date et son titre, qui survivent à l'ajout d'autres événements. */
export function eventIds(events: unknown[]): string[] {
  const ids = new Set<string>(), str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
  return events.map((e, i) => {
    const o = isObj(e) ? e : {};
    let id = str(o.id) || `${str(o.date)}-${slug(str(o.titre))}`;
    if (ids.has(id)) id = `${id}-${i}`;
    ids.add(id);
    return id;
  });
}

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Vérifie et complète les données brutes. Rassemble toutes les erreurs avant d'échouer. */
export function parseRetro(id: string, raw: unknown, base = ''): Retro {
  const errors: string[] = [];
  if (!isObj(raw)) throw new RetroError('retro.json doit contenir un objet.');

  const text = (o: Obj, key: string, where: string, required = false): string => {
    const v = o[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
    if (required || (v !== undefined && typeof v !== 'string')) errors.push(`${where}${key} : texte attendu`);
    return '';
  };
  const list = (o: Obj, key: string, where: string): unknown[] => {
    const v = o[key];
    if (v === undefined) return [];
    if (Array.isArray(v)) return v;
    errors.push(`${where}${key} : liste attendue`);
    return [];
  };
  const url = (src: string) => localPhotos.get(src) ?? (/^(https?:|data:|\/)/.test(src) ? src : base + src);

  const annee = Number(raw.annee);
  if (!Number.isInteger(annee)) errors.push('annee : nombre attendu, par exemple 2026');

  const personnages = list(raw, 'personnages', '').flatMap((p, i): Personnage[] => {
    const at = `personnages[${i}].`;
    if (!isObj(p)) return errors.push(`personnages[${i}] : objet attendu`), [];
    const coiffure = (text(p, 'coiffure', at) || 'court') as Coiffure;
    if (!COIFFURES.includes(coiffure)) errors.push(`${at}coiffure : au choix ${COIFFURES.join(', ')}`);
    const color = (key: string, fallback: string) => {
      const c = text(p, key, at) || fallback;
      if (!/^#[0-9a-f]{6}$/i.test(c)) errors.push(`${at}${key} : couleur attendue au format #a1b2c3`);
      return c;
    };
    return [{
      id: text(p, 'id', at, true),
      nom: text(p, 'nom', at, true),
      cheveux: color('cheveux', '#5a3a2a'),
      peau: color('peau', '#f2c49b'),
      haut: color('haut', '#d9483b'),
      bas: color('bas', '#34507e'),
      coiffure,
    }];
  });
  const known = new Set(personnages.map((p) => p.id));

  const rawEvents = list(raw, 'evenements', ''), ids = eventIds(rawEvents);
  const evenements = rawEvents.flatMap((e, i): Evenement[] => {
    const at = `evenements[${i}].`;
    if (!isObj(e)) return errors.push(`evenements[${i}] : objet attendu`), [];
    const date = text(e, 'date', at, true);
    const dateFin = text(e, 'dateFin', at) || undefined;
    for (const [key, d] of [['date', date], ['dateFin', dateFin]] as const) {
      if (d && !isDate(d)) errors.push(`${at}${key} : « ${d} » n'est pas une date AAAA-MM-JJ`);
    }
    text(e, 'id', at);
    let decor = (text(e, 'decor', at) || 'tableau') as Decor;
    if (!DECORS.includes(decor)) {
      console.warn(`${at}decor : « ${decor} » inconnu, remplacé par un tableau. Au choix : ${DECORS.join(', ')}`);
      decor = 'tableau';
    }
    const { tempsFort } = e;
    if (tempsFort !== undefined && typeof tempsFort !== 'boolean') errors.push(`${at}tempsFort : true ou false attendu`);
    const photos = list(e, 'photos', at).flatMap((p, j): Photo[] => {
      if (typeof p === 'string') return [{ src: url(p), legende: '' }];
      if (isObj(p)) return [{ src: url(text(p, 'src', `${at}photos[${j}].`, true)), legende: text(p, 'legende', `${at}photos[${j}].`) }];
      return errors.push(`${at}photos[${j}] : chemin de fichier attendu`), [];
    });
    const paroles = list(e, 'paroles', at).flatMap((p, j) => {
      if (!isObj(p)) return errors.push(`${at}paroles[${j}] : objet attendu`), [];
      const qui = text(p, 'qui', `${at}paroles[${j}].`, true);
      if (qui && !known.has(qui)) errors.push(`${at}paroles[${j}].qui : personnage « ${qui} » inconnu`);
      return [{ qui, dit: text(p, 'dit', `${at}paroles[${j}].`, true) }];
    });
    return [{
      id: ids[i], date, dateFin, mois: Number(date.slice(5, 7)) - 1,
      titre: text(e, 'titre', at, true), texte: text(e, 'texte', at), lieu: text(e, 'lieu', at),
      decor, photos, paroles, ...(typeof tempsFort === 'boolean' ? { tempsFort } : {}),
    }];
  });
  evenements.sort((a, b) => a.date.localeCompare(b.date));

  const rawMois = raw.mois ?? {};
  if (!isObj(rawMois)) errors.push('mois : objet attendu, avec les numéros de 1 à 12 pour clés');
  const mois = NOMS_MOIS.map((nom, index): Mois => {
    const m = isObj(rawMois) ? rawMois[String(index + 1)] : undefined;
    const at = `mois.${index + 1}.`;
    if (m !== undefined && !isObj(m)) errors.push(`mois.${index + 1} : objet attendu`);
    const o = isObj(m) ? m : {};
    return {
      index, nom, titre: text(o, 'titre', at), resume: text(o, 'resume', at),
      evenements: evenements.filter((e) => e.mois === index),
    };
  });

  const chiffres = list(raw, 'chiffres', '').flatMap((c, i): Chiffre[] => {
    const at = `chiffres[${i}].`;
    if (!isObj(c)) return errors.push(`chiffres[${i}] : objet attendu`), [];
    return [{ valeur: text(c, 'valeur', at, true), legende: text(c, 'legende', at, true) }];
  });

  const titre = text(raw, 'titre', '', true);
  const sousTitre = text(raw, 'sousTitre', '');
  if (errors.length) throw new RetroError('Le fichier retro.json contient des erreurs.', errors);
  return { id, titre, sousTitre, annee, personnages, mois, evenements, chiffres, carte: null, source: '' };
}

export const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function isDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

/** « 14 juillet » ou « du 14 au 21 juillet ». */
export function formatDate(e: Pick<Evenement, 'date' | 'dateFin'>): string {
  const part = (s: string) => {
    const d = Number(s.slice(8, 10));
    return { jour: d === 1 ? '1er' : String(d), mois: NOMS_MOIS[Number(s.slice(5, 7)) - 1].toLowerCase() };
  };
  const a = part(e.date);
  if (!e.dateFin || e.dateFin === e.date) return `${a.jour} ${a.mois}`;
  const b = part(e.dateFin);
  return a.mois === b.mois ? `du ${a.jour} au ${b.jour} ${b.mois}` : `du ${a.jour} ${a.mois} au ${b.jour} ${b.mois}`;
}
