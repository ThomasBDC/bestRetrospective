import './base.css';
import { DEFAULT_MODE, DEFAULT_RETRO } from './config';
import { MODES } from './modes/registry';
import { loadRetro, RetroError } from './retro/load';

const app = document.getElementById('app')!;
const params = new URLSearchParams(location.search);

async function start() {
  const retro = await loadRetro(params.get('retro') ?? DEFAULT_RETRO);
  const wanted = params.get('mode') ?? DEFAULT_MODE;
  const mode = MODES.find((m) => m.id === wanted) ?? MODES[0];
  document.title = `${retro.titre} ${retro.annee}`;
  const { mount } = await mode.load();
  app.replaceChildren();
  mount(app, retro);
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
  app.replaceChildren(box);
});
