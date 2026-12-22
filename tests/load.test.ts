import { describe, expect, it } from 'vitest';
import { eventIds, formatDate, innerCarte, parseRetro, RetroError, writeRetro } from '../src/retro/load';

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

  it("réécrit retro.json à l'identique", () => {
    const text = `{
  "titre": "Test",
  "annee": 2026,
  "mois": {
    "1": { "titre": "Le froid" }
  },
  "evenements": [
    { "date": "2026-01-02", "titre": "L'été \\"déjà\\"", "photos": [{ "src": "photos/a.jpg", "legende": "A" }, "photos/b.jpg"], "perso": 1 },
    { "date": "2026-02-02", "titre": "B", "photos": [] }
  ],
  "chiffres": []
}
`;
    expect(writeRetro(JSON.parse(text))).toBe(text);
  });

  it('garde la carte écrite dans retro.json', () => {
    const carte = [{ type: 'maison', x: 11, y: 6, v: 5, evenement: 'a' }, { type: 'sign', x: 2, y: 9, v: 0, mois: 1 }];
    expect(innerCarte(JSON.parse(writeRetro({ ...base, evenements: [], carte })))).toEqual(carte);
    expect(innerCarte(base)).toBeNull();
  });

  it('donne à chaque événement un repère stable et unique', () => {
    const events = [{ date: '2026-05-01', titre: 'Fête à Lyon' }, { id: 'fixe', date: '2026-01-01', titre: 'X' }, { date: '2026-05-01', titre: 'Fête à Lyon' }];
    expect(eventIds(events)).toEqual(['2026-05-01-fete-a-lyon', 'fixe', '2026-05-01-fete-a-lyon-2']);
    expect(parseRetro('x', { ...base, evenements: events }).evenements.map((e) => e.id).sort()).toEqual([...eventIds(events)].sort());
  });
});
