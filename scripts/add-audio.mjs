#!/usr/bin/env node
// Add an audio file to the soundboard library: copies it into soundboard/audio/<kind>/ and
// adds (or updates) its entry in soundboard/audio/manifest.json. No dependencies.
//
//   node scripts/add-audio.mjs music path/to/song.mp3 --name "Five Armies" --tag Combat --bpm 120 --color "#ff6a55" --credit "Kevin MacLeod (incompetech.com), CC BY 4.0"
//   node scripts/add-audio.mjs ambience path/to/rain.mp3 --name "Heavy rain" --volume 0.6
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename, extname, join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'soundboard');
const [kind, src, ...rest] = process.argv.slice(2);
const usage = 'Usage: node scripts/add-audio.mjs <music|ambience> <file> [--name ..] [--id ..] [--tag ..] [--desc ..] [--color #hex] [--bpm n] [--beats n] [--loop start,end] [--volume 0-1] [--credit ..]';
if (!['music', 'ambience'].includes(kind) || !src) { console.error(usage); process.exit(1); }
if (!existsSync(src)) { console.error(`File not found: ${src}`); process.exit(1); }

const opt = {};
for (let i = 0; i < rest.length; i += 2) {
  if (!rest[i].startsWith('--') || rest[i + 1] === undefined) { console.error(usage); process.exit(1); }
  opt[rest[i].slice(2)] = rest[i + 1];
}

const ext = extname(src).toLowerCase();
if (!['.mp3', '.ogg', '.wav', '.m4a', '.flac', '.webm', '.opus'].includes(ext)) {
  console.error(`Unsupported file type: ${ext}`); process.exit(1);
}
const stem = basename(src, extname(src));
const slug = stem.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'track';
const rel = `${kind}/${slug}${ext}`;
const dest = join(root, 'audio', rel);

mkdirSync(join(root, 'audio', kind), { recursive: true });
if (resolve(src) !== resolve(dest)) copyFileSync(src, dest);

const manifestPath = join(root, 'audio', 'manifest.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
manifest[kind] ??= [];

const entry = { id: opt.id || slug, name: opt.name || stem, file: rel };
for (const k of ['tag', 'desc', 'color', 'credit']) if (opt[k]) entry[k] = opt[k];
for (const k of ['bpm', 'beats', 'volume']) if (opt[k] !== undefined) entry[k] = Number(opt[k]);
if (opt.loop) entry.loop = opt.loop.split(',').map(Number);

const i = manifest[kind].findIndex(e => e.file === rel || e.id === entry.id);
if (i >= 0) manifest[kind][i] = { ...manifest[kind][i], ...entry };
else manifest[kind].push(entry);

writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`${i >= 0 ? 'Updated' : 'Added'} ${kind}: soundboard/audio/${rel} as "${entry.name}" (id: ${entry.id})`);
