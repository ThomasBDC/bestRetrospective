/** Un petit dessin, une case par « # ». Il prend la couleur du texte. `hauteur` : en cases, pour aligner des dessins entre eux. */
export function pixels(lignes: string[], cote = 2, hauteur = lignes.length): string {
  const w = Math.max(...lignes.map((l) => l.length)), haut = Math.floor((hauteur - lignes.length) / 2);
  const cases = lignes.flatMap((l, y) => [...l].flatMap((c, x) => (c === '#' ? [`M${x} ${y + haut}h1v1h-1z`] : []))).join('');
  return `<svg viewBox="0 0 ${w} ${hauteur}" width="${w * cote}" height="${hauteur * cote}" aria-hidden="true" fill="currentColor" shape-rendering="crispEdges"><path d="${cases}"/></svg>`;
}
