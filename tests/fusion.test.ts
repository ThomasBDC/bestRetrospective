import { describe, expect, it } from 'vitest';
import { fusionner, type Contenu } from '../src/enligne/fusion';

const base: Contenu = {
  events: [{ id: 'a', date: '2026-01-02', titre: 'A' }, { id: 'b', date: '2026-02-02', titre: 'B' }],
  elements: [{ type: 'gateau', x: 5, y: 5, v: 0, evenement: 'a' }, { type: 'sign', x: 1, y: 1, v: 0, mois: 1 }, { type: 'arbre', x: 9, y: 9, v: 0 }, { type: 'arbre', x: 9, y: 9, v: 0 }],
  textes: { titre: 'Année', mois: { 1: { titre: 'Froid' } }, chiffres: [{ valeur: '1', legende: 'un' }, { valeur: '2', legende: 'deux' }] },
};
const avec = (c: Partial<Contenu>): Contenu => ({ ...base, ...c });
const [a, b] = base.events, [gateau, sign, arbre] = base.elements;

describe('fusion de deux versions', () => {
  it('garde les changements des deux côtés', () => {
    const moi = avec({ events: [{ titre: 'A2', date: '2026-01-02', id: 'a' }, b, { id: 'c', date: '2026-03-01', titre: 'C' }], textes: { ...base.textes, titre: 'Mon année' } });
    const autre = avec({ events: [a], textes: { ...base.textes, mois: { 1: { titre: 'Froid' }, 2: { titre: 'Neige' } } } });
    const f = fusionner(base, moi, autre), r = f.resultat();
    expect(f.conflits).toEqual([]);
    expect(r.events.map((e) => e.titre)).toEqual(['A2', 'C']);
    expect(r.textes).toEqual({ ...base.textes, titre: 'Mon année', mois: { 1: { titre: 'Froid' }, 2: { titre: 'Neige' } } });
  });

  it("demande quand le même événement a changé des deux côtés, et respecte le choix", () => {
    const f = fusionner(base, avec({ events: [{ ...a, texte: 'moi' }, b] }), avec({ events: [{ ...a, texte: 'elle' }, b] }));
    expect(f.conflits).toEqual([{ cle: 'evenement:a', nom: 'Événement « A »', moi: ['Texte : moi'], autre: ['Texte : elle'] }]);
    expect(f.resultat(new Map([['evenement:a', 'moi']])).events[0].texte).toBe('moi');
    expect(f.resultat(new Map([['evenement:a', 'autre']])).events[0].texte).toBe('elle');
  });

  it('demande quand un événement est supprimé d\'un côté et modifié de l\'autre ; son objet suit', () => {
    const deplace = { ...gateau, x: 7 };
    const f = fusionner(base, avec({ events: [b], elements: [sign, arbre, arbre] }), avec({ events: [{ ...a, titre: 'A3' }, b], elements: [deplace, sign, arbre, arbre] }));
    expect(f.conflits.map((c) => c.cle)).toEqual(['evenement:a']);
    expect(f.conflits[0].moi).toEqual(['Supprimé']);
    expect(f.resultat(new Map([['evenement:a', 'moi']])).elements).not.toContainEqual(deplace);
    expect(f.resultat(new Map([['evenement:a', 'autre']])).elements).toContainEqual(deplace);
  });

  it("retire l'objet déplacé d'un événement que l'autre a supprimé", () => {
    const f = fusionner(base, avec({ elements: [{ ...gateau, x: 7 }, sign, arbre, arbre] }), avec({ events: [b], elements: [sign, arbre, arbre] }));
    expect(f.conflits).toEqual([]);
    expect(f.resultat().elements.some((e) => e.evenement === 'a')).toBe(false);
  });

  it('compte le décor identique', () => {
    const banc = { type: 'banc', x: 2, y: 2, v: 0 };
    const un = avec({ elements: [gateau, sign, arbre] }), deux = avec({ elements: [gateau, sign, arbre, arbre, banc] });
    const n = (c: Contenu, t: string) => c.elements.filter((e) => e.type === t).length;
    const r = fusionner(base, un, deux).resultat();
    expect([n(r, 'arbre'), n(r, 'banc')]).toEqual([1, 1]);
    // Le même geste des deux côtés ne compte qu'une fois.
    const meme = fusionner(base, un, un).resultat();
    expect(n(meme, 'arbre')).toBe(1);
  });

  it("suit l'année et les personnages d'un fichier importé, sans faire taire un événement gardé", () => {
    const lou = { id: 'lou', nom: 'Lou' }, zoe = { id: 'zoe', nom: 'Zoé' };
    const depart = avec({ textes: { ...base.textes, annee: 2026, personnages: [lou] }, events: [{ ...a, paroles: [{ qui: 'lou', dit: 'Oui' }] }, b] });
    const importe: Contenu = { events: [{ id: 'z', date: '2025-01-01', titre: 'Z' }], elements: [sign], textes: { titre: 'Autre', annee: 2025, personnages: [zoe] } };
    // Rien changé de mon côté : je reçois l'import tel quel.
    expect(fusionner(depart, depart, importe).resultat()).toEqual(importe);
    const f = fusionner(depart, { ...depart, events: [{ ...depart.events[0], titre: 'A2' }, b] }, importe);
    expect(f.conflits.map((c) => c.cle)).toEqual(['evenement:a']);
    const r = f.resultat(new Map([['evenement:a', 'moi']]));
    expect([r.textes.annee, r.textes.personnages]).toEqual([2025, [zoe, lou]]);
    expect(f.resultat(new Map([['evenement:a', 'autre']])).textes.personnages).toEqual([zoe]);
  });

  it('assemble les chiffres ajoutés ou corrigés de chaque côté', () => {
    const [un, deux] = base.textes.chiffres as { valeur: string; legende: string }[], neuf = (v: string) => ({ valeur: v, legende: 'neuf' });
    const moi = avec({ textes: { ...base.textes, chiffres: [{ ...un, valeur: '10' }, deux, neuf('3')] } });
    const f = fusionner(base, moi, avec({ textes: { ...base.textes, chiffres: [un, { ...deux, valeur: '20' }, neuf('4')] } }));
    expect(f.conflits).toEqual([]);
    expect((f.resultat().textes.chiffres as { valeur: string }[]).map((c) => c.valeur)).toEqual(['10', '20', '4', '3']);
    expect(fusionner(base, moi, avec({ textes: { ...base.textes, chiffres: [{ ...un, valeur: '11' }, deux] } })).conflits.map((c) => c.cle)).toEqual(['chiffres']);
  });
});
