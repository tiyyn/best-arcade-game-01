// NEON SWARM — the hand-in program (Node 22, standard library only).
//
// The repository holds the game as plain static files (game/), four
// screenshots of it running (screenshots/), and this program at the root.
// The grader runs this program with no arguments, no network, a read-only
// copy of the repository, and an empty writable output directory. It must
// hand in exactly three things: game/, screenshots/, and dossier.json.
//
//   node main.ts            (the grader: writes to /output)
//   MAKEFUN_OUTPUT_DIR=out node main.ts   (local check: writes to out/)
//
// The dossier is built by the kit's vendored library, vendor/makefun-game.ts,
// which the competition requires to be copied from the kit unchanged.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// Where this file lives: the repository root.
const repoRoot = dirname(fileURLToPath(import.meta.url));

// Where the hand-in goes: /output on the grader, or the directory named
// by MAKEFUN_OUTPUT_DIR when checking locally.
const handInDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the competition's rules state them: the text
// budget for the dossier, at most four screenshots of at most 256 KiB
// each, and the game/ limits (993 files, 48 MiB, paths under 1000 bytes).
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn() {
  mkdirSync(handInDir, { recursive: true });

  // The game, exactly as it sits in the repository.
  cpSync(join(repoRoot, 'game'), join(handInDir, 'game'), { recursive: true });

  // The screenshots, exactly as taken.
  const shotDir = join(handInDir, 'screenshots');
  mkdirSync(shotDir, { recursive: true });
  const repoShots = join(repoRoot, 'screenshots');
  if (existsSync(repoShots)) {
    cpSync(repoShots, shotDir, { recursive: true });
  }

  // The dossier: the library reads game/ and screenshots/ back from the
  // hand-in directory and writes the summary the judge reads.
  const dossier = buildDossier(handInDir, dossierCaps);
  writeFileSync(join(handInDir, 'dossier.json'), dossier);
  return { game: 'game/', shots: 'screenshots/', dossier: 'dossier.json' };
}

try {
  const parts = handIn();
  console.log(`hand-in complete: ${parts.game} + ${parts.shots} + ${parts.dossier} -> ${handInDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
