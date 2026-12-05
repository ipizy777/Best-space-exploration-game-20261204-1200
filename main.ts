// VELA CHART — the hand-in program (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and no
// network request). This program copies game/ and screenshots/ from beside this
// file to /output and writes /output/dossier.json, the summary the judge reads,
// with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES, type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
// bytes; the others refuse an entry the scorer would refuse — more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files in all, or a path under game/ over 1000 bytes. game/ counts beside
// /output's own 1000-entry cap, its screenshots/ and dossier.json.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Walk a directory tree and return every entry's path relative to it. */
function walkTree(root: string, rel = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
    const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
    found.push(path);
    if (entry.isDirectory()) found.push(...walkTree(root, path));
  }
  return found;
}

/** Read a PNG or JPEG's pixel dimensions from its header, or null when unreadable. */
function imageDimensions(path: string): { width: number; height: number } | null {
  const bytes = readFileSync(path);
  // PNG: width and height are the IHDR's first 8 bytes after its 8-byte signature.
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  // JPEG: walk the markers to the first frame header (SOF0/1/2), which holds the size.
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      const length = bytes.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: bytes.readUInt16BE(offset + 7), height: bytes.readUInt16BE(offset + 5) };
      }
      offset += 2 + length;
    }
  }
  return null;
}
function capViolations(): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');
  const gameDir = join(here, 'game');
  if (!existsSync(gameDir)) return ['game/ is missing (the playable game, its index.html at its root)'];
  const entries = walkTree(gameDir);
  if (entries.length > caps.game_max_files!) {
    problems.push(`game/ has ${fmt(entries.length)} files and directories (max ${fmt(caps.game_max_files!)})`);
  }
  let totalBytes = 0;
  for (const path of entries) {
    const full = join(gameDir, path);
    const stat = lstatSync(full);
    if (!stat.isFile() && !stat.isDirectory()) {
      problems.push(`game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
    if (stat.isFile()) totalBytes += stat.size;
    if (Buffer.byteLength(path) > caps.game_path_max_bytes!) {
      problems.push(`game/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(caps.game_path_max_bytes!)})`);
    }
  }
  if (totalBytes > caps.game_max_bytes!) {
    problems.push(`game/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(caps.game_max_bytes!)})`);
  }
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) problems.push('game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (lstatSync(indexPath).size > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html is ${fmt(lstatSync(indexPath).size)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
    const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    if (shots.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`screenshots/ has ${shots.length} files (max ${maxShots}): ${shots.join(', ')}`);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      if (lstatSync(join(shotsDir, name)).size > maxShotBytes) {
        problems.push(`screenshots/${name} is ${fmt(lstatSync(join(shotsDir, name)).size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const dimensions = imageDimensions(join(shotsDir, name));
      if (dimensions === null) {
        problems.push(`screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      } else {
        const longSide = Math.max(dimensions.width, dimensions.height);
        const shortSide = Math.min(dimensions.width, dimensions.height);
        if (longSide > 1280) problems.push(`screenshots/${name} is ${dimensions.width}x${dimensions.height} (long side max 1280)`);
        if (shortSide < 480) problems.push(`screenshots/${name} is ${dimensions.width}x${dimensions.height} (short side min 480)`);
      }
    }
  }
  return problems;
}

// Check the caps first, so a local run reports every problem at once instead
// of stopping at buildDossier's first refusal.
const problems = capViolations();
if (problems.length > 0) {
  console.error(`main.ts: no dossier.json written: this entry breaks the gate's file caps (${problems.length} ${problems.length === 1 ? 'reason' : 'reasons'}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
