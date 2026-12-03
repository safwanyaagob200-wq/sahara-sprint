// Sahara Sprint — hand-in program for the make.fun best-racing-game bounty.
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with buildDossier from the vendored
// make.fun library, exactly as the bounty's scorer expects. The output
// directory is /output in the grading sandbox; MAKEFUN_OUTPUT_DIR stands
// in for it everywhere else. Standard library only, fully deterministic:
// two runs over the same repository write identical bytes.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the bounty's scorer passes to buildDossier (see the vendored
// library's header): the text cap shapes the dossier's bytes, the rest
// only refuse input the scorer would refuse too.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), {
  recursive: true,
});
writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, DOSSIER_CAPS));
