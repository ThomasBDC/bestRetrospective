import './base.css';
import { DEFAULT_RETRO } from './config';
import { menuHaut } from './modes/menu';
import { MODES } from './modes/registry';
import { EN_LIGNE, estPartage, estProjet, modifiable, PAGE_PROJETS } from './enligne/adresse';
import { loadRetro, PERSO, RetroError } from './retro/load';
import type { Retro } from './retro/types';

const app = document.getElementById('app')!;
const params = new URLSearchParams(location.search);

async function start() {
  if (EN_LIGNE && (params.get('page') === 'projets' || params.has('invitation'))) {
    const { mount } = await import('./enligne/page');
    app.replaceChildren();
    await mount(app);
    return;
  }
  const id = params.get('retro') ?? DEFAULT_RETRO;
  // Un ancien lien vers l'éditeur ou vers la rétrospective du navigateur : pour modifier, il faut un projet en ligne.
  if (EN_LIGNE && (id === PERSO || (params.get('mode') === 'editeur' && !modifiable(id) && !estPartage(id)))) {
    location.replace(PAGE_PROJETS);
    return;
  }
  const retro = await ouvrir(id);
  if (!retro) return;
  // Sans mode dans l'adresse : la page d'accueil, où on le choisit. Un lien de lecture ne permet pas de modifier.
  const mode = MODES.find((m) => m.id === params.get('mode') && (m.id !== 'editeur' || modifiable(id)));
  document.title = `${retro.titre} ${retro.annee}`;
  if (!mode) {
    const { mount } = await import('./accueil');
    app.replaceChildren();
    mount(app, retro);
    return;
  }
  const { mount } = await mode.load();
  app.replaceChildren();
  mount(app, retro, menuHaut(retro));
}

async function ouvrir(id: string): Promise<Retro | null> {
  if (!EN_LIGNE || !(estProjet(id) || estPartage(id))) return loadRetro(id);
  const { compte, ouvrirPartage, ouvrirProjet } = await import('./enligne/projets');
  if (estPartage(id)) return ouvrirPartage(id);
  if (await compte()) return ouvrirProjet(id);
  // On revient à la même adresse une fois connecté.
  location.replace(`${PAGE_PROJETS}&suite=${encodeURIComponent(location.search)}`);
  return null;
}

start().catch((err: unknown) => {
  console.error(err);
  const box = document.createElement('div');
  box.className = 'boot-error';
  const h = document.createElement('h1');
  h.textContent = err instanceof RetroError ? err.message : "La rétrospective n'a pas pu s'ouvrir.";
  const ul = document.createElement('ul');
  for (const d of err instanceof RetroError ? err.details : [String(err)]) {
    const li = document.createElement('li');
    li.textContent = d;
    ul.append(li);
  }
  box.append(h, ul);
  if (params.has('retro')) {
    const home = document.createElement('a');
    home.href = './';
    home.textContent = "Aller à l'accueil";
    box.append(home);
  }
  app.replaceChildren(box);
});
