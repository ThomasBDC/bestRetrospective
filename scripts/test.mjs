// Sous Windows, vitest ne démarre pas si le dossier courant commence par « c: » en minuscule
// (cas fréquent dans le terminal de VS Code). On remet la majuscule avant de le lancer.
import { spawnSync } from 'node:child_process';

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
const { status } = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(status ?? 1);
