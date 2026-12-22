import type { Personnage } from '../../../retro/types';
import { darker, INK, Pix } from './pix';

export type Dir = 'down' | 'up' | 'left' | 'right';
/** `panic` : quatre images, bras (0 ou 2) + jambes (0 ou 1). */
export type CharSprites = Record<Dir | 'panic', HTMLCanvasElement[]>;

const HEAD_DOWN = [
  '................',
  '.....OOOOOO.....',
  '...OOHHHHHHOO...',
  '..OHHLLHHHHHHO..',
  '..OHLLHHHHHHHO..',
  '.OHHHHHHHHHHHHO.',
  '.OHHhHHHHHHhHHO.',
  '.OHhSSHSSHSShHO.',
  '.OhSSSSSSSSSShO.',
  '.OOSSESSSSESSOO.',
  '.OSSSESSSSESSSO.',
  '..OSsSSSSSSsSO..',
  '...OOSSSSSSOO...',
  '...OCCcSScCCO...',
  '..OCCCCCCCCCCO..',
  '..OSCCCCCCCCSO..',
  '..OSOcCCCCcOSO..',
];
const HEAD_UP = [
  ...HEAD_DOWN.slice(0, 6),
  '.OHHHHHHHHHHHHO.',
  '.OHHHHHHHHHHHHO.',
  '.OHHHHHHHHHHHHO.',
  '.OOHHHHHHHHHHOO.',
  '.OShHHHHHHHHhSO.',
  '..OhhHHHHHHhhO..',
  '...OOhhhhhhOO...',
  '...OCCCCCCCCO...',
  ...HEAD_DOWN.slice(14),
];
const HEAD_LEFT = [
  '................',
  '.....OOOOOO.....',
  '...OOHHHHHHOO...',
  '..OHHLLHHHHHHO..',
  '..OHLLHHHHHHHO..',
  '.OHHHHHHHHHHHHO.',
  '.OHHhHHHHHHHHHO.',
  '..OSShSHHHHHHHO.',
  '..OSSSSShHHHHHO.',
  '..OSESSSShHHHO..',
  '..OSESSSSShHhO..',
  '..OSSSSSSsOOO...',
  '...OOSSSSOO.....',
  '....OCCCCcO.....',
  '....OCCCCCcO....',
  '....OCCSCCcO....',
  '....OCCSCCcO....',
];
const LEGS = {
  stand: ['...OOPPPPPPOO...', '...OPPPOOPPPO...', '...OBBO..OBBO...'],
  step: ['...OOPPPPPPOO...', '...OPPPOOBBBO...', '...OBBO..OOO....'],
  sideStand: ['....OPPPPPO.....', '....OPPPPPO.....', '....OBBBBO......'],
  sideStep: ['....OPPPPPPO....', '...OPPPOPPPO....', '...OBBO.OBBO....'],
};
const LONG_DOWN = ['.OH..........HO.', '.OH..........HO.', '.OHH........HHO.', '.OhHO......OHhO.', '..Oh........hO..'];
const LONG_UP = ['.OHHHHHHHHHHHHO.', '.OHHHHHHHHHHHHO.', '..OHHHHHHHHHHO..', '..OhHHHHHHHHhO..', '...OhhhhhhhhO...'];
const LONG_LEFT = ['.........HHHHO..', '.........HHHHO..', '........OHHHHO..', '........OhHHhO..', '.........OhhO...'];
const CAP_DOWN = ['.....OOOOOO.....', '...OOKKKKKKOO...', '..OKKKKKKKKKKO..', '..OKKKWWKKKKKO..', '.OKKKKKKKKKKKKO.', '.OkkkkkkkkkkkkO.'];
const CAP_LEFT = ['.....OOOOOO.....', '...OOKKKKKKOO...', '..OKKKKKKKKKKO..', '..OKKKKKKKKKKO..', 'OOkKKKKKKKKKKKO.', 'OkkkkkkkHHHHHHO.'];

