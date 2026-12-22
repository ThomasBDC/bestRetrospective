import type { Decor } from '../../../retro/types';

/** Emprise au sol, en tuiles, de l'objet qui représente chaque type d'événement. */
export const DECOR_SIZE: Record<Decor, [w: number, h: number]> = {
  tableau: [2, 1], gateau: [2, 1], cadeau: [2, 1], maison: [4, 2], tente: [3, 1], feu: [2, 1], valise: [2, 1],
  avion: [4, 1], train: [4, 1], voiture: [3, 1], velo: [2, 1], bateau: [3, 1], scene: [4, 2], trophee: [2, 1],
  fusee: [2, 1], ordinateur: [2, 1], livre: [2, 1], table: [3, 1], coeur: [2, 1], landau: [2, 1], chat: [2, 1],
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
