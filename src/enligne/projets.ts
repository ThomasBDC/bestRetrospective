import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_RETRO, SUPABASE } from '../config';
import { innerCarte, isObj, localPhotos, parseRetro, RetroError, retroFolder, writeRetro, type Obj } from '../retro/load';
import { mapPhotos, nomPhoto } from '../retro/fichier';
import type { Retro } from '../retro/types';

/**
 * Les projets enregistrés en ligne. Un projet est un retro.json complet (carte comprise) dans la table `projets`,
 * et ses photos dans le stockage, sous <id du projet>/photos/…
 * Qui a le droit de quoi : supabase/migrations.
 */
let client: SupabaseClient | null = null;
const supabase = () => (client ??= createClient(SUPABASE.url, SUPABASE.cle, { auth: { detectSessionInUrl: false } }));
const seau = () => supabase().storage.from('photos');

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'adresse ou mot de passe incorrect',
  user_already_exists: 'un compte existe déjà avec cette adresse',
  email_exists: 'un compte existe déjà avec cette adresse',
  weak_password: 'mot de passe trop simple : il faut au moins 8 caractères',
  email_address_invalid: "cette adresse e-mail n'est pas valide",
  validation_failed: "cette adresse e-mail n'est pas valide",
  signup_disabled: 'les inscriptions sont fermées',
  email_not_confirmed: "cette adresse n'a pas encore été confirmée",
  over_request_rate_limit: "trop d'essais, attends quelques minutes",
  invitation: "cette invitation n'est pas pour ce compte, ou elle a été annulée",
  limite: 'tu as atteint la limite de 30 projets',
  '23505': 'cette adresse est déjà invitée',
  '23514': "cette adresse e-mail n'est pas valide",
  '42501': "tu n'as pas le droit de faire ça",
  PGRST301: 'ta session a expiré, reconnecte-toi',
};
interface Souci { message: string; code?: string; hint?: string | null; name?: string }
function verifier(e: Souci | null): void {
  if (!e) return;
  console.warn(e);
  const connu = MESSAGES[e.hint ?? ''] ?? MESSAGES[e.code ?? ''];
  throw new Error(connu ?? (/fetch|network/i.test(`${e.name} ${e.message}`) ? 'le serveur ne répond pas, vérifie ta connexion' : e.message));
}

// ——— Compte ———
export interface Compte { id: string; email: string }

export async function compte(): Promise<Compte | null> {
  const { data } = await supabase().auth.getSession(), u = data.session?.user;
  return u ? { id: u.id, email: u.email ?? '' } : null;
}
export async function connexion(email: string, password: string) {
  verifier((await supabase().auth.signInWithPassword({ email, password })).error);
}
export async function inscription(email: string, password: string) {
  const { data, error } = await supabase().auth.signUp({ email, password });
  verifier(error);
  // Seulement si la confirmation des adresses est activée dans Supabase.
  if (!data.session) throw new Error('le compte est créé, mais son adresse doit être confirmée avant de se connecter');
}
export async function deconnexion() {
  // « local » : les autres appareils restent connectés.
  verifier((await supabase().auth.signOut({ scope: 'local' })).error);
}

// ——— Photos ———
const chemins = (raw: Obj): string[] => {
  const tous = (Array.isArray(raw.evenements) ? raw.evenements : []).flatMap((e: unknown) => (isObj(e) && Array.isArray(e.photos) ? e.photos : []))
    .map((p: unknown) => (typeof p === 'string' ? p : isObj(p) ? p.src : null));
  return [...new Set(tous.filter((s): s is string => typeof s === 'string' && s.startsWith('photos/')))];
};
/** Le temps qu'une page ouverte garde ses photos, même si le lien de lecture est coupé entre-temps. */
const DUREE = 6 * 3600;

/** Les photos déjà rangées dans le projet ouvert. */
const rangees = new Set<string>();

/** Demande l'adresse temporaire des photos. À appeler avant de lire la rétrospective. */
export async function ouvrirPhotos(projet: string, raw: Obj) {
  const liste = chemins(raw).map((p) => `${projet}/${p}`);
  for (let i = 0; i < liste.length; i += 200) {
    const { data, error } = await seau().createSignedUrls(liste.slice(i, i + 200), DUREE);
    // Une photo qui manque n'empêche pas d'ouvrir le reste.
    if (error) { console.warn('Photos en ligne indisponibles', error); return; }
    for (const d of data) if (d.path && d.signedUrl) {
      const path = d.path.slice(projet.length + 1);
      localPhotos.set(path, d.signedUrl);
      rangees.add(path);
    }
  }
}
async function envoyer(projet: string, path: string, blob: Blob) {
  // Une coupure passagère ne doit pas faire échouer tout un envoi : on réessaie deux fois.
  for (let essai = 0; ; essai++) {
    const { error } = await seau().upload(`${projet}/${path}`, blob, { contentType: blob.type, cacheControl: '31536000' });
    const { status, statusCode } = (error ?? {}) as { status?: number; statusCode?: string };
    // Le nom est unique : s'il est déjà pris, c'est que l'essai précédent était arrivé et que sa réponse s'est perdue.
    if (essai && (status === 409 || statusCode === '409')) return;
    const passager = error && (!status || status === 429 || status >= 500);
    if (!passager || essai === 2) return verifier(error);
    await new Promise((ok) => setTimeout(ok, 600 * (essai + 1) ** 2));
  }
}
/** Range une photo dans un projet et rend son chemin, toujours nouveau. */
export async function ajouterPhoto(projet: string, nom: string, blob: Blob): Promise<string> {
  const path = nomPhoto(nom, blob);
  await envoyer(projet, path, blob);
  localPhotos.set(path, URL.createObjectURL(blob));
  rangees.add(path);
  return path;
}

