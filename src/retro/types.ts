/** Données d'une rétrospective, une fois lues et normalisées. Tous les modes d'affichage partent de là. */

export interface Photo {
  /** URL prête à l'emploi. */
  src: string;
  legende: string;
}

export interface Parole {
  /** id d'un personnage. */
  qui: string;
  dit: string;
}

export interface Evenement {
  id: string;
  /** AAAA-MM-JJ */
  date: string;
  dateFin?: string;
  /** 0 = janvier … 11 = décembre */
  mois: number;
  titre: string;
  texte: string;
  lieu: string;
  /** Objet qui représente l'événement dans le décor (voir DECORS). */
  decor: Decor;
  /** Dans la keynote : en grand (true), jamais en grand (false), ou au choix du site. */
  tempsFort?: boolean;
  photos: Photo[];
  paroles: Parole[];
}

export interface Mois {
  index: number;
  nom: string;
  /** Surtitre libre : « Le grand froid », « Séminaire à Lyon »… */
  titre: string;
  resume: string;
  evenements: Evenement[];
}

export interface Personnage {
  id: string;
  nom: string;
  cheveux: string;
  peau: string;
  haut: string;
  bas: string;
  coiffure: Coiffure;
}

export interface Chiffre {
  valeur: string;
  legende: string;
}

/** Un objet posé à la main dans l'éditeur de carte. */
export interface ElementCarte {
  /** Un type du catalogue (src/modes/rpg/world/catalog.ts). */
  type: string;
  /** Tuile en haut à gauche de l'emprise au sol. */
  x: number;
  y: number;
  /** Variante de dessin. */
  v: number;
  /** Panneau d'entrée : le mois annoncé, de 1 à 12. */
  mois?: number;
  /** id de l'événement qu'on découvre en examinant l'objet. */
  evenement?: string;
}

export interface Retro {
  id: string;
  titre: string;
  sousTitre: string;
  annee: number;
  personnages: Personnage[];
  mois: Mois[];
  /** Tous les événements, par ordre chronologique. */
  evenements: Evenement[];
  chiffres: Chiffre[];
  /** Carte faite à la main (carte.json), ou null pour laisser le jeu tout placer. */
  carte: ElementCarte[] | null;
  /** Texte de retro.json tel quel : l'éditeur le modifie sans perdre ce qu'il ne connaît pas. */
  source: string;
}

export const COIFFURES = ['court', 'long', 'casquette'] as const;
export type Coiffure = (typeof COIFFURES)[number];

export const DECORS = [
  'tableau', 'gateau', 'cadeau', 'maison', 'tente', 'feu', 'valise', 'avion', 'train', 'voiture', 'velo',
  'bateau', 'scene', 'trophee', 'fusee', 'ordinateur', 'livre', 'table', 'coeur', 'landau', 'chat', 'stade', 'cravate',
] as const;
export type Decor = (typeof DECORS)[number];

export const NOMS_MOIS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];
