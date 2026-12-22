import type { Decor } from '../../../retro/types';

/** Emprise au sol, en tuiles, de l'objet qui représente chaque type d'événement. */
export const DECOR_SIZE: Record<Decor, [w: number, h: number]> = {
  tableau: [2, 1], gateau: [2, 1], cadeau: [2, 1], maison: [4, 2], tente: [3, 1], feu: [2, 1], valise: [2, 1],
  avion: [4, 1], train: [4, 1], voiture: [3, 1], velo: [2, 1], bateau: [3, 1], scene: [4, 2], trophee: [2, 1],
  fusee: [2, 1], ordinateur: [2, 1], livre: [2, 1], table: [3, 1], coeur: [2, 1], landau: [2, 1], chat: [2, 1],
  stade: [4, 2], cravate: [2, 1],
};

/** Ce qu'on lit en examinant les éléments de décor qui ne sont pas des souvenirs. */
export const FLAVOR: Record<string, string[]> = {
  snowman: ["C'est un bonhomme de neige. Il a l'air ravi d'être en janvier."],
  cottage: ["C'est fermé. On entend rire à l'intérieur."],
  stall: ['Le marché est fini, mais ça sent encore la soupe à l’oignon.'],
  fountain: ["L'eau est fraîche. Quelques pièces brillent au fond."],
  kiosk: ["Le kiosque est vide. Il reste une partition : « été, première mesure »."],
  scarecrow: ["L'épouvantail te regarde. Tu décides de ne pas le regarder."],
  boat: ['Une barque. Elle attend juillet toute l’année.'],
};

export interface Asset {
  type: string;
  nom: string;
  groupe: Groupe;
  w: number;
  h: number;
  /** Nombre de dessins différents, quand on peut en changer. */
  variantes?: number;
  /** Peut se poser sur l'eau. */
  eau?: boolean;
  /** Culture : la terre est labourée dessous. */
  terre?: boolean;
  /** Seuls les deux poteaux aux extrémités arrêtent le joueur. */
  poteaux?: boolean;
  /** Indispensable au jeu : se déplace, mais ne s'ajoute pas et ne se retire pas. */
  fixe?: boolean;
}
export const GROUPES = ['Souvenirs', 'Arbres', 'Nature', 'Lieux', 'Cultures'] as const;
export type Groupe = (typeof GROUPES)[number];

const DECOR_NOMS: Record<Decor, string> = {
  tableau: 'Tableau photo', gateau: 'Gâteau', cadeau: 'Cadeau', maison: 'Maison', tente: 'Tente', feu: 'Feu de camp', valise: 'Valise',
  avion: 'Avion', train: 'Train', voiture: 'Voiture', velo: 'Vélo', bateau: 'Voilier', scene: 'Scène', trophee: 'Trophée', fusee: 'Fusée',
  ordinateur: 'Ordinateur', livre: 'Livres', table: 'Table', coeur: 'Cœur', landau: 'Landau', chat: 'Chat', stade: 'Stade', cravate: 'Cravate',
};
const asset = (groupe: Groupe, type: string, nom: string, w = 1, h = 1, extra: Partial<Asset> = {}): Asset => ({ type, nom, groupe, w, h, ...extra });

export const ASSETS: Asset[] = [
  ...(Object.keys(DECOR_NOMS) as Decor[]).map((d) => asset('Souvenirs', d, DECOR_NOMS[d], ...DECOR_SIZE[d], { eau: d === 'bateau' })),
  asset('Arbres', 'tree', 'Arbre du mois', 2, 1, { variantes: 12 }),
  asset('Arbres', 'sapin', 'Sapin', 2), asset('Arbres', 'sapinNeige', 'Sapin enneigé', 2),
  asset('Arbres', 'arbreVert', 'Arbre vert', 2), asset('Arbres', 'cerisier', 'Cerisier', 2), asset('Arbres', 'palmier', 'Palmier', 2),
  asset('Arbres', 'peuplier', 'Peuplier', 2), asset('Arbres', 'arbreRouge', 'Arbre rouge', 2), asset('Arbres', 'arbreOrange', 'Arbre orange', 2),
  asset('Arbres', 'arbreJaune', 'Arbre jaune', 2), asset('Arbres', 'arbreNu', 'Arbre nu', 2),
  asset('Nature', 'bush', 'Buisson'), asset('Nature', 'rock', 'Rocher'), asset('Nature', 'snowman', 'Bonhomme de neige'),
  asset('Lieux', 'cottage', 'Chalet', 4, 2), asset('Lieux', 'kiosk', 'Kiosque', 4, 2), asset('Lieux', 'fountain', 'Fontaine', 3, 2),
  asset('Lieux', 'stall', 'Stand', 3, 1, { variantes: 2 }), asset('Lieux', 'campTent', 'Tente de camping', 3, 1, { variantes: 2 }),
  asset('Lieux', 'garland', 'Fanions', 6, 1, { poteaux: true }), asset('Lieux', 'lamp', 'Lampadaire'), asset('Lieux', 'bench', 'Banc'),
  asset('Lieux', 'parasol', 'Parasol', 1, 1, { variantes: 3 }), asset('Lieux', 'boat', 'Barque', 3, 1, { eau: true }),
  asset('Lieux', 'sign', "Panneau d'entrée", 1, 1, { fixe: true }), asset('Lieux', 'summary', 'Grande horloge', 4, 2, { fixe: true }),
  asset('Cultures', 'sprout', 'Jeunes pousses', 1, 1, { terre: true }), asset('Cultures', 'tulip', 'Tulipes', 1, 1, { terre: true, variantes: 3 }),
  asset('Cultures', 'lavender', 'Lavande', 1, 1, { terre: true }), asset('Cultures', 'sunflower', 'Tournesol'),
  asset('Cultures', 'vine', 'Vigne', 1, 1, { terre: true }), asset('Cultures', 'pumpkin', 'Potiron', 1, 1, { terre: true }),
  asset('Cultures', 'scarecrow', 'Épouvantail'),
];
export const ASSET = new Map(ASSETS.map((a) => [a.type, a]));

/** Tuiles qui arrêtent le joueur. */
export function footprint(a: Asset, x: number, y: number): { x: number; y: number }[] {
  const cells = [];
  for (let j = 0; j < a.h; j++) for (let i = 0; i < a.w; i++) if (!a.poteaux || i === 0 || i === a.w - 1) cells.push({ x: x + i, y: y + j });
  return cells;
}
