import '@fontsource-variable/inter/opsz.css';
import './style.css';
import { formatDate } from '../../retro/load';
import type { Chiffre, Evenement, Retro } from '../../retro/types';
import type { Mount } from '../registry';
import { el } from '../rpg/ui/dom';
import { chapitre, eclat, genre, moisEntier, rangees, type Chapitre } from './plan';

const COURTS = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

export const mount: Mount = (root, retro, menu) => keynote(root, retro, { menu }).fermer;

export interface Keynote {
  page: HTMLElement;
  /** Le mois affiché, de 0 à 11, ou -1. */
  mois(): number;
  /** Encadre ce qu'on modifie, et l'amène à l'écran s'il n'y est pas. */
  montrer(cible: string): void;
  fermer(): void;
}

/**
 * Construit la page. `edition` : l'aperçu de l'éditeur, sans animation ni raccourcis clavier, où tout se lit d'un coup.
 * Ce qui se modifie porte `data-cible` : « titre », « mois:3 », « evenement:<id> » ou « chiffre:0 ».
 */
export function keynote(root: HTMLElement, retro: Retro, { menu, edition = false }: { menu?: HTMLElement; edition?: boolean }): Keynote {
  const calm = edition || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stop = new AbortController(), { signal } = stop;
  const nom = (id: string) => retro.personnages.find((p) => p.id === id)?.nom ?? '';
  const chapters = retro.mois.map(chapitre).filter((c) => c.mois.evenements.length || c.mois.titre || c.mois.resume);

  // ——— Morceaux ———
  /** Taille d'un titre selon sa longueur : les plus courts prennent toute la largeur. */
  const taille = (s: string) => (s.length <= 12 ? 'xl' : s.length <= 26 ? 'l' : 'm');
  const quand = (e: Evenement) => [moisEntier(e) ? '' : formatDate(e), e.lieu].filter(Boolean).join(' · ');
  /** Le texte s'allume mot après mot pendant le défilement. */
  const mots = (text: string, from: number, to: number) => {
    const list = text.split(/\s+/);
    return el('p', { class: 'kn-mots' }, ...list.flatMap((w, i) => [
      el('span', { style: `--i:${(from + ((to - from) * i) / list.length).toFixed(3)}`, text: w }), ' ']));
  };
  const paroles = (e: Evenement) => e.paroles.map((p) => el('blockquote', {}, el('p', { text: `« ${p.dit} »` }), el('cite', { text: nom(p.qui) })));
  const photo = (p: Evenement['photos'][number], alt: string) => el('figure', {},
    el('img', { src: p.src, alt: p.legende || alt, decoding: 'async' }), p.legende ? el('figcaption', { text: p.legende }) : null);
  /** Deux temps dans un même écran qui reste en place : le premier s'efface, le second apparaît. */
  const temps = (props: Record<string, string>, a: Node[], b: Node[]) => el('section', { ...props, class: `kn-temps ${props.class}` },
    el('div', { class: 'kn-fixe' }, el('div', { class: 'kn-halo', 'aria-hidden': 'true' }), el('div', { class: 'kn-a' }, ...a), el('div', { class: 'kn-b' }, ...b)));

  // ——— Détail d'une tuile ———
  const sheet = el('dialog', { class: 'kn-detail', 'aria-label': 'Détail', onclick: (e) => { if (e.target === sheet) sheet.close(); } });
  const detail = (e: Evenement, mois: string) => {
    sheet.className = `kn-detail ${mois}`;
    sheet.replaceChildren(el('div', {},
      el('button', { type: 'button', class: 'kn-rond', 'aria-label': 'Fermer', text: '×', onclick: () => sheet.close() }),
      el('p', { class: 'kn-quand', text: quand(e) }), el('h3', { text: e.titre }), e.texte ? el('p', { text: e.texte }) : null,
      ...paroles(e), ...e.photos.map((p) => photo(p, e.titre))));
    sheet.showModal();
    sheet.scrollTop = 0;
  };

  // ——— Sections ———
  const fort = (e: Evenement, n: number) => el('section', { class: `kn-fort lum${n % 3}${e.photos.length ? ' photos' : ''}`, 'data-cible': `evenement:${e.id}` },
    el('div', { class: 'kn-halo', 'aria-hidden': 'true' }),
    el('div', { class: 'kn-texte' },
      quand(e) ? el('p', { class: 'kn-quand', text: quand(e) }) : null,
      el('h3', { class: `kn-titre ${taille(e.titre)}`, text: e.titre }),
      e.texte ? el('p', { class: 'kn-corps', text: e.texte }) : null, ...paroles(e)),
    e.photos.length ? el('div', { class: `kn-photos${e.photos.length > 2 ? ' beaucoup' : ''}` }, ...e.photos.map((p) => photo(p, e.titre))) : null);

  const tuile = (e: Evenement, vive: boolean, mois: string) => el('article', { class: `kn-tuile${vive ? ' vive' : ''}${e.photos.length ? ' image' : ''}`, 'data-cible': `evenement:${e.id}`, style: `--poids:${poids(e.titre.length * 2 + e.texte.length, 130)}` },
    e.photos.length ? el('img', { src: e.photos[0].src, alt: e.photos[0].legende, decoding: 'async' }) : null,
    el('div', {}, quand(e) ? el('p', { class: 'kn-quand', text: quand(e) }) : null, el('h3', { text: e.titre }), e.texte ? el('p', { text: e.texte }) : null),
    e.photos.length || e.paroles.length ? el('button', { type: 'button', class: 'kn-rond', 'aria-label': `En voir plus : ${e.titre}`, text: '+', onclick: () => detail(e, mois) }) : null);
  const poids = (n: number, usual: number) => Math.min(2.4, Math.max(1, n / usual)).toFixed(2);
  const grille = (title: string, lines: HTMLElement[][]) => el('section', { class: 'kn-grille' },
    el('h3', { class: 'kn-aussi', text: title }), ...lines.map((l) => el('div', { class: `kn-rangee${lines.length > 1 ? '' : ' seule'}` }, ...l)));

  let shown = 0;
  const mois = ({ mois: m, forts, reste }: Chapitre) => {
    const color = `m${m.index + 1}`, top = reste.length > 2 ? [...reste].sort((a, b) => eclat(b) - eclat(a))[0] : null;
    return el('div', { class: `kn-mois ${color}`, id: `mois-${m.index + 1}` },
      temps({ class: 'kn-chapitre', 'data-cible': `mois:${m.index + 1}` },
        [el('h2', { class: 'kn-geant', text: m.nom })],
        [m.titre ? el('p', { class: `kn-titre ${taille(m.titre)}`, text: m.titre }) : el('p', { class: 'kn-titre xl', text: m.nom }), ...(m.resume ? [mots(m.resume, 0.55, 0.85)] : [])]),
      ...forts.map((e) => fort(e, shown++)),
      reste.length ? grille(`Et aussi, en ${m.nom.toLowerCase()}.`, rangees(reste).map((l) => l.map((e) => tuile(e, e === top, color)))) : null);
  };

  const nombre = (c: Chiffre) => el('article', { class: 'kn-tuile chiffre', 'data-cible': `chiffre:${retro.chiffres.indexOf(c)}`, style: `--poids:${poids(c.legende.length, 90)}` },
    el('p', { class: 'kn-valeur', text: c.valeur }), el('p', { text: c.legende }));
  const nombres = retro.chiffres.filter((c) => genre(c) === 'nombre'), autres = retro.chiffres.filter((c) => genre(c) !== 'nombre');
  const bilan = retro.chiffres.length ? el('div', { class: 'kn-mois m12', id: 'bilan' },
    nombres.length ? grille("L'année en chiffres.", rangees(nombres).map((l) => l.map(nombre))) : null,
    ...autres.map((c, i) => {
      const quote = genre(c) === 'citation';
      return el('section', { class: `kn-fort lum${i % 3}${quote ? ' citation' : ''}`, 'data-cible': `chiffre:${retro.chiffres.indexOf(c)}` }, el('div', { class: 'kn-halo', 'aria-hidden': 'true' }),
        el('div', { class: 'kn-texte' }, ...(quote
          ? [el('blockquote', {}, el('p', { class: c.legende.length > 180 ? 'long' : '', text: c.legende }), el('cite', { text: c.valeur }))]
          : [el('h3', { class: `kn-titre ${taille(c.valeur)}`, text: c.valeur }), el('p', { class: 'kn-corps', text: c.legende })])));
    })) : null;

  const n = retro.evenements.length, withEvents = retro.mois.filter((m) => m.evenements.length).length;
  const main = el('main', {},
    temps({ class: 'kn-ouverture', id: 'debut', 'data-cible': 'titre' },
      [el('p', { class: 'kn-annee', text: String(retro.annee), 'aria-hidden': 'true' }),
        el('h1', {}, el('span', { text: retro.titre }), el('span', { class: 'kn-cache', text: ` ${retro.annee}` })), retro.sousTitre ? el('p', { class: 'kn-corps', text: retro.sousTitre }) : null].filter((x) => x !== null),
      [el('p', { class: 'kn-titre l' }, `${withEvents} mois.`, el('br'), `${n} ${n > 1 ? 'événements' : 'événement'}.`)]),
    ...chapters.map(mois), bilan,
    el('section', { class: 'kn-fort kn-fin m12', 'data-cible': 'titre' }, el('div', { class: 'kn-halo', 'aria-hidden': 'true' }),
      el('div', { class: 'kn-texte' }, el('p', { class: 'kn-geant', text: String(retro.annee) }), el('p', { class: 'kn-corps', text: `C'était ${retro.titre}.` }),
        el('div', { class: 'kn-liens' }, el('button', { type: 'button', class: 'kn-pilule', text: 'Revoir', onclick: () => glide(0) }),
          el('a', { class: 'kn-lien', href: `?mode=rpg&retro=${retro.id}`, text: "Jouer l'aventure" })))));

  const links = [...chapters.map((c) => [`mois-${c.mois.index + 1}`, COURTS[c.mois.index], c.mois.nom]), ...(bilan ? [['bilan', 'Bilan', 'Bilan']] : [])]
    .map(([id, text, label]) => el('a', { href: `#${id}`, text, 'aria-label': label, onclick: (e) => { e.preventDefault(); glide(topOf(main.querySelector<HTMLElement>(`#${id}`)!)); } }));
  const months = el('div', { class: 'kn-nav-mois' }, ...links);
  const nav = el('nav', { class: 'kn-nav', 'aria-label': 'Mois' },
    el('a', { class: 'kn-nav-titre', href: '#debut', text: retro.titre, onclick: (e) => { e.preventDefault(); glide(0); } }), months,
    ...(edition ? [] : [el('button', { type: 'button', class: 'kn-pilule', text: 'Présenter', title: 'Plein écran. Flèches ou télécommande pour avancer, Échap pour sortir.', onclick: () => void present() })]), ...(menu ? [menu] : []));
  const page = el('div', { class: `kn${calm ? ' calme' : ''}${edition ? ' edition' : ''}`, tabindex: '-1' }, nav, main, sheet);
  root.append(page);

  // ——— Mesures ———
  const sections = [...main.querySelectorAll<HTMLElement>('section')];
  const topOf = (e: HTMLElement) => e.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop;
  let boxes: { top: number; h: number }[] = [], stops: number[] = [], vh = 0;
  /** La section affichée à cette hauteur. */
  const boxAt = (y: number) => boxes.filter((b) => b.top <= y).length - 1;
  const measure = () => {
    // Le plein écran change toutes les hauteurs : on garde l'endroit où on en était.
    const y = target ?? page.scrollTop, at = boxAt(y + 1), old = boxes[at], frac = old ? (y - old.top) / old.h : 0;
    vh = page.clientHeight;
    boxes = sections.map((s) => ({ top: Math.round(topOf(s)), h: s.offsetHeight }));
    stops = boxes.flatMap(({ top, h }, i) => {
      const end = top + h - vh;
      if (h <= vh + 8) return [top];
      if (sections[i].classList.contains('kn-temps') && !calm) return [top, end];
      const list = [];
      for (let p = top; p < end - 8; p += vh * 0.8) list.push(Math.round(p));
      return [...list, end];
    });
    if (at >= 0) { halt(); page.scrollTop = boxes[at].top + frac * boxes[at].h; }
    if (presenting) page.scrollTop = nearest();
    paint();
  };
  const nearest = () => stops.reduce((a, b) => (Math.abs(b - page.scrollTop) < Math.abs(a - page.scrollTop) ? b : a), 0);

  // ——— Défilement ———
  let target: number | null = null, raf = 0;
  const halt = () => { cancelAnimationFrame(raf); target = null; };
  const glide = (to: number) => {
    halt();
    const from = page.scrollTop, dist = Math.min(to, page.scrollHeight - vh) - from;
    if (calm || !dist) { page.scrollTop = to; return; }
    // Un grand saut (retour au début, choix d'un mois) ne doit pas faire défiler toute l'année.
    if (Math.abs(dist) > vh * 4) { page.scrollTop = to; page.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' }); return; }
    target = to;
    const ms = 700 + Math.min(500, (Math.abs(dist) / vh) * 250);
    let t0 = 0;
    const tick = (t: number) => {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / ms), eased = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      page.scrollTop = from + dist * eased;
      if (k < 1) raf = requestAnimationFrame(tick); else target = null;
    };
    raf = requestAnimationFrame(tick);
  };
  const step = (dir: 1 | -1) => {
    const y = target ?? page.scrollTop, to = dir > 0 ? stops.find((s) => s > y + 4) : [...stops].reverse().find((s) => s < y - 4);
    if (to !== undefined) glide(to);
  };

  let current = '';
  const paint = () => {
    const y = page.scrollTop;
    boxes.forEach(({ top, h }, i) => {
      if (top > y + vh || top + h < y) return;
      const s = sections[i];
      if (h > vh + 8 && s.classList.contains('kn-temps')) s.style.setProperty('--p', Math.min(1, Math.max(0, (y - top) / (h - vh))).toFixed(4));
      if (top < y + vh * 0.75) s.classList.add('vu');
    });
    const i = boxAt(y + vh / 2), id = sections[i]?.closest('.kn-mois')?.id ?? '';
    if (id === current) return;
    current = id;
    for (const a of links) {
      const on = a.getAttribute('href') === `#${id}`;
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      if (on) months.scrollTo({ left: a.offsetLeft - months.clientWidth / 2 + a.offsetWidth / 2, behavior: calm ? 'auto' : 'smooth' });
    }
  };
  page.addEventListener('scroll', paint, { passive: true });
  for (const type of ['wheel', 'touchstart', 'pointerdown'] as const) page.addEventListener(type, halt, { passive: true });

  // ——— Présentation ———
  let presenting = false, idle = 0;
  const wake = () => {
    page.classList.remove('immobile');
    clearTimeout(idle);
    if (presenting) idle = window.setTimeout(() => page.classList.add('immobile'), 1800);
  };
  const setPresenting = (on: boolean) => { presenting = on; page.classList.toggle('presente', on); wake(); measure(); page.focus({ preventScroll: true }); };
  const present = async () => {
    setPresenting(true);
    // Refusé par certains navigateurs (iPhone) : la présentation marche quand même, dans la fenêtre.
    await document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const leave = () => { if (document.fullscreenElement) void document.exitFullscreen(); if (presenting) setPresenting(false); };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && presenting) setPresenting(false); }, { signal });
  page.addEventListener('pointermove', wake, { passive: true });
  if (!edition) window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || sheet.open) return;
    const onControl = (e.target as HTMLElement).closest?.('a, button');
    let dir: 1 | -1 | 0 = 0;
    if (['ArrowRight', 'PageDown'].includes(e.key)) dir = 1;
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) dir = -1;
    // Hors présentation, ces touches gardent leur défilement habituel.
    else if (presenting && (e.key === 'ArrowDown' || (!onControl && (e.key === 'Enter' || (e.key === ' ' && !e.shiftKey))))) dir = 1;
    else if (presenting && (e.key === 'ArrowUp' || (!onControl && e.key === ' '))) dir = -1;
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); glide(e.key === 'Home' ? 0 : stops[stops.length - 1]); return; }
    else if (e.key === 'Escape' && presenting) { leave(); return; }
    else if (e.key.toLowerCase() === 'f' && !e.repeat) { if (presenting) leave(); else void present(); return; }
    if (!dir) return;
    e.preventDefault();
    step(dir);
  }, { signal });

  const watcher = new ResizeObserver(measure);
  watcher.observe(page);
  watcher.observe(main);
  measure();
  if (!edition) page.focus({ preventScroll: true });

  return {
    page,
    mois: () => (current.startsWith('mois-') ? Number(current.slice(5)) - 1 : -1),
    montrer(cible) {
      for (const e of main.querySelectorAll('.choisi')) e.classList.remove('choisi');
      const found = [...main.querySelectorAll<HTMLElement>('[data-cible]')].filter((e) => e.dataset.cible === cible);
      for (const e of found) e.classList.add('choisi');
      const y = page.scrollTop, seen = (e: HTMLElement) => { const t = topOf(e); return t < y + vh * 0.7 && t + e.offsetHeight > y + vh * 0.3; };
      if (!found.length || found.some(seen)) return;
      const top = topOf(found[0].closest('section')!), own = topOf(found[0]);
      page.scrollTop = own + found[0].offsetHeight > top + vh ? own - vh / 3 : top;
    },
    fermer() {
      stop.abort();
      watcher.disconnect();
      halt();
      clearTimeout(idle);
      root.replaceChildren();
    },
  };
}
