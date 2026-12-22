import { describe, expect, it } from 'vitest';
import { formatDate, parseRetro, RetroError } from '../src/retro/load';

const base = { titre: 'Test', annee: 2026 };

describe('lecture de retro.json', () => {
  it('trie les événements et les range par mois', () => {
    const r = parseRetro('x', { ...base, evenements: [
      { date: '2026-07-14', titre: 'B', photos: ['photos/b.jpg', { src: 'https://e.fr/c.jpg', legende: 'C' }] },
      { date: '2026-01-02', titre: 'A' },
    ] }, 'retros/x/');
    expect(r.evenements.map((e) => e.titre)).toEqual(['A', 'B']);
    expect(r.mois[6].evenements[0].photos).toEqual([
      { src: 'retros/x/photos/b.jpg', legende: '' }, { src: 'https://e.fr/c.jpg', legende: 'C' },
    ]);
    expect(r.evenements[0].decor).toBe('tableau');
  });

  it('signale toutes les erreurs en une fois', () => {
    try {
      parseRetro('x', { annee: 'abc', evenements: [{ date: '2026-02-30', titre: 'A' }, { date: '2026-02-03', paroles: [{ qui: 'zoe', dit: 'hey' }] }] });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(RetroError);
      expect((e as RetroError).details).toHaveLength(5);
    }
  });

  it('écrit les dates en français', () => {
    expect(formatDate({ date: '2026-05-01' })).toBe('1er mai');
    expect(formatDate({ date: '2026-07-14', dateFin: '2026-07-21' })).toBe('du 14 au 21 juillet');
    expect(formatDate({ date: '2026-07-30', dateFin: '2026-08-02' })).toBe('du 30 juillet au 2 août');
  });
});
