import type { Retro } from '../retro/types';

/**
 * Un mode d'affichage : il reçoit un conteneur vide, les données et le bouton « changer de mode », à placer dans sa
 * barre du haut. Il rend une fonction qui nettoie tout.
 * Pour en ajouter un : créer src/modes/<id>/index.ts qui exporte `mount`, puis l'inscrire ci-dessous.
 */
export type Mount = (root: HTMLElement, retro: Retro, menu: HTMLElement) => () => void;

export interface Mode {
  id: string;
  nom: string;
  load: () => Promise<{ mount: Mount }>;
}

export const MODES: Mode[] = [
  { id: 'rpg', nom: 'Aventure', load: () => import('./rpg') },
  { id: 'keynote', nom: 'Keynote', load: () => import('./keynote') },
  { id: 'editeur', nom: 'Éditeur', load: () => import('./editeur') },
];
