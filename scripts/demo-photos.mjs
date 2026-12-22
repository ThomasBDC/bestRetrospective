// Fabrique les images d'exemple de la rétrospective « demo ». Rien à voir avec tes vraies photos.
import { mkdirSync, writeFileSync } from 'node:fs';

const out = new URL('../public/retros/demo/photos/', import.meta.url);
mkdirSync(out, { recursive: true });

let seed = 1;
const r = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const f = (n) => n.toFixed(1);
const ridge = (y, amp, c, W, H, step = 70) => {
  let d = `M0 ${H} L0 ${f(y)}`;
  for (let x = 0; x <= W + step; x += step) d += ` L${x} ${f(y + r(-amp, amp))}`;
  return `<path d="${d} L${W} ${H}Z" fill="${c}"/>`;
};
const hill = (y, amp, c, W, H) => `<path d="M0 ${H} L0 ${y} C${W * 0.25} ${y - amp} ${W * 0.4} ${y + amp} ${W * 0.6} ${y} S${W * 0.9} ${y - amp} ${W} ${y} L${W} ${H}Z" fill="${c}"/>`;
const sun = (x, y, s, c) => `<circle cx="${x}" cy="${y}" r="${s * 2.2}" fill="${c}" opacity=".18"/><circle cx="${x}" cy="${y}" r="${s * 1.5}" fill="${c}" opacity=".28"/><circle cx="${x}" cy="${y}" r="${s}" fill="${c}"/>`;
const pine = (x, y, s, c) => `<path d="M${f(x)} ${f(y - s)} L${f(x + s * 0.32)} ${f(y)} H${f(x - s * 0.32)}Z" fill="${c}"/>`;
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const folk = (x, y, s, c, skin = '#e8b48e', hair = '#3b2a2a') =>
  `<path d="M${x - s * 0.42} ${y} v${-s * 0.75} q0 ${-s * 0.42} ${s * 0.42} ${-s * 0.42} t${s * 0.42} ${s * 0.42} v${s * 0.75}Z" fill="${c}"/><circle cx="${x}" cy="${y - s * 1.42}" r="${s * 0.31}" fill="${skin}"/><path d="M${x - s * 0.33} ${y - s * 1.42} a${s * 0.33} ${s * 0.36} 0 0 1 ${s * 0.66} 0 q${-s * 0.33} ${-s * 0.24} ${-s * 0.66} 0Z" fill="${hair}"/>`;
const crew = (y, s, W) => [['#d9483b', '#e8b48e', '#3b2a2a'], ['#eeb42f', '#8a5a3c', '#1f1b24'], ['#3f9a5d', '#f2c9a5', '#c9682f'], ['#2f7fc4', '#c98e62', '#2d2a35']].map(([c, k, h], i) => folk(W * (0.26 + i * 0.16), y + (i % 2) * 14, s, c, k, h)).join('');