/** Va chercher une photo citée par un fichier : écrite dedans, gardée dans ce navigateur ou présente sur le site. */
async function retrouver(src: string, base: string): Promise<Blob | null> {
  try {
    const res = await fetch(localPhotos.get(src) ?? (/^(data:|\/)/.test(src) ? src : retroFolder(base) + src)), blob = await res.blob();
    if (res.ok && blob.type.startsWith('image/')) return blob;
  } catch (e) {
    console.warn(e);
  }
  if (src.startsWith('data:')) throw new Error("une photo du fichier n'est pas une image lisible");
  return null;
}
/** Range dans un projet les photos d'un fichier importé. `absentes` : celles qu'on n'a pas retrouvées. */
export async function importerPhotos(projet: string, raw: Obj, progres: (n: number) => void): Promise<{ raw: Obj; absentes: string[] }> {
  const faites = new Map<string, string>(), absentes: string[] = [];
  const pret = await mapPhotos(raw, async (src) => {
    if (/^https?:/.test(src) || rangees.has(src) || absentes.includes(src)) return src;
    if (faites.has(src)) return faites.get(src)!;
    const blob = await retrouver(src, DEFAULT_RETRO);
    if (!blob) { absentes.push(src); return src; }
    progres(faites.size + 1);
    const path = await ajouterPhoto(projet, 'importee', blob);
    faites.set(src, path);
    return path;
  });
  return { raw: pret, absentes };
}

// ——— Projets ———
export interface Projet { id: string; titre: string; annee: number; modifie_le: string; partage: string | null; role: 'proprietaire' | 'editeur' }

export async function lister(): Promise<Projet[]> {
  const moi = await compte();
  if (!moi) return [];
  const { data, error } = await supabase().from('membres').select('role, projets(id, titre, annee, modifie_le, partage)').eq('personne', moi.id);
  verifier(error);
  return ((data ?? []) as unknown as { role: Projet['role']; projets: Omit<Projet, 'role'> }[])
    .map((m) => ({ ...m.projets, role: m.role })).sort((a, b) => b.modifie_le.localeCompare(a.modifie_le));
}

export interface Version { source: string; version: number }
/** Rien si le projet n'existe pas ou si on n'en est pas membre. */
export async function lire(id: string): Promise<Version | null> {
  const { data, error } = await supabase().from('projets').select('source, version').eq('id', id).maybeSingle();
  verifier(error);
  return data as Version | null;
}

/** Enregistre par-dessus la version connue et rend la nouvelle. Rien si quelqu'un a enregistré entre-temps. */
export async function enregistrer(id: string, source: string, version: number): Promise<number | null> {
  const { data, error } = await supabase().from('projets').update({ source }).eq('id', id).eq('version', version).select('version').maybeSingle();
  verifier(error);
  return (data as { version: number } | null)?.version ?? null;
}

/** Change le titre, le même que dans l'éditeur, sans toucher au reste. */
export async function renommer(id: string, titre: string) {
  // Quelqu'un peut enregistrer au même moment : on repart alors de sa version.
  for (let essai = 0; essai < 4; essai++) {
    const p = await lire(id);
    if (!p) throw new Error("ce projet n'existe plus, ou ton compte n'y a plus accès");
    if (await enregistrer(id, writeRetro({ ...(JSON.parse(p.source) as Obj), titre }), p.version)) return;
  }
  throw new Error("quelqu'un d'autre enregistre ce projet en ce moment, réessaie");
}

