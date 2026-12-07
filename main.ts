// Harbor Strikers — the hand-in program (Node 22, standard library only).
// The game is plain static files under game/ plus the screenshots in
// screenshots/. This program copies both into /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for
// /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The program runs twice and must write the same bytes both times, so it
// copies files as they are and lets buildDossier derive the dossier from
// them; nothing here depends on the clock or the environment.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (from the kit's gate): the dossier text is capped at
// 160 KiB, at most 4 screenshots of 256 KiB each, game/ holds at most 993
// files and directories and 48 MiB in all, and no path under game/ is longer
// than 1000 bytes. game/, screenshots/ and dossier.json share /output's own
// cap of 1000 entries and 64 MiB, so this entry stays far below it.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

if (!existsSync(join(here, 'game'))) fail('game/ is missing (the static game files, index.html at its root)');
if (!statSync(join(here, 'game', 'index.html')).isFile()) fail('game/index.html is missing');
if (!existsSync(join(here, 'screenshots'))) fail('screenshots/ is missing (3 or 4 PNG or JPEG screenshots of the game)');

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// Before writing the dossier, check the same caps buildDossier enforces, so
// a local run reports every violation at once instead of stopping at the
// first. Each check below mirrors one row of the gate.
const problems: string[] = [];
const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

const shots = readdirSync(join(out, 'screenshots'), { withFileTypes: true })
  .filter((e) => e.isFile() && !e.name.startsWith('.'))
  .map((e) => e.name)
  .sort();
if (shots.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
if (shots.length > maxShots) problems.push(`screenshots/ has ${shots.length} files (max ${maxShots})`);
const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
for (const name of shots) {
  const path = join(out, 'screenshots', name);
  if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
    problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
  }
  if (lstatSync(path).size > maxShotBytes) {
    problems.push(`screenshots/${name} is ${lstatSync(path).size} bytes (max ${maxShotBytes})`);
  }
  const head = readFileSync(path).subarray(0, 8);
  if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
    problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
}

let gameEntries = 0;
let gameBytes = 0;
const walk = (dir: string, rel: string) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = rel === '' ? e.name : `${rel}/${e.name}`;
    gameEntries += 1;
    if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) {
      problems.push(`game/${path} is a path of ${Buffer.byteLength(path)} bytes (max ${GAME_PATH_MAX_BYTES})`);
    }
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, path);
    else if (e.isFile()) gameBytes += lstatSync(full).size;
    else problems.push(`game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
  }
};
walk(join(out, 'game'), '');
if (gameEntries > caps.game_max_files) problems.push(`game/ has ${gameEntries} files and directories (max ${caps.game_max_files})`);
if (gameBytes > caps.game_max_bytes) problems.push(`game/'s files come to ${gameBytes} bytes (max ${caps.game_max_bytes})`);
const indexBytes = statSync(join(out, 'game', 'index.html')).size;
if (indexBytes > INDEX_HTML_MAX_BYTES) problems.push(`game/index.html is ${indexBytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);

if (problems.length > 0) {
  console.error(`main.ts: no dossier.json written: the entry breaks ${problems.length} gate cap(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exit(1);
}

console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${shots.length} screenshots, ${gameEntries} game entries)`);
