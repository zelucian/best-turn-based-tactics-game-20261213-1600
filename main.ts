// Ember Tide Tactics — hand-in program (Node 22, standard library only).
//
// The game is the game/ folder beside this file: static HTML/CSS/JS that a
// desktop browser plays offline (a three-map turn-based tactics campaign —
// grid movement with terrain costs, attack-range overlays, combat forecasts,
// an enemy AI phase and a turn-order roster; no network request anywhere).
// This program copies game/ and screenshots/ to /output (MAKEFUN_OUTPUT_DIR
// stands in outside the grader) and writes /output/dossier.json with the
// vendored make.fun library, under the scorer's caps. It is deterministic:
// two runs write byte-identical output.
//
// Play locally with `node serve.ts`, then open the printed address.
// Check the hand-in with:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: text_max_bytes shapes the dossier bytes; the rest refuse
// an entry the scorer would refuse (over 4 screenshots or one over 256 KiB,
// over 993 entries or 48 MiB under game/, a game path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Fail loudly here rather than at the gate: the entry needs game/index.html
// and 3-4 screenshots before any copying happens.
if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html is missing beside main.ts');
  process.exit(1);
}
const shotCount = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((n) => !n.startsWith('.')).length
  : 0;
if (shotCount < 3 || shotCount > 4) {
  console.error('main.ts: screenshots/ holds ' + shotCount + ' files; the entry needs 3 or 4');
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log('Ember Tide Tactics: game/, screenshots/ and dossier.json (' +
    dossier.length + ' bytes) written to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written: ' + err.message);
  process.exitCode = 1;
}
