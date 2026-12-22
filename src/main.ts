import './base.css';
import { DEFAULT_RETRO } from './config';
import { modeMenu } from './modes/menu';
import { MODES } from './modes/registry';
import { loadRetro, PERSO, RetroError } from './retro/load';
import { loadPerso, openPhotos } from './retro/perso';

const app = document.getElementById('app')!;
const params = new URLSearchParams(location.search);

async function start() {
  const id = params.get('retro') ?? DEFAULT_RETRO;
  await openPhotos();
  const retro = id === PERSO ? loadPerso() : await loadRetro(id);
  // Sans mode dans l'adresse : la page d'accueil, où on le choisit.
  const mode = MODES.find((m) => m.id === params.get('mode'));
  document.title = `${retro.titre} ${retro.annee}`;
  if (!mode) {
    const { mount } = await import('./accueil');
    app.replaceChildren();
    mount(app, retro);
    return;
  }
  const { mount } = await mode.load();
  app.replaceChildren();
  mount(app, retro, modeMenu(mode.id, retro.id));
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
