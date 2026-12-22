import { describe, expect, it } from 'vitest';
import { chapitre, genre, moisEntier, rangees } from '../src/modes/keynote/plan';
import { parseRetro } from '../src/retro/load';

const mars = (...evenements: object[]) => chapitre(parseRetro('x', { titre: 'T', annee: 2026, evenements: evenements.map((e, i) => ({ date: `2026-03-0${i + 1}`, titre: `E${i + 1}`, ...e })) }).mois[2]);
const titres = (l: { titre: string }[]) => l.map((e) => e.titre);

describe('keynote', () => {
  it('ne perd aucun événement et garde leur ordre', () => {
    const c = mars({}, {}, { photos: ['a.jpg'] }, {}, {}, { decor: 'coeur' }, {});
    expect(titres(c.forts)).toEqual(['E3', 'E6']);
    expect(titres(c.reste)).toEqual(['E1', 'E2', 'E4', 'E5', 'E7']);
  });

  it('suit les choix du fichier', () => {
    expect(titres(mars({ tempsFort: true }, { photos: ['a.jpg'] }, {}).forts)).toEqual(['E1']);
    expect(titres(mars({ tempsFort: false, photos: ['a.jpg'] }, {}, { decor: 'coeur' }).forts)).toEqual(['E3']);
    expect(mars({ tempsFort: false }).forts).toEqual([]);
    expect(() => mars({ tempsFort: 'oui' })).toThrow();
  });

  it('reconnaît un mois entier', () => {
    expect(moisEntier({ date: '2026-02-01', dateFin: '2026-02-28' })).toBe(true);
    expect(moisEntier({ date: '2028-02-01', dateFin: '2028-02-28' })).toBe(false);
    expect(moisEntier({ date: '2026-01-01', dateFin: '2026-03-31' })).toBe(false);
    expect(moisEntier({ date: '2026-02-01' })).toBe(false);
  });

  it('remplit chaque rangée', () => {
    const sizes = (n: number) => rangees(Array.from({ length: n }, (_, i) => i)).map((l) => l.length);
    expect([0, 1, 4, 7, 10].map(sizes)).toEqual([[], [1], [2, 2], [3, 2, 2], [4, 3, 3]]);
    expect(rangees([1, 2, 3, 4, 5]).flat()).toEqual([1, 2, 3, 4, 5]);
  });

  it('range les chiffres selon leur forme', () => {
    expect(genre({ valeur: '9 840 km', legende: 'parcourus' })).toBe('nombre');
    expect(genre({ valeur: 'Et après ?', legende: 'La suite' })).toBe('annonce');
    expect(genre({ valeur: 'Livre', legende: '« Une phrase. »' })).toBe('citation');
  });
});
