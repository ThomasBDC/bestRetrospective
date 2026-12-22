import { DEFAULT_RETRO } from '../config';
import { innerCarte, isObj, localPhotos, parseCarte, parseRetro, PERSO, RetroError, retroFolder, writeRetro, type Obj } from './load';
import type { ElementCarte, Retro } from './types';

/**
 * La rétrospective que quelqu'un importe et modifie sur le site. Elle reste dans son navigateur : rien n'est envoyé.
 * Le texte va dans localStorage ; les photos, trop lourdes, dans IndexedDB sous leur chemin (« photos/… »).
 * Le fichier échangé est un retro.json complet : la carte sous la clé « carte », les photos écrites dedans.
 */
const KEY = 'retrospective:importee';

/** `base` : la rétrospective du site dont elle est partie, pour retrouver les photos qui y sont restées. */
interface Perso { source: string; base: string }

export function readPerso(): Perso | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Perso | null;
  } catch {
    return null;
  }
}
export function writePerso(source: string, base: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ source, base }));
  } catch {
    throw new Error("ce navigateur n'a plus de place ou refuse de garder des données");
  }
}

/** La rétrospective du navigateur, prête à afficher. */
export function loadPerso(): Retro {
  const p = readPerso();
  if (!p) throw new RetroError("Aucune rétrospective n'est ouverte dans ce navigateur.", ["Elle a été effacée, ou importée sur un autre appareil. Importe de nouveau ton fichier depuis la page d'accueil."]);
  const raw = JSON.parse(p.source) as Obj;
  return { ...parseRetro(PERSO, raw, retroFolder(p.base)), carte: innerCarte(raw), source: p.source };
}

// ——— Photos ———
let db: Promise<IDBDatabase> | null = null;
const open = () => (db ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('retrospective', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
/** Exécute une opération et attend qu'elle soit vraiment écrite. */
async function photos<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const t = (await open()).transaction('photos', mode), r = run(t.objectStore('photos'));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(r?.result);
    t.onabort = t.onerror = () => no(t.error);
  });
}

/** Rend les photos gardées dans le navigateur utilisables par le jeu. À appeler avant de lire une rétrospective. */
export async function openPhotos() {
  try {
    const paths = (await photos('readonly', (s) => s.getAllKeys())) as string[], blobs = (await photos('readonly', (s) => s.getAll())) as Blob[];
    paths.forEach((p, i) => { if (!localPhotos.has(p)) localPhotos.set(p, URL.createObjectURL(blobs[i])); });
  } catch (e) {
    console.warn('Photos du navigateur illisibles', e);
  }
}

/** Un chemin de photo jamais utilisé, avec l'extension qui convient. */
export function nomPhoto(name: string, blob: Blob): string {
  const ext = blob.type === 'image/svg+xml' ? 'svg' : (/^image\/(png|webp|gif)$/.exec(blob.type)?.[1] ?? 'jpg');
  return `photos/${name}-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')}.${ext}`;
}

/** Garde une photo et rend son chemin, toujours nouveau. */
export async function keepPhoto(name: string, blob: Blob): Promise<string> {
  const path = nomPhoto(name, blob);
  await photos('readwrite', (s) => s.put(blob, path)).catch(() => { throw new Error('ce navigateur refuse de garder la photo'); });
  localPhotos.set(path, URL.createObjectURL(blob));
  return path;
}

/** Applique `change` à l'adresse de chaque photo. */
export async function mapPhotos(raw: Obj, change: (src: string) => Promise<string>): Promise<Obj> {
  const events = [];
  for (const e of Array.isArray(raw.evenements) ? (raw.evenements as unknown[]) : []) {
    if (!isObj(e) || !Array.isArray(e.photos)) { events.push(e); continue; }
    const list = [];
    for (const p of e.photos as unknown[]) list.push(typeof p === 'string' ? await change(p) : isObj(p) && typeof p.src === 'string' ? { ...p, src: await change(p.src) } : p);
    events.push({ ...e, photos: list });
  }
  return { ...raw, evenements: events };
}

/**
 * Lit un fichier choisi par la personne. Une rétrospective complète remplace celle du navigateur ; une carte seule
 * (carte.json) est rendue à l'éditeur, qui l'applique.
 */
export async function importFile(file: File): Promise<{ carte: ElementCarte[] } | 'importee' | 'annule'> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new RetroError(`« ${file.name} » n'est pas un fichier de rétrospective.`, ['Il faut un fichier .json, comme celui que donne le bouton « Enregistrer » de l\'éditeur.']);
  }
  if (!isObj(raw)) throw new RetroError(`« ${file.name} » n'est pas un fichier de rétrospective.`);
  const carte = parseCarte(raw);
  if (carte) return { carte };
  parseRetro(PERSO, raw);
  const old = readPerso();
  if (old && !confirm("Ce fichier va remplacer la rétrospective déjà ouverte dans ce navigateur. Continuer ?")) return 'annule';
  const added: string[] = [];
  const light = await mapPhotos(raw, async (src) => {
    if (!src.startsWith('data:image/')) return src;
    const path = await keepPhoto('importee', await (await fetch(src)).blob());
    added.push(path);
    return path;
  });
  writePerso(writeRetro(light), DEFAULT_RETRO);
  // L'ancienne est remplacée pour de bon : son brouillon, la partie en cours et ses photos.
  localStorage.removeItem(`brouillon:${PERSO}`);
  localStorage.removeItem(`retro:${PERSO}`);
  if (old) await mapPhotos(JSON.parse(old.source) as Obj, async (src) => { if (localPhotos.has(src) && !added.includes(src)) await photos('readwrite', (s) => s.delete(src)); return src; });
  return 'importee';
}

/** Le fichier complet à garder ou à partager. `absentes` : les photos qu'on n'a pas pu y mettre. */
export async function exportFile(raw: Obj, base: string): Promise<{ text: string; absentes: string[] }> {
  const done = new Map<string, string>(), absentes: string[] = [];
  const full = await mapPhotos(raw, async (src) => {
    if (/^(https?:|data:)/.test(src)) return src;
    if (done.has(src)) return done.get(src)!;
    let out = src;
    try {
      const res = await fetch(localPhotos.get(src) ?? (src.startsWith('/') ? src : retroFolder(base) + src)), blob = await res.blob();
      if (!res.ok || !blob.type.startsWith('image/')) throw new Error();
      out = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(blob); });
    } catch {
      absentes.push(src);
    }
    done.set(src, out);
    return out;
  });
  return { text: writeRetro(full), absentes };
}

/** Ouvre le choix de fichier du système. Ne rend rien si la personne annule. */
export function pickFile(): Promise<File | null> {
  return new Promise((ok) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => ok(input.files?.[0] ?? null);
    input.oncancel = () => ok(null);
    input.click();
  });
}