export function buildCharacter(p: Omit<Personnage, 'id' | 'nom'>): CharSprites {
  const pal: Record<string, string> = {
    O: INK, H: p.cheveux, h: darker(p.cheveux, 0.35), L: lighten(p.cheveux), S: p.peau, s: '#ee9a86', E: INK,
    C: p.haut, c: darker(p.haut, 0.3), P: p.bas, B: '#3b3a4d', K: p.haut, k: darker(p.haut, 0.35), W: '#ffffff',
  };
  const draw = (head: string[], legs: string[], long: string[], cap: string[]) => {
    const q = new Pix(16, 22).map(0, 0, head, pal).map(0, 17, legs, pal);
    if (p.coiffure === 'long') q.map(0, 9, long, pal);
    if (p.coiffure === 'casquette') q.map(0, 1, cap, pal);
    return q.shadow(7.5, 19.5, 6.5, 2);
  };
  /** En l'air : bras qui battent, jambes qui pédalent dans le vide, yeux ronds. */
  const panic = (arms: number, legs: number) => {
    const q = new Pix(22, 26), side = (x: number, w: number, flip: number) => (flip ? 22 - x - w : x);
    const part = (flip: number, x: number, y: number, w: number, h: number, c: string) => q.rect(side(x, w, flip), y, w, h, c);
    q.rect(7, 13, 8, 5, p.haut).rect(7, 17, 8, 2, p.bas);
    // Un bras dressé, l'autre à l'horizontale.
    part(arms, 5, 13, 2, 3, p.haut); part(arms, 3, 12, 2, 3, p.haut); part(arms, 1, 9, 2, 4, p.peau);
    part(arms, 15, 13, 3, 2, p.haut); part(arms, 18, 12, 2, 2, p.peau);
    // Une jambe lancée sur le côté, l'autre repliée dessous.
    part(legs, 6, 18, 3, 3, p.bas); part(legs, 4, 20, 3, 2, p.bas); part(legs, 2, 20, 2, 3, pal.B);
    part(legs, 12, 18, 3, 4, p.bas); part(legs, 12, 22, 4, 2, pal.B);
    q.outline().map(3, 0, HEAD_DOWN.slice(0, 13), pal);
    if (p.coiffure === 'long') q.map(3, 9, LONG_DOWN.slice(0, 4), pal);
    if (p.coiffure === 'casquette') q.map(3, 1, CAP_DOWN, pal);
    for (const x of [7, 12]) q.rect(x, 8, 3, 3, '#ffffff').px(x + 1, 9, INK);
    return q.rect(10, 11, 2, 2, '#8c2f39').canvas();
  };
  const vertical = (head: string[], long: string[]) => {
    const step = LEGS.step, mirrored = step.map((r) => [...r].reverse().join(''));
    return [LEGS.stand, step, LEGS.stand, mirrored].map((l) => draw(head, l, long, CAP_DOWN));
  };
  const left = [LEGS.sideStand, LEGS.sideStep, LEGS.sideStand, LEGS.sideStep].map((l) => draw(HEAD_LEFT, l, LONG_LEFT, CAP_LEFT));
  return {
    down: vertical(HEAD_DOWN, LONG_DOWN).map((q) => q.canvas()),
    up: vertical(HEAD_UP, LONG_UP).map((q) => q.canvas()),
    left: left.map((q) => q.canvas()),
    right: left.map((q) => q.flip().canvas()),
    panic: [panic(0, 0), panic(0, 1), panic(1, 0), panic(1, 1)],
  };
}

const lighten = (c: string) => {
  const f = (i: number) => Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * 1.12 + 26)).toString(16).padStart(2, '0');
  return `#${f(1)}${f(3)}${f(5)}`;
};

/** Personnages jouables quand la rétrospective n'en définit pas. */
export const DEFAULT_HEROES: Personnage[] = [
  { id: 'h1', nom: 'Rouge', cheveux: '#5a3a2a', peau: '#f2c49b', haut: '#d9483b', bas: '#34507e', coiffure: 'casquette' },
  { id: 'h2', nom: 'Bleu', cheveux: '#2d2a35', peau: '#c98e62', haut: '#2f7fc4', bas: '#4a4458', coiffure: 'court' },
  { id: 'h3', nom: 'Vert', cheveux: '#c9682f', peau: '#f7d3b4', haut: '#3f9a5d', bas: '#5b4a3a', coiffure: 'long' },
  { id: 'h4', nom: 'Jaune', cheveux: '#1f1b24', peau: '#8a5a3c', haut: '#eeb42f', bas: '#3c4a6b', coiffure: 'long' },
];
