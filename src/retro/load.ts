import {
  COIFFURES, DECORS, NOMS_MOIS,
  type Chiffre, type Coiffure, type Decor, type Evenement, type Mois, type Personnage, type Photo, type Retro,
} from './types';

/** Le fichier retro.json est absent ou mal rempli. `details` liste chaque point à corriger. */
export class RetroError extends Error {
  constructor(message: string, readonly details: string[] = []) {
    super(message);
  }
}

export async function loadRetro(id: string): Promise<Retro> {
  if (!/^[\w-]+$/.test(id)) throw new RetroError(`Nom de rétrospective invalide : « ${id} ».`);
  const base = `${import.meta.env.BASE_URL}retros/${id}/`;
  const missing = new RetroError(`Rétrospective « ${id} » introuvable.`, [`Fichier attendu : public/retros/${id}/retro.json`]);
  const res = await fetch(`${base}retro.json`);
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
  return parseRetro(id, raw, base);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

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
  const url = (src: string) => (/^(https?:|data:|\/)/.test(src) ? src : base + src);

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

  const ids = new Set<string>();
  const evenements = list(raw, 'evenements', '').flatMap((e, i): Evenement[] => {
    const at = `evenements[${i}].`;
    if (!isObj(e)) return errors.push(`evenements[${i}] : objet attendu`), [];
    const date = text(e, 'date', at, true);
    const dateFin = text(e, 'dateFin', at) || undefined;
    for (const [key, d] of [['date', date], ['dateFin', dateFin]] as const) {
      if (d && !isDate(d)) errors.push(`${at}${key} : « ${d} » n'est pas une date AAAA-MM-JJ`);
    }
    let eid = text(e, 'id', at) || `${date}-${i}`;
    if (ids.has(eid)) eid = `${eid}-${i}`;
    ids.add(eid);

    let decor = (text(e, 'decor', at) || 'tableau') as Decor;
    if (!DECORS.includes(decor)) {
      console.warn(`${at}decor : « ${decor} » inconnu, remplacé par un tableau. Au choix : ${DECORS.join(', ')}`);
      decor = 'tableau';
    }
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
      id: eid, date, dateFin, mois: Number(date.slice(5, 7)) - 1,
      titre: text(e, 'titre', at, true), texte: text(e, 'texte', at), lieu: text(e, 'lieu', at),
      decor, photos, paroles,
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
  return { id, titre, sousTitre, annee, personnages, mois, evenements, chiffres };
}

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
