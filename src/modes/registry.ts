import type { Retro } from '../retro/types';

/**
 * Un mode d'affichage : il reçoit un conteneur vide, les données et le menu du haut, à placer dans sa
 * barre du haut. Il rend une fonction qui nettoie tout.
 * Pour en ajouter un : créer src/modes/<id>/index.ts qui exporte `mount`, puis l'inscrire ci-dessous.
 */
export type Mount = (root: HTMLElement, retro: Retro, menu: HTMLElement) => () => void;

export interface Mode {
  id: string;
  load: () => Promise<{ mount: Mount }>;
}

export const MODES: Mode[] = [
  { id: 'rpg', load: () => import('./rpg') },
  { id: 'keynote', load: () => import('./keynote') },
  { id: 'editeur', load: () => import('./editeur') },
];
