// Sahara Sprint — the hand-in program for make.fun's best-racing-game
// bounty (Node 22, standard library only).
//
// The game itself is the static site in game/ beside this file: it plays
// offline in a browser with no build step. This program's whole job is to
// deliver it: copy game/ and screenshots/ into the output directory and
// write dossier.json there with the vendored make.fun library, so the
// scorer can rebuild the same dossier from the same files and compare.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// MAKEFUN_OUTPUT_DIR stands in for /output outside the grader.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps are the scorer's own: an entry over any of them is one the
// scorer would refuse, so buildDossier is told to refuse it first, here,
// where the refusal can still be read.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`sahara-sprint: game, screenshots and dossier.json written to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`sahara-sprint: the dossier library refused this entry: ${err.message}`);
    console.error('Fix the file it names and run again — the scorer would refuse the same thing.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
