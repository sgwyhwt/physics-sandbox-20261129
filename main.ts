// Crashyard handover: copies the finished game in game/ and the
// screenshots in screenshots/ into the grader's output folder, then
// writes dossier.json there with the vendored make.fun library
// (vendor/makefun-game.ts, unchanged). The scorer rebuilds the dossier
// from the same library and requires a byte-for-byte match.
//
// Run locally with: MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game with: node serve.ts  ->  http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces on what main.ts hands in.
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function listImages(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /\.(png|jpe?g)$/i.test(name))
    .filter((name) => statSync(join(dir, name)).size > 0)
    .sort();
}

const shotsDir = join(repoRoot, 'screenshots');
const shots = listImages(shotsDir);
if (shots.length < 3) {
  throw new Error(`Crashyard needs 3 or 4 screenshots, found ${shots.length} in ${shotsDir}`);
}
if (shots.length > dossierCaps.screenshots.max) {
  throw new Error(`too many screenshots: ${shots.length}, at most ${dossierCaps.screenshots.max}`);
}
for (const shot of shots) {
  const bytes = statSync(join(shotsDir, shot)).size;
  if (bytes > dossierCaps.screenshots.max_bytes) {
    throw new Error(`screenshot ${shot} is ${bytes} bytes, over the ${dossierCaps.screenshots.max_bytes} limit`);
  }
}

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outputDir, dossierCaps);
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(`Crashyard handed in: ${shots.length} screenshot(s) (${shots.join(', ')}), dossier.json written to ${outputDir}`);
