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
}

export const COIFFURES = ['court', 'long', 'casquette'] as const;
export type Coiffure = (typeof COIFFURES)[number];

export const DECORS = [
  'tableau', 'gateau', 'cadeau', 'maison', 'tente', 'feu', 'valise', 'avion', 'train', 'voiture', 'velo',
  'bateau', 'scene', 'trophee', 'fusee', 'ordinateur', 'livre', 'table', 'coeur', 'landau', 'chat',
] as const;
export type Decor = (typeof DECORS)[number];

export const NOMS_MOIS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];