/** Crée un projet avec ses photos. `absentes` : celles qu'on n'a pas retrouvées. */
export async function creer(raw: Obj, base: string): Promise<{ id: string; absentes: string[] }> {
  parseRetro('nouveau', raw);
  const photos = new Map<string, { path: string; blob: Blob }>(), absentes: string[] = [];
  const leger = await mapPhotos(raw, async (src) => {
    if (/^https?:/.test(src)) return src;
    let p = photos.get(src);
    if (!p) {
      const blob = absentes.includes(src) ? null : await retrouver(src, base);
      if (!blob) {
        if (!absentes.includes(src)) absentes.push(src);
        return src;
      }
      p = { path: nomPhoto('photo', blob), blob };
      photos.set(src, p);
    }
    return p.path;
  });
  const { data, error } = await supabase().rpc('creer_projet', { source: writeRetro(leger) });
  verifier(error);
  const id = data as string;
  try {
    // Quelques-unes à la fois : une par une serait long, toutes ensemble bloqueraient une petite connexion.
    const reste = [...photos.values()];
    await Promise.all(Array.from({ length: 4 }, async () => { for (let p = reste.pop(); p; p = reste.pop()) await envoyer(id, p.path, p.blob); }));
  } catch (e) {
    await supprimer(id).catch((x: unknown) => console.warn(x));
    throw e;
  }
  return { id, absentes };
}

export async function supprimer(id: string) {
  // Les photos d'abord : une fois le projet supprimé, plus personne n'y a droit.
  for (;;) {
    const { data, error } = await seau().list(`${id}/photos`, { limit: 100 });
    verifier(error);
    if (!data?.length) break;
    const retrait = await seau().remove(data.map((f) => `${id}/photos/${f.name}`));
    verifier(retrait.error);
    if (!retrait.data?.length) throw new Error("les photos n'ont pas pu être supprimées");
  }
  verifier((await supabase().from('projets').delete().eq('id', id)).error);
}

/** Active (nouveau lien) ou coupe le lien de lecture. */
export async function partager(id: string, actif: boolean): Promise<string | null> {
  const { data, error } = await supabase().rpc('partager_projet', { p: id, actif });
  verifier(error);
  return data as string | null;
}

// ——— Membres et invitations ———
export interface Membre { personne: string; email: string; role: Projet['role'] }
export interface Invitation { jeton: string; email: string }

export async function membres(projet: string): Promise<Membre[]> {
  const { data, error } = await supabase().rpc('membres_du_projet', { p: projet });
  verifier(error);
  return data as Membre[];
}
export async function retirer(projet: string, personne: string) {
  verifier((await supabase().from('membres').delete().eq('projet', projet).eq('personne', personne)).error);
}
export async function invitations(projet: string): Promise<Invitation[]> {
  const { data, error } = await supabase().from('invitations').select('jeton, email').eq('projet', projet).order('cree_le');
  verifier(error);
  return data as Invitation[];
}
export async function inviter(projet: string, email: string): Promise<Invitation> {
  const { data, error } = await supabase().from('invitations').insert({ projet, email: email.trim().toLowerCase() }).select('jeton, email').single();
  verifier(error);
  return data as Invitation;
}
export async function annulerInvitation(jeton: string) {
  verifier((await supabase().from('invitations').delete().eq('jeton', jeton)).error);
}
export async function voirInvitation(jeton: string): Promise<{ titre: string; email: string } | null> {
  const { data, error } = await supabase().rpc('voir_invitation', { jeton }).maybeSingle();
  verifier(error);
  return data as { titre: string; email: string } | null;
}
export async function accepterInvitation(jeton: string): Promise<string> {
  const { data, error } = await supabase().rpc('accepter_invitation', { jeton });
  verifier(error);
  return data as string;
}

// ——— Ouvrir ———
/** La version du projet ouvert dans cette page : l'éditeur enregistre par-dessus celle-là. */
export let versionOuverte = 0;

/** Un projet dont on est membre. */
export async function ouvrirProjet(id: string): Promise<Retro> {
  const p = await lire(id);
  if (!p) throw new RetroError("Ce projet n'existe pas, ou ton compte n'y a pas accès.", ["Il a peut-être été supprimé. Sinon, demande une invitation à la personne qui l'a créé."]);
  versionOuverte = p.version;
  const raw = JSON.parse(p.source) as Obj;
  await ouvrirPhotos(id, raw);
  // Un brouillon peut montrer des photos envoyées mais pas encore enregistrées.
  try {
    const brouillon = JSON.parse(localStorage.getItem(`brouillon:${id}`) ?? 'null') as { events?: unknown } | null;
    if (brouillon) await ouvrirPhotos(id, { evenements: brouillon.events });
  } catch (e) {
    console.warn('Brouillon illisible', e);
  }
  return { ...parseRetro(id, raw), carte: innerCarte(raw), source: p.source };
}

/** Un projet ouvert par son lien de lecture, sans compte. */
export async function ouvrirPartage(id: string): Promise<Retro> {
  const { data, error } = await supabase().rpc('projet_partage', { jeton: id.slice('partage-'.length) }).maybeSingle();
  verifier(error);
  const p = data as { id: string; source: string } | null;
  if (!p) throw new RetroError('Ce lien ne marche plus.', ["La personne qui l'a créé l'a coupé, ou l'adresse est incomplète."]);
  const raw = JSON.parse(p.source) as Obj;
  await ouvrirPhotos(p.id, raw);
  return { ...parseRetro(id, raw), carte: innerCarte(raw), source: p.source };
}
