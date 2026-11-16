import { rngFor } from './rng.js';
import { solve } from './solver.js';
import { scoreWord } from './scoring.js';

const D4 = 'AAEEGN ELRTTY AOOTTW ABBJOO EHRTVW CIMOTU DISTTY EIOSST DELRVY ACHOPS HIMNQU EEINSU EEGHNW AFFKPS HLNNRZ DEILRX'.split(' ');
const D5 = 'AAAFRS AAEEEE AAFIRS ADENNN AEEEEM AEEGMU AEGMNN AFIRSY BJKQXZ CCNSTW CEIILT CEILPT CEIPST DDLNOR DHHLOR DHHNOT DHLNOR EIIITT EMOTTT ENSSSU FIPRSY GORRVW HIPRRY NOOTUW OOOTTU'.split(' ');
export const DICE = { 4: D4, 5: D5 };

const face = (c) => (c === 'Q' ? 'qu' : c.toLowerCase());

export function rollBoard(seed, size) {
  const rnd = rngFor(seed), dice = DICE[size].slice();
  for (let i = dice.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [dice[i], dice[j]] = [dice[j], dice[i]]; }
  return dice.map((d) => face(d[Math.floor(rnd() * 6)]));
}

const GATE = { 4: { words: 40, score: 60, long: 6 }, 5: { words: 120, score: 0, long: 0 } };

// Deterministic: re-rolls seed#n until the board is rich enough.
export function generateBoard(seed, size, dict, minLen = 3) {
  const g = GATE[size];
  let tiles;
  for (let a = 0; a < 60; a++) {
    tiles = rollBoard(a ? seed + '#' + a : seed, size);
    if (!dict) return tiles;
    const all = solve(tiles, size, dict, minLen);
    let score = 0, longest = 0;
    for (const [w] of all) { score += scoreWord(w); longest = Math.max(longest, w.length); }
    if (all.size >= g.words && score >= g.score && longest >= g.long) return tiles;
  }
  return tiles;
}

export function neighbors(i, size) {
  const r = Math.floor(i / size), c = i % size, out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
  }
  return out;
}

// Find a path (array of tile indexes) spelling `word`, or null.
export function pathFor(tiles, size, word) {
  const used = new Array(tiles.length).fill(false), path = [];
  const dfs = (i, pos) => {
    const t = tiles[i];
    if (!word.startsWith(t, pos)) return false;
    used[i] = true; path.push(i); pos += t.length;
    if (pos === word.length) return true;
    for (const n of neighbors(i, size)) if (!used[n] && dfs(n, pos)) return true;
    used[i] = false; path.pop(); return false;
  };
  for (let i = 0; i < tiles.length; i++) if (dfs(i, 0)) return path;
  return null;
}

export function isAdjacent(a, b, size) {
  return a !== b && Math.abs((a % size) - (b % size)) <= 1 && Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1;
}
export const wordOf = (tiles, path) => path.map((i) => tiles[i]).join('');
