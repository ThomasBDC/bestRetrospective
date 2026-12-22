import type { Chiffre, Decor, Evenement, Mois } from '../../retro/types';

/** Ce qui se raconte en grand et ce qui va dans la grille. Sans dépendance au navigateur, donc testable. */
export interface Chapitre { mois: Mois; forts: Evenement[]; reste: Evenement[] }

const MARQUANTS: Decor[] = ['coeur', 'landau', 'gateau', 'trophee', 'fusee'];
const COURANTS: Decor[] = ['tableau', 'livre', 'ordinateur', 'table'];

/** Un événement étalé sur tout un mois : la date exacte n'est pas connue, on ne l'affiche pas. */
export function moisEntier(e: Pick<Evenement, 'date' | 'dateFin'>): boolean {
  if (!e.dateFin || !e.date.endsWith('-01') || e.date.slice(0, 7) !== e.dateFin.slice(0, 7)) return false;
  const [y, m] = e.date.split('-').map(Number);
  return Number(e.dateFin.slice(8)) === new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** À quel point un événement se prête au grand format. */
export function eclat(e: Evenement): number {
  return (e.photos.length ? 4 : 0) + (e.paroles.length ? 2 : 0) + (MARQUANTS.includes(e.decor) ? 3 : COURANTS.includes(e.decor) ? 0 : 1)
    + (moisEntier(e) ? 0 : 1) + Math.min(e.texte.length, 100) / 100;
}

/** Les temps forts choisis dans le fichier ; sinon les plus marquants : un par mois, deux si le mois est court ou très rempli. */
export function chapitre(mois: Mois): Chapitre {
  const all = mois.evenements;
  let forts = all.filter((e) => e.tempsFort);
  if (!forts.length) {
    const n = all.length <= 2 || all.length >= 6 ? 2 : 1;
    const best = all.filter((e) => e.tempsFort !== false).sort((a, b) => eclat(b) - eclat(a)).slice(0, n);
    forts = all.filter((e) => best.includes(e));
  }
  return { mois, forts, reste: all.filter((e) => !forts.includes(e)) };
}

/** Partage une liste en rangées toujours pleines, de 3 tuiles au plus (4 au-delà de 9), les plus fournies d'abord. */
export function rangees<T>(list: T[]): T[][] {
  const lines = Math.ceil(list.length / (list.length > 9 ? 4 : 3)), out: T[][] = [];
  for (let i = 0, at = 0; i < lines; i++) {
    const size = Math.ceil((list.length - at) / (lines - i));
    out.push(list.slice(at, at += size));
  }
  return out;
}

/** Un nombre court va dans une tuile, une phrase entre guillemets devient une citation, le reste un grand titre. */
export function genre(c: Chiffre): 'nombre' | 'citation' | 'annonce' {
  if (/^[«“"]/.test(c.legende)) return 'citation';
  return c.valeur.length <= 9 ? 'nombre' : 'annonce';
}
