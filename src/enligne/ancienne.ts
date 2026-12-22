import { DEFAULT_RETRO } from '../config';
import { innerCarte, isObj, localPhotos, PERSO, type Obj } from '../retro/load';

/**
 * Avant, l'éditeur pouvait garder une rétrospective dans le navigateur seulement. Il ne travaille plus qu'en ligne :
 * ce fichier sert à y envoyer celle qui serait restée là, puis à l'effacer.
 */
const KEY = 'retrospective:importee', BROUILLON = `brouillon:${PERSO}`;

/** `base` : la rétrospective du site dont elle est partie, pour retrouver les photos qui y sont restées. */
export interface Ancienne { raw: Obj; base: string }

const lire = (key: string): Obj | null => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return isObj(v) ? v : null;
  } catch {
    return null;
  }
};

/** La rétrospective restée dans ce navigateur, avec le travail qui n'y était pas encore enregistré. */
export function lireAncienne(): Ancienne | null {
  const p = lire(KEY);
  if (typeof p?.source !== 'string') return null;
  let raw: Obj;
  try { raw = JSON.parse(p.source) as Obj; } catch { return null; }
  const b = lire(BROUILLON);
  if (b && Array.isArray(b.events) && Array.isArray(b.elements)) {
    // Un texte vidé manque dans le brouillon : on ne le reprend pas de la version enregistrée.
    // Un brouillon plus ancien n'a pas tous les textes : là, on complète.
    const textes = isObj(b.textes) ? b.textes : {};
    raw = { ...('annee' in textes ? {} : raw), ...textes, evenements: b.events, carte: b.elements };
  }
  if (!innerCarte(raw)) delete raw.carte;
  return { raw, base: typeof p.base === 'string' ? p.base : DEFAULT_RETRO };
}

/** Exécute une opération sur les photos du navigateur et attend qu'elle soit terminée. */
async function photos<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => T): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('retrospective', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction('photos', mode), r = run(t.objectStore('photos'));
      t.oncomplete = () => ok(r);
      t.onabort = t.onerror = () => no(t.error);
    });
  } finally {
    db.close();
  }
}

/** Rend ses photos utilisables. À appeler avant de l'envoyer. */
export async function ouvrirSesPhotos() {
  const [noms, blobs] = await photos('readonly', (s) => [s.getAllKeys(), s.getAll()] as const).catch(() => { throw new Error('ce navigateur ne donne pas accès aux photos'); });
  noms.result.forEach((n, i) => localPhotos.set(String(n), URL.createObjectURL(blobs.result[i] as Blob)));
}

export async function effacerAncienne() {
  for (const k of [KEY, BROUILLON, `retro:${PERSO}`]) localStorage.removeItem(k);
  await photos('readwrite', (s) => s.clear()).catch((e: unknown) => console.warn('Photos du navigateur pas effacées', e));
}
