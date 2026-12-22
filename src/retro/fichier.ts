import { isObj, localPhotos, RetroError, retroFolder, writeRetro, type Obj } from './load';

/**
 * Le fichier qu'on échange : un retro.json complet, la carte sous la clé « carte » et les photos écrites dedans.
 */

/** Un chemin de photo jamais utilisé, avec l'extension qui convient. */
export function nomPhoto(name: string, blob: Blob): string {
  const ext = blob.type === 'image/svg+xml' ? 'svg' : (/^image\/(png|webp|gif)$/.exec(blob.type)?.[1] ?? 'jpg');
  return `photos/${name}-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')}.${ext}`;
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

/** Lit un fichier choisi par la personne : une rétrospective complète, ou une carte seule (carte.json). */
export async function lireFichier(file: File): Promise<Obj> {
  let raw: unknown;
  try { raw = JSON.parse(await file.text()); } catch { raw = null; }
  if (!isObj(raw)) throw new RetroError(`« ${file.name} » n'est pas un fichier de rétrospective.`, ["Il faut un fichier .json, comme celui que donne « Télécharger » dans l'éditeur."]);
  return raw;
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
