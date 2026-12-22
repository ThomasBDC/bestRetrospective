import '@fontsource/jersey-15/400.css';
import './style.css';
import { formatDate, PERSO, RetroError } from '../../retro/load';
import { importFile, pickFile, readPerso } from '../../retro/perso';
import type { Evenement, Personnage } from '../../retro/types';
import type { Mount } from '../registry';
import { createAudio } from './audio';
import { createInput } from './input';
import { createGround } from './render/ground';
import { buildCharacter, DEFAULT_HEROES, type CharSprites, type Dir } from './render/people';
import { createThumbs, layOut, type Item } from './render/scene';
import { createSprites } from './render/sprites';
import { createFireworks, createWeather } from './render/weather';
import { el } from './ui/dom';
import { openNotebook } from './ui/notebook';
import { openViewer, type Page, type Slide } from './ui/viewer';
import { FLAVOR } from './world/catalog';
import { buildWorld, findPath, H, landingTile, reachableTiles, TILE, W, zoneAt, type Thing, type Tile } from './world/world';

const STEP: Record<Dir, Tile> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const PW = W * TILE, PH = H * TILE;

export const mount: Mount = (root, retro) => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const world = buildWorld(retro);
  const { spriteFor } = createSprites();
  const heroes = retro.personnages.length ? retro.personnages : DEFAULT_HEROES;
  const looks = new Map<Personnage, CharSprites>([...heroes, ...retro.personnages].map((p) => [p, buildCharacter(p)]));

  // ——— Sauvegarde ———
  const saveKey = `retro:${retro.id}`;
  const saved = readSave(saveKey);
  const found = new Set((saved.found ?? []).filter((id) => retro.evenements.some((e) => e.id === id)));
  const audio = createAudio(saved.muted ?? false);
  let hero = Math.max(0, heroes.findIndex((h) => h.id === saved.hero));
  const save = () => {
    try {
      localStorage.setItem(saveKey, JSON.stringify({ found: [...found], hero: heroes[hero].id, muted: audio.muted, at: started ? { x: me.x, y: me.y } : saved.at }));
    } catch { /* navigation privée : la partie n'est simplement pas gardée */ }
  };

  // ——— Éléments dessinés, triés du fond vers l'avant ———
  const items = layOut(world, retro, spriteFor, looks), thumb = createThumbs();
  const { canvas: ground, update } = createGround();
  update(world);
  const overview = document.createElement('canvas');
  overview.width = PW / 2; overview.height = PH / 2;
  {
    const g = overview.getContext('2d')!;
    g.scale(0.5, 0.5);
    g.drawImage(ground, 0, 0);
    for (const it of items) if (it.sprite) g.drawImage(it.sprite.frames[0], it.x, it.y);
  }
  // Reflets animés, sur les tuiles d'eau.
  const ripples: Tile[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (world.mat[y * W + x] === 3 && (x * 7 + y * 13) % 5 < 2) ripples.push({ x: x * TILE, y: y * TILE });

  // ——— Interface ———
  const canvas = el('canvas', { class: 'world', 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d')!;
  const plate = el('div', { class: 'plate' }), tally = el('span', { class: 'tally' });
  const banner = el('div', { class: 'banner', 'aria-live': 'polite' });
  const label = el('button', { class: 'label', type: 'button', tabindex: '-1', onclick: () => interact() });
  const mute = el('button', { class: 'key', type: 'button', onclick: () => { audio.muted = !audio.muted; paintMute(); save(); audio.play('open'); } });
  const paintMute = () => { mute.textContent = audio.muted ? 'Son coupé' : 'Son activé'; mute.setAttribute('aria-pressed', String(!audio.muted)); };
  paintMute();
  const input = createInput({ action: () => interact(), menu: () => notebook(), enabled: () => started && !modal && !held });
  const action = el('button', { class: 'touch-a', type: 'button', 'aria-label': 'Examiner', text: 'A', onclick: () => interact() });
  const hud = el('div', { class: 'hud' },
    el('div', { class: 'status' }, plate, tally),
    el('div', { class: 'tools' }, mute, el('button', { class: 'key', type: 'button', text: 'Carnet', 'aria-keyshortcuts': 'C', onclick: () => notebook() })));
  const game = el('div', { class: 'rpg' }, canvas, label, hud, banner, input.pad, action);
  root.append(game);

  // ——— État ———
  const me = { x: world.spawns[0].x, y: world.spawns[0].y, dir: 'down' as Dir, from: { ...world.spawns[0] }, t: 1, walked: 0 };
  const canResume = saved.at && saved.at.x > 0 && saved.at.x < W && saved.at.y > 0 && saved.at.y < H && !world.solid[saved.at.y * W + saved.at.x];
  if (canResume) { Object.assign(me, saved.at); me.from = { ...saved.at! }; }
  let started = false, modal = 0, zone = -1, trail: Tile[] = [], then: Thing | null = null, target: Thing | null = null;
  let bumpAt = 0, clock = 0, iris = 1, irisTo = 1, irisDone: (() => void) | null = null, allSeen = found.size === retro.evenements.length;
  /** Personnage tenu à la souris ou au doigt : sa position dans le monde, et celle du pointeur à l'écran. */
  let held: { x: number; y: number; id: number; cx: number; cy: number } | null = null;
  /** Personnage lâché, le temps de retomber. */
  let fall: { x: number; y: number; t: number } | null = null;
  let dust = -1;
  /** Écart de la caméra avec sa place normale, résorbé peu à peu après un déplacement à la main. */
  let drift: Tile | null = null, recenter = false;
  const allowed = reachableTiles(world);
  const weather = createWeather(calm), fireworks = createFireworks();

  const paintTally = () => { tally.textContent = `${found.size} / ${retro.evenements.length} souvenirs`; };
  paintTally();

  const view = (page: Page) => {
    modal++;
    input.clear();
    audio.play('open');
    game.classList.add('busy');
    openViewer(game, { ...page, onClose: () => { modal--; if (!modal) game.classList.remove('busy'); page.onClose?.(); } }, audio, calm);
  };
  const showEvent = (e: Evenement, onClose?: () => void) => {
    const fresh = !found.has(e.id);
    const texte = e.texte || e.photos[0]?.legende || e.titre;
    const slides: Slide[] = e.photos.length ? e.photos.map((photo) => ({ photo, texte })) : [{ texte }];
    view({
      titre: e.titre, detail: [formatDate(e), e.lieu].filter(Boolean).join(', '), slides,
      onClose: () => {
        if (fresh) {
          found.add(e.id);
          paintTally();
          save();
          audio.play('found');
          if (!allSeen && found.size === retro.evenements.length) {
            allSeen = true;
            announce('Tous les souvenirs retrouvés !', 'Rendez-vous à la grande horloge de décembre.');
            audio.play('all');
          }
        }
        onClose?.();
      },
    });
  };
  const showMonth = (m: number) => {
    const month = retro.mois[m], n = month.evenements.length;
    view({
      titre: month.nom, detail: month.titre,
      slides: [{ texte: [month.resume, n === 0 ? 'Aucun souvenir ici.' : n === 1 ? 'Un souvenir à trouver ici.' : `${n} souvenirs à trouver ici.`].filter(Boolean).join(' ') }],
      extra: n ? { label: 'Voir la liste', run: () => notebook(m) } : undefined,
    });
  };
  const showSummary = () => {
    const photos = retro.evenements.reduce((s, e) => s + e.photos.length, 0);
    const best = retro.mois.reduce((a, b) => (b.evenements.length > a.evenements.length ? b : a));
    const slides: Slide[] = [{ chiffre: String(retro.annee), texte: `${retro.titre}, en quelques chiffres.` }];
    if (retro.evenements.length) slides.push({ chiffre: String(retro.evenements.length), texte: `souvenirs notés cette année${photos ? `, et ${photos} photos pour le prouver` : ''}.` });
    if (best.evenements.length > 2) slides.push({ chiffre: best.nom, texte: `le mois le plus rempli, avec ${best.evenements.length} souvenirs.` });
    slides.push(...retro.chiffres.map((c) => ({ chiffre: c.valeur, texte: c.legende })));
    if (!calm) fireworks.start(clock, 600);
    view({ titre: 'Le bilan', detail: 'Au pied de la grande horloge', slides, onClose: () => fireworks.start(clock, calm ? 0 : 6) });
  };
  const notebook = (month = zone) => {
    if (!started || modal) return;
    modal++;
    input.clear();
    game.classList.add('busy');
    audio.play('open');
    let close = () => {};
    const open = (m: number) => {
      close = openNotebook(game, {
        retro, map: overview, month: m, found, here: { x: (me.x + 0.5) / W, y: (me.y + 0.5) / H },
        onGo: warp,
        // On referme et rouvre le carnet pour mettre à jour les souvenirs vus.
        onEvent: (e) => showEvent(e, () => { reopening = true; close(); reopening = false; open(e.mois); }),
        onClose: () => { if (reopening) return; modal--; if (!modal) game.classList.remove('busy'); },
      });
    };
    let reopening = false;
    open(month);
  };
  const warp = (m: number) => transition(() => {
    const s = world.spawns[m];
    Object.assign(me, { x: s.x, y: s.y, from: { ...s }, t: 1, dir: 'down' });
    trail = []; then = null; drift = null;
    weather.step(0, m, true);
    save();
  });
  const transition = (middle: () => void) => {
    audio.play('warp');
    if (calm) return middle();
    modal++;
    irisTo = 0;
    irisDone = () => { middle(); irisTo = 1; irisDone = () => { modal--; }; };
  };
  const announce = (big: string, small: string) => {
    banner.replaceChildren(el('strong', { text: big }), ...(small ? [el('span', { text: small })] : []));
    banner.classList.remove('show');
    void banner.offsetWidth;
    banner.classList.add('show');
  };

  // ——— Interactions ———
  const thingAt = (x: number, y: number): Thing | null => {
    const i = x < 0 || y < 0 || x >= W || y >= H ? -1 : world.thingAt[y * W + x];
    return i < 0 ? null : world.things[i];
  };
  /** L'élément devant soi, sinon celui qu'on touche. */
  const facing = (): Thing | null => {
    const f = STEP[me.dir];
    return thingAt(me.x + f.x, me.y + f.y) ?? (['up', 'left', 'right', 'down'] as Dir[]).map((d) => thingAt(me.x + STEP[d].x, me.y + STEP[d].y)).find(Boolean) ?? null;
  };
  const nameOf = (t: Thing): string => {
    if (t.role === 'event') return retro.evenements[t.event!].titre;
    if (t.role === 'npc') return speaker(t).nom;
    return t.role === 'sign' ? retro.mois[t.zone].nom : t.role === 'summary' ? 'Le bilan' : 'Examiner';
  };
  const speaker = (t: Thing) => retro.personnages.find((p) => p.id === retro.evenements[t.event!].paroles[t.parole!].qui)!;
  const interact = (t: Thing | null = facing()) => {
    if (!t || modal || !started || held || fall) return;
    // On se tourne vers ce qu'on examine.
    if (me.y >= t.y + t.h) me.dir = 'up';
    else if (me.y < t.y) me.dir = 'down';
    else me.dir = me.x < t.x ? 'right' : 'left';
    if (t.role === 'event') showEvent(retro.evenements[t.event!]);
    else if (t.role === 'npc') view({ titre: speaker(t).nom, slides: [{ texte: retro.evenements[t.event!].paroles[t.parole!].dit }] });
    else if (t.role === 'sign') showMonth(t.zone);
    else if (t.role === 'summary') showSummary();
    else view({ titre: 'Tu regardes de plus près', slides: FLAVOR[t.kind].map((texte) => ({ texte })) });
  };

  // Clic ou toucher : on marche jusqu'à l'endroit, ou jusqu'à l'objet pour l'examiner.
  const toWorld = (cx: number, cy: number) => {
    const b = canvas.getBoundingClientRect();
    return { x: cam.x + ((cx - b.left) / b.width) * vw, y: cam.y + ((cy - b.top) / b.height) * vh };
  };
  const myPixel = () => ({ x: (me.from.x + (me.x - me.from.x) * me.t) * TILE, y: (me.from.y + (me.y - me.from.y) * me.t) * TILE });

  // ——— Attraper le personnage et le poser ailleurs ———
  const overMe = (e: PointerEvent) => {
    if (!started || modal || held || fall) return false;
    const p = toWorld(e.clientX, e.clientY), m = myPixel(), css = vw / canvas.clientWidth;
    // Zone de prise confortable, même quand le personnage est tout petit.
    const reach = (e.pointerType === 'touch' ? 22 : 12) * css;
    return Math.abs(p.x - m.x - 8) <= Math.max(8, reach) && Math.abs(p.y - m.y - 4) <= Math.max(11, reach);
  };
  /** Pointeur posé sur le personnage : simple clic, ou début de prise ? */
  let grip: { id: number; x: number; y: number; cx: number; cy: number; timer: number } | null = null;
  const loosen = () => { if (grip) clearTimeout(grip.timer); grip = null; };
  const grab = () => {
    if (!grip) return;
    const { id, cx, cy } = grip;
    loosen();
    if (modal) return;
    trail = []; then = null; tap = null; drift = null;
    held = { ...myPixel(), id, cx, cy };
    input.clear();
    canvas.style.cursor = 'grabbing';
    audio.play('grab');
  };
  const underFeet = (p: Tile) => landingTile(allowed, Math.floor((p.x + 8) / TILE), Math.floor((p.y + 12) / TILE));
  const letGo = () => {
    if (!held) return;
    const spot = underFeet(held);
    fall = { x: held.x, y: held.y, t: 0 };
    held = null;
    Object.assign(me, { ...spot, from: { ...spot }, t: 1, walked: 0, dir: 'down' });
    recenter = true;
    canvas.style.cursor = '';
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !overMe(e)) return;
    canvas.setPointerCapture(e.pointerId);
    loosen();
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, timer: window.setTimeout(grab, 160) };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (grip?.id === e.pointerId) {
      grip.cx = e.clientX; grip.cy = e.clientY;
      if (Math.hypot(grip.cx - grip.x, grip.cy - grip.y) > 5) grab();
    }
    if (held?.id === e.pointerId) { held.cx = e.clientX; held.cy = e.clientY; }
    else if (!held && e.pointerType === 'mouse') canvas.style.cursor = overMe(e) ? 'grab' : '';
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(type, (e) => {
      if (held?.id === e.pointerId) letGo();
      else if (grip?.id === e.pointerId) {
        loosen();
        // Simple clic sur soi : il compte comme un clic à cet endroit. Au doigt, `lift` s'en charge.
        if (type === 'pointerup' && e.pointerType !== 'touch') walkTo(e);
      }
    });
  }

  const walkTo = (e: PointerEvent) => {
    if (!started || modal || fall) return;
    const { x: wx, y: wy } = toWorld(e.clientX, e.clientY);
    const hit = [...items].reverse().find((i) => i.thing.role && wx >= i.x && wx < i.x + i.w && wy >= i.y && wy < i.y + i.h)?.thing ?? null;
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    if (!hit && (tx < 0 || ty < 0 || tx >= W || ty >= H || world.solid[ty * W + tx])) return;
    // La face avant d'abord : on voit mieux l'objet.
    const front = (x: number, y: number) => !!hit && y === hit.y + hit.h && x >= hit.x && x < hit.x + hit.w;
    const beside = (x: number, y: number) => !!hit && ((y === hit.y - 1 || y === hit.y + hit.h) ? x >= hit.x && x < hit.x + hit.w : y >= hit.y && y < hit.y + hit.h && (x === hit.x - 1 || x === hit.x + hit.w));
    const path = hit ? findPath(world, me, front) ?? findPath(world, me, beside) : findPath(world, me, (x, y) => x === tx && y === ty);
    if (!path) return;
    trail = path;
    then = hit;
    if (!path.length && hit) { then = null; interact(hit); }
  };

  // Au doigt, on attend le relâchement : un premier doigt posé peut être le début d'un pincement.
  const fingers = new Map<number, { x: number; y: number }>();
  let tap: { x: number; y: number } | null = null, pinch: { gap: number; scale: number } | null = null;
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)); };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') { if (!grip && !held && e.button === 0) walkTo(e); return; }
    if (e.isPrimary) { fingers.clear(); pinch = null; }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tap = fingers.size === 1 ? { x: e.clientX, y: e.clientY } : null;
    // Un deuxième doigt : c'était un pincement, pas une prise.
    if (fingers.size === 2) { loosen(); letGo(); }
    if (fingers.size === 2 && started && !modal) pinch = { gap: gap(), scale };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 14) tap = null;
    if (pinch && fingers.size === 2) zoom = clampZoom((pinch.scale * gap()) / pinch.gap - base);
  });
  const lift = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    if (pinch) {
      // On finit sur un palier entier, où les pixels sont nets.
      pinch = null;
      zoom = clampZoom(Math.round(zoom));
    } else if (tap && e.type === 'pointerup') walkTo(e);
    tap = null;
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  // ——— Écran titre ———
  const portraits = heroes.map((h, i) => {
    const c = el('canvas', { width: 16, height: 22, 'aria-hidden': 'true' });
    c.getContext('2d')!.drawImage(looks.get(h)!.down[0], 0, 0);
    return el('button', { type: 'button', class: 'hero', 'aria-pressed': String(i === hero), onclick: () => { hero = i; portraits.forEach((p, j) => p.setAttribute('aria-pressed', String(j === i))); audio.play('blip'); } }, c, el('span', { text: h.nom }));
  });
  const begin = () => {
    title.remove();
    transition(() => { started = true; zone = -1; game.classList.add('playing'); });
    if (calm) started = true;
  };
  const start = el('button', { type: 'button', class: 'start', text: canResume ? 'Reprendre' : 'Commencer', onclick: begin });
  const problem = el('p', { class: 'help', role: 'alert', hidden: true });
  const importRetro = async () => {
    const file = await pickFile();
    if (!file) return;
    problem.hidden = true;
    try {
      const got = await importFile(file);
      if (got === 'importee') location.href = `?retro=${PERSO}`;
      else if (got !== 'annule') throw new RetroError("Ce fichier ne contient qu'une carte. Ouvre « Modifier » pour l'importer.");
    } catch (e) {
      problem.textContent = e instanceof RetroError ? [e.message, ...e.details.slice(0, 3)].join(' ') : `Le fichier n'a pas pu être importé : ${(e as Error).message}.`;
      problem.hidden = false;
    }
  };
  const mine = retro.id === PERSO;
  const title = el('div', { class: 'title' },
    el('h1', {}, el('span', { text: retro.titre }), ' ', el('em', { text: String(retro.annee) })),
    retro.sousTitre ? el('p', { class: 'subtitle', text: retro.sousTitre }) : null,
    el('div', { class: 'heroes', role: 'group', 'aria-label': 'Choisis ton personnage' }, ...portraits),
    start,
    el('p', { class: 'help keyboard' , text: 'Flèches ou ZQSD pour marcher, Maj pour courir, Entrée pour regarder, C pour le carnet, molette pour zoomer.' }),
    el('p', { class: 'help touch', text: "Touche l'endroit où aller, ou utilise la croix. A pour regarder, pince pour zoomer." }),
    el('div', { class: 'title-tools' },
      el('a', { class: 'key', href: `?mode=keynote&retro=${retro.id}`, text: 'Voir la keynote' }),
      el('a', { class: 'key', href: `?mode=editeur&retro=${retro.id}`, text: 'Modifier' }),
      el('button', { type: 'button', class: 'key', text: 'Importer un fichier', onclick: () => void importRetro() }),
      mine ? el('a', { class: 'key', href: './', text: 'Voir celle du site' }) : readPerso() ? el('a', { class: 'key', href: `?retro=${PERSO}`, text: 'Ouvrir la mienne' }) : null),
    problem);
  game.append(title);
  start.focus({ preventScroll: true });

  // ——— Boucle ———
  /** Pixels d'écran par pixel de dessin. `base` cadre le jeu, `zoom` est le décalage choisi à la molette ou en pinçant. */
  let scale = 0, base = 1, zoom = 0, vw = 0, vh = 0;
  const clampZoom = (z: number) => Math.max(1 - base, Math.min(2, z));
  const wantedScale = () => Math.max(1, base + zoom);
  const cam = { x: 0, y: 0 };
  const resize = () => {
    const dpr = devicePixelRatio || 1;
    canvas.width = Math.round(game.clientWidth * dpr);
    canvas.height = Math.round(game.clientHeight * dpr);
    // Environ 12 tuiles de large sur téléphone, 13 de haut sur ordinateur.
    base = Math.max(1, Math.round(Math.min(canvas.width / (12 * TILE), canvas.height / (13 * TILE))));
    zoom = Math.max(1 - base, zoom);
    setScale(wantedScale());
  };
  const setScale = (s: number) => { scale = s; vw = canvas.width / s; vh = canvas.height / s; };
  // Molette : un cran par palier entier, pour que les pixels restent nets à l'arrivée.
  let wheel = 0;
  game.addEventListener('wheel', (e) => {
    if (!started || modal) return;
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 8 : 1);
    if (Math.sign(delta) !== Math.sign(wheel)) wheel = 0;
    wheel += delta;
    if (Math.abs(wheel) < 80) return;
    zoom = clampZoom(zoom - Math.sign(wheel));
    wheel = 0;
  }, { passive: false });
  const watcher = new ResizeObserver(resize);
  watcher.observe(game);
  resize();

  const walk = (dt: number) => {
    if (me.t < 1) {
      const speed = input.running() || trail.length > 6 ? 10.5 : 6.2;
      me.t += dt * speed;
      me.walked += dt * speed;
      if (me.t < 1) return;
    }
    const extra = Math.max(0, me.t - 1);
    me.from = { x: me.x, y: me.y };
    me.t = 1;
    if (modal || !started || held || fall) return;
    let d = input.dir();
    if (d) { trail = []; then = null; }
    else if (trail.length) {
      const n = trail.shift()!;
      d = n.x > me.x ? 'right' : n.x < me.x ? 'left' : n.y > me.y ? 'down' : 'up';
    } else if (then) { const t = then; then = null; return interact(t); }
    if (!d) { me.walked = 0; return; }
    me.dir = d;
    const x = me.x + STEP[d].x, y = me.y + STEP[d].y;
    if (x < 0 || y < 0 || x >= W || y >= H || world.solid[y * W + x]) {
      if (clock - bumpAt > 0.45) { bumpAt = clock; audio.play('bump'); }
      me.walked = 0;
      return;
    }
    me.x = x; me.y = y; me.t = Math.min(0.99, extra);
  };

  const enterZone = () => {
    const z = zoneAt(me.x, me.y);
    if (z === zone || !started) return;
    zone = z;
    const m = retro.mois[z];
    plate.textContent = m.nom;
    game.style.setProperty('--accent', ACCENTS[z]);
    announce(m.nom, m.titre);
    save();
  };

  let last = performance.now(), raf = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    // Le premier horodatage peut précéder légèrement `last`.
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    clock += dt;
    walk(dt);
    enterZone();
    const goalScale = wantedScale();
    if (scale !== goalScale) {
      const next = scale + (goalScale - scale) * Math.min(1, dt * 12);
      setScale(calm || Math.abs(goalScale - next) < 0.02 ? goalScale : next);
    }
    // Vue de loin, on voit plusieurs saisons : la lumière du mois en cours s'efface.
    const closeness = Math.min(1, scale / base);

    // Caméra : suit le joueur, ou parcourt l'année derrière l'écran titre.
    if (held && modal) letGo();
    let { x: px, y: py } = myPixel();
    let lit = zone;
    if (!started) {
      const p = calm ? 20 : (clock * 2.2) % (world.route.length - 1), i = Math.floor(p), a = world.route[i], b = world.route[i + 1], k = p - i;
      const goalX = (a.x + (b.x - a.x) * k) * TILE, goalY = (a.y + (b.y - a.y) * k) * TILE;
      px = goalX; py = goalY;
      lit = zoneAt(a.x, a.y);
    }
    const snap = (v: number) => Math.round(v * scale) / scale;
    const fit = (v: number, size: number, max: number) => (size >= max ? (max - size) / 2 : Math.max(0, Math.min(max - size, v)));
    const goal = { x: fit(px + 8 - vw / 2, vw, PW), y: fit(py + 4 - vh / 2, vh, PH) };
    if (held) {
      // La caméra ne bouge que si on approche d'un bord, pour emmener le personnage plus loin.
      const b = canvas.getBoundingClientRect(), edge = Math.min(90, b.width * 0.16, b.height * 0.16), speed = (260 * dt * base) / scale;
      const push = (at: number, size: number) => (at < edge ? Math.max(-1, at / edge - 1) : at > size - edge ? Math.min(1, (at - size) / edge + 1) : 0) * speed;
      cam.x = fit(cam.x + push(held.cx - b.left, b.width), vw, PW);
      cam.y = fit(cam.y + push(held.cy - b.top, b.height), vh, PH);
      // Suspendu sous le pointeur, avec un peu de retard.
      const to = toWorld(held.cx, held.cy), k = calm ? 1 : Math.min(1, dt * 16);
      held.x += (to.x - 8 - held.x) * k;
      held.y += (to.y - held.y) * k;
      px = held.x; py = held.y;
      lit = zoneAt(Math.floor((px + 8) / TILE), Math.floor((py + 12) / TILE));
    } else if (started) {
      if (recenter) { drift = calm ? null : { x: cam.x - goal.x, y: cam.y - goal.y }; recenter = false; }
      if (drift) {
        const k = Math.exp(-dt * 5);
        drift.x *= k; drift.y *= k;
        if (Math.hypot(drift.x, drift.y) < 0.3) drift = null;
      }
      cam.x = goal.x + (drift?.x ?? 0); cam.y = goal.y + (drift?.y ?? 0);
      if (fall) {
        fall.t = calm ? 1 : Math.min(1, fall.t + dt / 0.26);
        const k = fall.t * fall.t;
        px = fall.x + (px - fall.x) * k; py = fall.y + (py - fall.y) * k;
        if (fall.t === 1) { fall = null; dust = clock; audio.play('drop'); save(); }
      }
    } else if (clock < 0.1) Object.assign(cam, goal);
    else { cam.x += (goal.x - cam.x) * Math.min(1, dt * 1.5); cam.y += (goal.y - cam.y) * Math.min(1, dt * 1.5); }
    const cx = snap(cam.x), cy = snap(cam.y);
    weather.step(dt, Math.max(0, lit), false);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1f2a44';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, Math.round(-cx * scale), Math.round(-cy * scale));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(ground, 0, 0);
    ctx.fillStyle = '#d8f1fd';
    for (const r of ripples) {
      if (r.x < cx - 16 || r.x > cx + vw || r.y < cy - 16 || r.y > cy + vh) continue;
      const phase = (clock * 0.7 + r.x * 0.013 + r.y * 0.031) % 2;
      if (phase < 1) ctx.fillRect(r.x + 3 + Math.floor(phase * 4), r.y + 7, phase < 0.2 || phase > 0.8 ? 3 : 7, 1);
    }

    const near = started && !modal && !held && !fall && me.t === 1 ? facing() : null;
    if (near !== target) {
      target = near;
      label.classList.toggle('show', !!near);
      if (near) label.replaceChildren(el('kbd', { text: 'A' }), nameOf(near));
    }
    let drawn = !started || !!held || !!fall;
    const drawMe = () => {
      drawn = true;
      const f = me.t < 1 || me.walked ? Math.floor(me.walked * 2) % 4 : 0;
      ctx.drawImage(looks.get(heroes[hero])![me.dir][f], snap(px), snap(py) - 6);
    };
    const markers: Item[] = [], glows: Item[] = [];
    for (const it of items) {
      if (!drawn && it.base > py + TILE) drawMe();
      if (it.x > cx + vw || it.x + it.w < cx || it.y > cy + vh || it.y + it.h < cy) continue;
      if (it.look) {
        // Les personnages se tournent vers le joueur quand il est à côté.
        const dx = me.x - it.thing.x, dy = me.y - it.thing.y, close = started && Math.abs(dx) + Math.abs(dy) < 4;
        const d: Dir = !close ? 'down' : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
        ctx.drawImage(it.look[d][0], it.x, it.y);
        continue;
      }
      const s = it.sprite!;
      ctx.drawImage(s.frames[s.fps && !calm ? Math.floor(clock * s.fps) % s.frames.length : 0], it.x, it.y);
      const photo = it.photo && thumb(it.photo);
      if (photo) ctx.drawImage(photo, it.x + 5, it.y + 6);
      if (s.glow) glows.push(it);
      if (it.thing.role === 'event' && !found.has(retro.evenements[it.thing.event!].id)) markers.push(it);
    }
    if (!drawn) drawMe();
    if (held || fall) {
      // Repère au sol : là où il va atterrir.
      const spot = held ? underFeet(held) : me, sx = spot.x * TILE, sy = spot.y * TILE;
      ctx.fillStyle = 'rgb(28 39 80 / .35)';
      ctx.fillRect(sx + 3, sy + 9, 10, 5); ctx.fillRect(sx + 1, sy + 10, 14, 3);
      if (held) {
        ctx.fillStyle = '#ffffff';
        for (const [cx0, cy0, w, h] of [[0, 0, 4, 1], [0, 0, 1, 4], [12, 0, 4, 1], [15, 0, 1, 4], [0, 15, 4, 1], [0, 12, 1, 4], [12, 15, 4, 1], [15, 12, 1, 4]]) ctx.fillRect(sx + cx0, sy + cy0, w, h);
      }
      const shake = calm || fall ? 0 : Math.round(Math.sin(clock * 47)), arms = calm ? 0 : Math.floor(clock * 9) % 2, legs = calm ? 0 : Math.floor(clock * 15) % 2;
      const x = snap(px) - 3 + shake, y = snap(py) - 6;
      ctx.drawImage(looks.get(heroes[hero])!.panic[arms * 2 + legs], x, y);
      if (held && !calm) for (let i = 0; i < 4; i++) {
        // Gouttes de sueur.
        const t = (clock * 1.8 + i / 4) % 1, side = i % 2 ? 1 : -1;
        const gx = Math.round(x + 11 + side * (8 + t * 9)), gy = Math.round(y + 3 + (i >> 1) * 3 - Math.sin(t * Math.PI) * 6 + t * 5);
        ctx.fillStyle = '#2f86c9'; ctx.fillRect(gx + 1, gy - 1, 1, 1); ctx.fillRect(gx, gy, 3, 3);
        ctx.fillStyle = '#c9ecff'; ctx.fillRect(gx, gy + 1, 1, 1);
      }
    }
    if (dust >= 0 && clock - dust < 0.3 && !calm) {
      const t = (clock - dust) / 0.3;
      ctx.fillStyle = '#fff8e6';
      for (const s of [-1, 1]) for (const k of [0.6, 1]) ctx.fillRect(Math.round(me.x * TILE + 7 + s * (5 + t * 10 * k)), Math.round(me.y * TILE + 13 - t * 5 * (1.4 - k)), t < 0.6 ? 3 : 2, t < 0.6 ? 3 : 2);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    weather.drawLight(ctx, canvas.width, canvas.height, closeness);
    ctx.setTransform(scale, 0, 0, scale, Math.round(-cx * scale), Math.round(-cy * scale));
    if (weather.glow > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      for (const it of glows) {
        const g = it.sprite!.glow!;
        ctx.fillStyle = g.c;
        // Trois disques francs plutôt qu'un dégradé : on reste en pixel art.
        for (const k of [1, 0.68, 0.38]) {
          ctx.globalAlpha = weather.glow * 0.3 * closeness;
          disc(ctx, it.x + g.x, it.y + g.y, g.r * k + (calm ? 0 : Math.sin(clock * 5 + it.x) * 0.8));
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    for (const it of markers) {
      const bob = calm ? 0 : Math.round(Math.sin(clock * 4 + it.x) * 1.5), mx = Math.round(it.x + it.w / 2) - 5, my = Math.max(Math.ceil(cy) + 4, it.y - 13 + bob);
      ctx.fillStyle = '#27304a';
      ctx.fillRect(mx + 1, my, 9, 11); ctx.fillRect(mx, my + 1, 11, 9); ctx.fillRect(mx + 4, my + 11, 3, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx + 1, my + 1, 9, 9);
      ctx.fillStyle = '#d9483b';
      ctx.fillRect(mx + 4, my + 2, 3, 4); ctx.fillRect(mx + 4, my + 7, 3, 2);
    }
    if (started && scale <= base * 0.6) {
      // De loin, une flèche retrouve le joueur.
      const ax = Math.round(px) + 8, ay = Math.round(py) - 14 + (calm ? 0 : Math.round(Math.sin(clock * 5) * 2));
      ctx.fillStyle = '#27304a';
      for (let i = 0; i < 9; i++) ctx.fillRect(ax - 9 + i, ay - 9 + i, 18 - i * 2, 3);
      ctx.fillStyle = '#ffd24a';
      for (let i = 0; i < 7; i++) ctx.fillRect(ax - 7 + i, ay - 8 + i, 14 - i * 2, 1);
    }
    fireworks.draw(ctx, clock, dt, cx, cy, vw, vh);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    weather.drawAir(ctx, clock, cx, cy, vw, vh);

    if (target) {
      const it = items.find((i) => i.thing === target)!, k = scale * (game.clientWidth / canvas.width);
      const top = it.y - (target.role === 'event' && !found.has(retro.evenements[target.event!].id) ? 16 : 3);
      const half = label.offsetWidth / 2 + 8;
      const lx = Math.max(half, Math.min(game.clientWidth - half, (it.x + it.w / 2 - cx) * k));
      label.style.transform = `translate(-50%, -100%) translate(${lx}px, ${Math.max(96, (top - cy) * k)}px)`;
    }

    // Fermeture en iris pour changer de lieu.
    if (iris !== irisTo) {
      iris = irisTo > iris ? Math.min(irisTo, iris + dt * 2.2) : Math.max(irisTo, iris - dt * 2.6);
      if (iris === irisTo) { const done = irisDone; irisDone = null; done?.(); }
    }
    if (iris < 1) {
      const r = Math.ceil((iris * Math.hypot(vw, vh)) / 2 / 4) * 4;
      ctx.fillStyle = '#1f2a44';
      const ox = started ? snap(px) - cx + 8 : vw / 2, oy = started ? snap(py) - cy + 6 : vh / 2;
      for (let y = 0; y < vh; y += 4) {
        const dy = y + 2 - oy, half = Math.abs(dy) < r ? Math.round(Math.sqrt(r * r - dy * dy) / 4) * 4 : 0;
        if (!half) { ctx.fillRect(0, y, vw + 1, 4); continue; }
        ctx.fillRect(0, y, Math.max(0, ox - half), 4);
        ctx.fillRect(ox + half, y, Math.max(0, vw - ox - half) + 1, 4);
      }
    }
  };
  raf = requestAnimationFrame(frame);
  addEventListener('pagehide', save);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('pagehide', save);
    watcher.disconnect();
    input.destroy();
    audio.close();
    root.replaceChildren();
  };
};

const ACCENTS = ['#5d8fd6', '#d9483b', '#4fa05a', '#e0709a', '#3f9a5d', '#8a6fd0', '#e8823a', '#2f8f7f', '#9a5a9e', '#cf5f2a', '#66708f', '#c43d3d'];

/** Disque dessiné par bandes de 2 pixels. */
function disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  for (let y = -Math.floor(r / 2) * 2; y < r; y += 2) {
    const w = Math.round(Math.sqrt(Math.max(0, r * r - (y + 1) * (y + 1))) / 2) * 2;
    if (w) ctx.fillRect(Math.round(cx) - w, Math.round(cy) + y, w * 2, 2);
  }
}

interface Save { found?: string[]; hero?: string; muted?: boolean; at?: Tile }
function readSave(key: string): Save {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    return typeof v === 'object' && v !== null ? (v as Save) : {};
  } catch {
    return {};
  }
}
