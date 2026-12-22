import { formatDate, isObj, type Obj } from '../retro/load';
import { NOMS_MOIS, type ElementCarte } from '../retro/types';

/**
 * Deux personnes sont parties de la même version (`base`) : on garde les changements des deux.
 * Il n'y a conflit que si elles ont changé différemment la même chose : un événement, un titre, un mois, les chiffres,
 * la place d'un objet relié à un événement, ou ce qu'amène un fichier importé (année, personnages).
 */
export interface Contenu { elements: ElementCarte[]; events: Obj[]; textes: Obj }
export type Camp = 'moi' | 'autre';
export interface Conflit { cle: string; nom: string; moi: string[]; autre: string[] }

/** Même contenu, quel que soit l'ordre des clés. */
const texte = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (isObj(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? '';
const pareil = (a: unknown, b: unknown) => texte(a) === texte(b);

export function fusionner(base: Contenu, moi: Contenu, autre: Contenu): { conflits: Conflit[]; resultat(choix?: Map<string, Camp>): Contenu } {
  const conflits: Conflit[] = [];
  /** Compare les trois versions d'une même chose. Rend de quoi obtenir la bonne une fois les conflits tranchés. */
  const trois = <T>(cle: string, b: T | undefined, m: T | undefined, a: T | undefined, conflit: () => Omit<Conflit, 'cle'> | null) => {
    if (pareil(m, b) || pareil(m, a)) return () => a;
    if (pareil(a, b)) return () => m;
    const c = conflit();
    if (c) conflits.push({ cle, ...c });
    return (choix: Map<string, Camp>) => (choix.get(cle) === 'autre' ? a : m);
  };
  /** Les clés de l'autre version d'abord, puis les nouvelles des miennes. */
  const union = (m: Map<string, unknown>, a: Map<string, unknown>) => [...new Set([...a.keys(), ...m.keys()])];

  // ——— Événements ———
  const parId = (c: Contenu) => new Map(c.events.map((e) => [String(e.id), e]));
  const [bE, mE, aE] = [base, moi, autre].map(parId);
  const evenements = union(mE, aE).map((id) => {
    const m = mE.get(id), a = aE.get(id);
    return trois(`evenement:${id}`, bE.get(id), m, a, () => ({ nom: `Événement « ${String((a ?? m)!.titre)} »`, moi: decrire(m, a), autre: decrire(a, m) }));
  });

  // ——— Titre, mois, chiffres ———
  const mois = (c: Contenu) => new Map(Object.entries(isObj(c.textes.mois) ? c.textes.mois : {}));
  const [bM, mM, aM] = [base, moi, autre].map(mois);
  const lesMois = union(mM, aM).map((n) => {
    const m = mM.get(n) as Obj | undefined, a = aM.get(n) as Obj | undefined;
    return [n, trois(`mois:${n}`, bM.get(n), m, a, () => ({ nom: NOMS_MOIS[Number(n) - 1] ?? `Mois ${n}`, moi: decrire(m, a), autre: decrire(a, m) }))] as const;
  });
  const simples = (['titre', 'sousTitre'] as const).map((k) => {
    const [b, m, a] = [base, moi, autre].map((c) => c.textes[k] as string | undefined);
    return [k, trois(k, b, m, a, () => ({ nom: k === 'titre' ? 'Titre' : 'Sous-titre', moi: [m || 'Vide'], autre: [a || 'Vide'] }))] as const;
  });
  // L'année, les personnages et ce que le site ne connaît pas : ils ne changent que par un import.
  const autres = [...new Set([...Object.keys(autre.textes), ...Object.keys(moi.textes), ...Object.keys(base.textes)])].filter((k) => !['titre', 'sousTitre', 'mois', 'chiffres'].includes(k)).map((k) => {
    const dire = (v: unknown) => [v === undefined ? 'Vide' : Array.isArray(v) ? v.map((x: unknown) => (isObj(x) ? String(x.nom ?? '?') : String(x))).join(', ') || 'Vide' : isObj(v) ? texte(v).slice(0, 160) : String(v)];
    return [k, trois(`autre:${k}`, base.textes[k], moi.textes[k], autre.textes[k], () => ({ nom: k === 'annee' ? 'Année' : k === 'personnages' ? 'Personnages' : k, moi: dire(moi.textes[k]), autre: dire(autre.textes[k]) }))] as const;
  });
  const chiffres = trois('chiffres', ...listeChiffres(base, moi, autre), () => {
    const dire = (c: Contenu) => liste(c).map((x) => `${String(x.valeur)} : ${String(x.legende)}`);
    return { nom: 'Chiffres', moi: dire(moi), autre: dire(autre) };
  });

  // ——— Carte ———
  // Un objet relié à un événement et un panneau de mois sont uniques, on les suit. Les autres n'ont pas de nom :
  // on compte les exemplaires identiques, donc un objet déplacé est un objet retiré et un objet posé.
  const ranger = (c: Contenu) => {
    const uniques = new Map<string, ElementCarte>(), decor = new Map<string, { e: ElementCarte; n: number }>();
    for (const e of c.elements) {
      const cle = e.evenement ? `e:${e.evenement}` : e.mois ? `m:${e.mois}` : '';
      if (cle && !uniques.has(cle)) { uniques.set(cle, e); continue; }
      const t = texte(e), d = decor.get(t);
      if (d) d.n++; else decor.set(t, { e, n: 1 });
    }
    return { uniques, decor };
  };
  const [bC, mC, aC] = [base, moi, autre].map(ranger);
  const objets = union(mC.uniques, aC.uniques).map((cle) => {
    const id = cle.startsWith('e:') ? cle.slice(2) : '', m = mC.uniques.get(cle), a = aC.uniques.get(cle);
    // Si l'événement lui-même est en conflit, son objet suit la version choisie : une question suffit.
    const lie = conflits.some((c) => c.cle === `evenement:${id}`);
    const choisir = trois(`objet:${cle}`, bC.uniques.get(cle), m, a, () => {
      // Rien à demander non plus si l'événement est supprimé : son objet part avec lui.
      if (lie || (bE.has(id) && !(mE.has(id) && aE.has(id)))) return null;
      const quoi = id ? `Objet de « ${String((aE.get(id) ?? mE.get(id))?.titre ?? id)} »` : `Panneau de ${(NOMS_MOIS[Number(cle.slice(2)) - 1] ?? '').toLowerCase()}`;
      const dire = (e?: ElementCarte) => [e ? `${e.type}, colonne ${e.x}, ligne ${e.y}` : 'Retiré'];
      return { nom: quoi, moi: dire(m), autre: dire(a) };
    });
    return (choix: Map<string, Camp>) => choisir(lie ? new Map([[`objet:${cle}`, choix.get(`evenement:${id}`) ?? 'moi']]) : choix);
  });
  const decor = union(mC.decor, aC.decor).flatMap((t) => {
    const [b, m, a] = [bC, mC, aC].map((c) => c.decor.get(t)?.n ?? 0);
    return Array<ElementCarte>(m === a ? m : Math.max(0, m + a - b)).fill((aC.decor.get(t) ?? mC.decor.get(t))!.e);
  });

  return {
    conflits,
    resultat(choix = new Map()) {
      const garder = <T>(x: T | undefined): x is T => x !== undefined;
      const events = evenements.map((f) => f(choix)).filter(garder), ids = new Set(events.map((e) => String(e.id)));
      const textes: Obj = { ...autre.textes };
      for (const [k, f] of [...simples, ...autres]) { const v = f(choix); if (v === undefined) delete textes[k]; else textes[k] = v; }
      const m = Object.fromEntries(lesMois.map(([n, f]) => [n, f(choix)] as const).filter(([, v]) => v !== undefined));
      if (Object.keys(m).length) textes.mois = m; else delete textes.mois;
      const c = chiffres(choix);
      if (c?.length) textes.chiffres = c; else delete textes.chiffres;
      // Un événement gardé peut faire parler quelqu'un que l'autre version n'a plus : on le garde aussi.
      const gens = (c: { textes: Obj }) => (Array.isArray(c.textes.personnages) ? (c.textes.personnages as Obj[]) : []), la = new Set(gens({ textes }).map((p) => p.id));
      for (const { paroles } of events) for (const p of Array.isArray(paroles) ? (paroles as Obj[]) : []) {
        const qui = la.has(p.qui) ? undefined : [moi, autre, base].flatMap(gens).find((x) => x.id === p.qui);
        if (qui) { textes.personnages = [...gens({ textes }), qui]; la.add(p.qui); }
      }
      // L'événement a disparu d'un côté et son objet a bougé de l'autre : l'objet s'en va avec lui.
      const elements = [...objets.map((f) => f(choix)).filter(garder).filter((e) => !e.evenement || ids.has(e.evenement)), ...decor];
      return { elements, events, textes };
    },
  };
}

const liste = (c: Contenu) => (Array.isArray(c.textes.chiffres) ? (c.textes.chiffres as Obj[]) : []);
/**
 * Les chiffres n'ont pas d'id : on les compare à la même place. Si chacun n'a fait qu'en ajouter ou en corriger de
 * différents, on assemble tout et il n'y a plus de conflit (les deux versions rendues sont les mêmes).
 */
function listeChiffres(base: Contenu, moi: Contenu, autre: Contenu): [Obj[], Obj[], Obj[]] {
  const [b, m, a] = [base, moi, autre].map(liste);
  if (pareil(m, b) || pareil(a, b) || m.length < b.length || a.length < b.length) return [b, m, a];
  if (b.some((x, i) => !pareil(m[i], x) && !pareil(a[i], x) && !pareil(m[i], a[i]))) return [b, m, a];
  const vus = new Set(a.slice(b.length).map(texte));
  const tout = [...b.map((x, i) => (pareil(m[i], x) ? a[i] : m[i])), ...a.slice(b.length), ...m.slice(b.length).filter((x) => !vus.has(texte(x)))];
  return [b, tout, tout];
}

const CHAMPS: Record<string, string> = { titre: 'Titre', resume: 'Résumé', date: 'Date', lieu: 'Lieu', texte: 'Texte', decor: 'Objet', tempsFort: 'Dans la keynote', photos: 'Photos', paroles: 'Phrases' };
/** Ce qui diffère d'une version à l'autre, en clair. */
function decrire(o: Obj | undefined, face: Obj | undefined): string[] {
  if (!o) return ['Supprimé'];
  const voir = (k: string): string => {
    const v = o[k];
    if (k === 'date') return typeof o.date === 'string' ? formatDate({ date: o.date, dateFin: o.dateFin as string | undefined }) : '';
    if (k === 'photos') return `${Array.isArray(v) ? v.length : 0}`;
    if (k === 'paroles') return (Array.isArray(v) ? (v as Obj[]) : []).map((p) => `« ${String(p.dit)} »`).join(' ') || 'aucune';
    if (k === 'tempsFort') return v === undefined ? 'automatique' : v ? 'en grand' : 'dans la grille';
    return v === undefined ? 'vide' : String(v);
  };
  const change = (k: string) => !face || !pareil(o[k], face[k]) || (k === 'date' && !pareil(o.dateFin, face.dateFin));
  return Object.keys(CHAMPS).filter((k) => (face || o[k] !== undefined) && change(k)).map((k) => { const t = voir(k); return `${CHAMPS[k]} : ${t.length > 160 ? `${t.slice(0, 159)}…` : t}`; });
}