const scenes = {
  neige: (W, H) => sun(W * 0.75, H * 0.24, 46, '#fff3cf') + ridge(H * 0.42, 90, '#8fa9d0', W, H, 130) + ridge(H * 0.55, 60, '#b7cbe6', W, H, 110) + hill(H * 0.74, 60, '#f3f8ff', W, H) + many(26, () => pine(r(0, W), r(H * 0.72, H * 0.86), r(70, 150), '#355f6b')) + hill(H * 0.88, 30, '#ffffff', W, H) + many(70, () => `<circle cx="${f(r(0, W))}" cy="${f(r(0, H))}" r="${f(r(2, 6))}" fill="#fff" opacity=".85"/>`),
  plage: (W, H) => sun(W * 0.3, H * 0.3, 62, '#fff0b8') + `<rect y="${H * 0.5}" width="${W}" height="${H}" fill="#2f93c4"/>` + many(24, () => `<rect x="${f(r(0, W))}" y="${f(r(H * 0.52, H * 0.7))}" width="${f(r(40, 160))}" height="5" rx="2" fill="#a7e0ee" opacity=".7"/>`) + hill(H * 0.76, 26, '#e9f7f7', W, H) + hill(H * 0.785, 26, '#f3d9a0', W, H) + `<g transform="rotate(-10 ${W * 0.72} ${H * 0.9})"><rect x="${W * 0.72 - 5}" y="${H * 0.56}" width="10" height="${H * 0.36}" fill="#fff"/><path d="M${W * 0.72 - 170} ${H * 0.62} a170 130 0 0 1 340 0Z" fill="#e8553f"/><path d="M${W * 0.72 - 60} ${H * 0.62} a60 130 0 0 1 120 0Z" fill="#fff3dc"/></g>`,
  ville: (W, H) => sun(W * 0.7, H * 0.25, 40, '#fdf3d0') + many(13, (i) => { const w = W / 11, h = r(H * 0.3, H * 0.62), x = i * w * 0.9 - 20; return `<rect x="${f(x)}" y="${f(H * 0.92 - h)}" width="${f(w)}" height="${f(h)}" fill="${['#3a3f6b', '#2d3158', '#474c80'][i % 3]}"/>` + many(14, () => `<rect x="${f(x + 14 + Math.floor(r(0, 4)) * 20)}" y="${f(H * 0.92 - h + 24 + Math.floor(r(0, h / 40)) * 32)}" width="11" height="16" fill="#ffd77a"/>`); }) + `<rect y="${H * 0.9}" width="${W}" height="${H * 0.1}" fill="#1e2145"/>`,
  gateau: (W, H) => many(40, () => `<circle cx="${f(r(0, W))}" cy="${f(r(0, H * 0.6))}" r="${f(r(8, 34))}" fill="${['#ffd77a', '#ff9fc0', '#fff'][Math.floor(r(0, 3))]}" opacity="${f(r(0.15, 0.5))}"/>`) + `<rect y="${H * 0.76}" width="${W}" height="${H}" fill="#7a4a44"/><ellipse cx="${W / 2}" cy="${H * 0.82}" rx="${W * 0.33}" ry="42" fill="#fff"/><rect x="${W * 0.25}" y="${H * 0.56}" width="${W * 0.5}" height="${H * 0.25}" rx="18" fill="#f3cf97"/><rect x="${W * 0.25}" y="${H * 0.65}" width="${W * 0.5}" height="22" fill="#e67f9f"/><path d="M${W * 0.235} ${H * 0.58} q0 -40 40 -40 h${W * 0.53 - 80} q40 0 40 40 v26 ${many(8, () => `q${-W * 0.033} 46 ${-W * 0.06625} 0 `)}Z" fill="#ffc4d5"/>` + many(7, (i) => { const x = W * 0.3 + i * W * 0.066; return `<rect x="${f(x)}" y="${H * 0.43}" width="13" height="${H * 0.1}" fill="${['#3b7fc4', '#f2b632', '#d9483b'][i % 3]}"/><ellipse cx="${f(x + 6.5)}" cy="${H * 0.405}" rx="10" ry="19" fill="#ffd23f"/><ellipse cx="${f(x + 6.5)}" cy="${H * 0.412}" rx="5" ry="10" fill="#fff6c9"/>`; }),
  foret: (W, H) => many(3, (l) => many(12, () => `<rect x="${f(r(0, W))}" y="0" width="${18 + l * 12}" height="${H}" fill="${['#c98a4a', '#8f5230', '#5e3324'][l]}"/>`) + many(26, () => `<circle cx="${f(r(0, W))}" cy="${f(r(-20, H * (0.5 - l * 0.08)))}" r="${f(r(50, 110))}" fill="${[['#f6c566', '#f0ae45'], ['#e58a35', '#d9702b'], ['#b8482a', '#a33a28']][l][Math.floor(r(0, 2))]}"/>`)) + hill(H * 0.84, 34, '#7a3f26', W, H) + many(60, () => `<ellipse cx="${f(r(0, W))}" cy="${f(r(H * 0.84, H))}" rx="14" ry="7" fill="${['#f0ae45', '#e58a35', '#d9553a'][Math.floor(r(0, 3))]}"/>`),
  concert: (W, H) => ['#ff7ab0', '#7cd6ff', '#ffe28a', '#b28cff'].map((c, i) => `<path d="M${W * (0.2 + i * 0.2)} 0 L${W * (0.02 + i * 0.26)} ${H} h${W * 0.22}Z" fill="${c}" opacity=".32"/>`).join('') + `<rect x="${W * 0.14}" y="${H * 0.6}" width="${W * 0.72}" height="${H * 0.12}" fill="#1b1436"/>` + folk(W * 0.5, H * 0.61, 96, '#fff3dc') + `<rect x="${W * 0.5 + 40}" y="${H * 0.42}" width="5" height="${H * 0.19}" fill="#d5dbea"/>` + many(34, (i) => { const x = i * (W / 32), y = H * 0.94 + r(-26, 26); return `<circle cx="${f(x)}" cy="${f(y - 44)}" r="27" fill="#120d28"/><rect x="${f(x - 38)}" y="${f(y - 20)}" width="76" height="140" rx="30" fill="#120d28"/>` + (i % 4 === 0 ? `<rect x="${f(x + 20)}" y="${f(y - 150)}" width="15" height="120" rx="7" fill="#120d28"/>` : ''); }),
  camping: (W, H) => many(80, () => `<circle cx="${f(r(0, W))}" cy="${f(r(0, H * 0.55))}" r="${f(r(1, 4))}" fill="#fff"/>`) + ridge(H * 0.55, 40, '#23345e', W, H, 120) + many(24, () => pine(r(0, W), H * 0.72 + r(-10, 30), r(110, 230), '#152647')) + hill(H * 0.76, 24, '#1d3a3a', W, H) + `<circle cx="${W * 0.33}" cy="${H * 0.82}" r="210" fill="#ff9b3d" opacity=".2"/><path d="M${W * 0.33 - 34} ${H * 0.87} q-22 -50 32 -112 q56 60 38 112Z" fill="#f79a32"/><path d="M${W * 0.33 - 15} ${H * 0.87} q-10 -30 15 -60 q28 32 18 60Z" fill="#ffe27a"/><path d="M${W * 0.68} ${H * 0.57} L${W * 0.86} ${H * 0.88} H${W * 0.5}Z" fill="#e8743b"/><path d="M${W * 0.68} ${H * 0.6} L${W * 0.73} ${H * 0.88} H${W * 0.63}Z" fill="#ffd873"/>`,
  fleurs: (W, H) => sun(W * 0.2, H * 0.22, 50, '#fff6cf') + hill(H * 0.55, 60, '#9fd68b', W, H) + hill(H * 0.66, 50, '#74bf6a', W, H) + many(170, () => { const y = r(H * 0.66, H), s = 5 + (y / H - 0.66) * 60; return `<circle cx="${f(r(0, W))}" cy="${f(y)}" r="${f(s)}" fill="${['#ff8fb4', '#fff', '#f5cf3d', '#ef5a4a'][Math.floor(r(0, 4))]}"/>`; }),
  groupe: (W, H) => hill(H * 0.5, 50, '#8bcf9a', W, H) + hill(H * 0.68, 26, '#5fae6e', W, H) + many(16, (i) => `<path d="M${f(W * (i / 16) + 4)} ${f(H * 0.12 + 60 * Math.sin((i / 15) * Math.PI))} h50 l-25 56Z" fill="${['#d9483b', '#f2b632', '#3b7fc4', '#fff'][i % 4]}"/>`) + crew(H * 0.92, 150, W),
  atelier: (W, H) => `<rect y="${H * 0.7}" width="${W}" height="${H}" fill="#a8734a"/><rect x="${W * 0.1}" y="${H * 0.1}" width="${W * 0.36}" height="${H * 0.4}" fill="#bfe6fb"/><path d="M${W * 0.28} ${H * 0.1} v${H * 0.4} M${W * 0.1} ${H * 0.3} h${W * 0.36}" stroke="#fff" stroke-width="12"/>` + many(12, (i) => `<rect x="${W * 0.56 + (i % 4) * 100}" y="${H * 0.12 + Math.floor(i / 4) * 96}" width="78" height="78" fill="${['#ffe28a', '#ff9fc0', '#9fe0c0', '#a9d6ff'][Math.floor(r(0, 4))]}" transform="rotate(${f(r(-5, 5))} ${W * 0.56 + (i % 4) * 100} ${H * 0.12})"/>`) + `<rect x="${W * 0.36}" y="${H * 0.52}" width="${W * 0.28}" height="${H * 0.21}" rx="10" fill="#27304a"/><rect x="${W * 0.375}" y="${H * 0.545}" width="${W * 0.25}" height="${H * 0.16}" fill="#5bb0e0"/><rect x="${W * 0.32}" y="${H * 0.73}" width="${W * 0.36}" height="18" rx="8" fill="#d5dbea"/>`,
};
const card = (name, scene, sky, W = 1200, H = 900) => {
  seed = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 2147483646 + 1;
  writeFileSync(new URL(`${name}.svg`, out), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/>${scenes[scene](W, H)}</svg>`);
};
card('neige-1', 'neige', ['#6f9bd8', '#dcebfa']);
card('neige-2', 'neige', ['#41508f', '#f0a9a0']);
card('gateau-1', 'gateau', ['#4a2f5e', '#a34d6a']);
card('ville-1', 'ville', ['#27305f', '#e88a78']);
card('ville-2', 'ville', ['#5f86c9', '#f9d5a4'], 900, 1200);
card('fleurs-1', 'fleurs', ['#7cc4ee', '#dff3f5']);
card('fleurs-2', 'fleurs', ['#f7b7a0', '#fff0cf'], 900, 1200);
card('groupe-1', 'groupe', ['#7cc4ee', '#e6f6fb']);
card('groupe-2', 'groupe', ['#f3a27c', '#ffe3b5']);
card('concert-1', 'concert', ['#1b1145', '#6b2a86']);
card('plage-1', 'plage', ['#4bb0e8', '#cdeefa']);
card('plage-2', 'plage', ['#e8706a', '#ffd79a']);
card('camping-1', 'camping', ['#0f1a3d', '#41508f']);
card('foret-1', 'foret', ['#f9e0a8', '#f3b968']);
card('atelier-1', 'atelier', ['#f0e3cf', '#e5d2b6']);
card('atelier-2', 'atelier', ['#cfe0ea', '#b9d0de']);
