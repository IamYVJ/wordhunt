// Builds data/words.txt (front-coded) from a one-word-per-line list (SCOWL, from the fishbowl repo).
// usage: node scripts/build-dict.mjs path/to/words.txt
import { readFileSync, writeFileSync } from 'node:fs';
import { encode } from '../js/dict.js';
const src = process.argv[2];
if (!src) { console.error('usage: node scripts/build-dict.mjs <words.txt>'); process.exit(1); }
const words = new Set();
for (const line of readFileSync(src, 'utf8').split(/\r?\n/)) {
  const w = line.trim();
  if (!/^[a-z]{3,16}$/.test(w)) continue;
  if (/q(?!u)/.test(w)) continue;            // unspellable on Qu tiles
  if (!/[aeiouy]/.test(w)) continue;
  if (/(.)\1\1/.test(w)) continue;
  words.add(w);
}
const list = [...words].sort();
writeFileSync(new URL('../data/words.txt', import.meta.url), encode(list));
console.log(list.length, 'words');
