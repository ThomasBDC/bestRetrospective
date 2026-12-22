import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * En local seulement : l'éditeur enregistre directement dans public/retros/<nom>/.
 *   PUT /__enregistrer/<nom>/carte.json | retro.json | photos/<fichier>.jpg
 * Rien de tout cela n'existe dans le site publié.
 */
function saveRetro(): Plugin {
  return {
    name: 'enregistrer-retro',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__enregistrer', (req, res) => {
        const reply = (code: number, message: string) => { res.statusCode = code; res.setHeader('content-type', 'text/plain; charset=utf-8'); res.end(message); };
        const [, id, file] = /^\/([\w-]+)\/(carte\.json|retro\.json|photos\/[\w-]+\.jpg)$/.exec((req.url ?? '').split('?')[0]) ?? [];
        const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');
        const site = req.headers['sec-fetch-site'];
        if (!local || (site && site !== 'same-origin')) return reply(403, "l'enregistrement n'est possible que depuis cet ordinateur");
        if (req.method !== 'PUT' || !file) return reply(400, 'demande invalide');
        const dir = resolve(server.config.publicDir, 'retros', id);
        if (!existsSync(dir)) return reply(404, `le dossier public/retros/${id} n'existe pas`);
        const chunks: Buffer[] = [], max = 20e6;
        let size = 0;
        req.on('data', (c: Buffer) => { size += c.length; if (size < max) chunks.push(c); });
        req.on('end', () => {
          if (size >= max) return reply(413, 'fichier trop lourd');
          const body = Buffer.concat(chunks);
          try {
            if (file.startsWith('photos/')) return savePhoto(dir, file, body);
            const data = JSON.parse(body.toString('utf8'));
            if (!Array.isArray(file === 'carte.json' ? data.elements : data.evenements)) return reply(400, 'contenu invalide');
            writeFileSync(resolve(dir, file), body);
            reply(200, file);
          } catch (e) {
            reply(e instanceof SyntaxError ? 400 : 500, (e as Error).message);
          }
        });

        /** N'écrase jamais une photo : un numéro s'ajoute si le nom est pris. */
        const savePhoto = (to: string, name: string, body: Buffer) => {
          if (body[0] !== 0xff || body[1] !== 0xd8) return reply(400, 'photo invalide');
          mkdirSync(resolve(to, 'photos'), { recursive: true });
          let free = name;
          for (let n = 2; existsSync(resolve(to, free)); n++) free = name.replace(/\.jpg$/, `-${n}.jpg`);
          writeFileSync(resolve(to, free), body, { flag: 'wx' });
          // Vite ne sert un nouveau fichier qu'après l'avoir remarqué : on répond à ce moment-là.
          const done = () => { clearTimeout(timer); server.watcher.off('add', seen); reply(200, free); };
          const seen = (path: string) => { if (path.replaceAll('\\', '/').endsWith(`${id}/${free}`)) setImmediate(done); };
          const timer = setTimeout(done, 1500);
          server.watcher.on('add', seen);
        };
      });
    },
  };
}

// Chemins relatifs : le dossier dist/ fonctionne à la racine d'un domaine comme dans un sous-dossier.
export default defineConfig({ base: './', plugins: [saveRetro()] });
