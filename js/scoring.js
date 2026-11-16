import { pathFor } from './board.js';

// Length counted in letters (Qu = 2). 3-4 → 1, 5 → 2, 6 → 3, 7 → 5, 8+ → 11.
export function scoreWord(w) {
  const n = w.length;
  return n < 3 ? 0 : n <= 4 ? 1 : n === 5 ? 2 : n === 6 ? 3 : n === 7 ? 5 : 11;
}

export function validate(word, tiles, size, dict, minLen) {
  return word.length >= minLen && dict.has(word) && !!pathFor(tiles, size, word);
}

// players: [{id,name,words:[...]}] → results. Re-validates every word.
export function computeResults(mode, players, tiles, size, dict) {
  const per = players.map((p) => {
    const seen = new Set(), words = [];
    for (const w0 of p.words || []) {
      const w = String(w0).toLowerCase();
      if (seen.has(w) || !validate(w, tiles, size, dict, mode.minLen)) continue;
      seen.add(w); words.push({ w, pts: scoreWord(w), dup: false });
    }
    return { id: p.id, name: p.name, words };
  });
  const count = new Map();
  for (const p of per) for (const x of p.words) count.set(x.w, (count.get(x.w) || 0) + 1);

  if (mode.scoring === 'unique') {
    for (const p of per) for (const x of p.words) if (count.get(x.w) > 1) { x.dup = true; x.pts = 0; }
  }
  if (mode.scoring === 'coop') {
    const claimed = new Set();
    for (const p of per) for (const x of p.words) {
      if (claimed.has(x.w)) { x.dup = true; x.pts = 0; } else claimed.add(x.w);
    }
  }
  for (const p of per) {
    p.letters = p.words.reduce((s, x) => s + x.w.length, 0);
    p.longest = p.words.reduce((s, x) => Math.max(s, x.w.length), 0);
    p.score = mode.scoring === 'longest' ? p.longest : p.words.reduce((s, x) => s + x.pts, 0);
    p.tie = mode.scoring === 'longest' ? p.letters : p.words.length;
  }
  per.sort((a, b) => b.score - a.score || b.tie - a.tie);
  per.forEach((p, i) => { p.rank = i && p.score === per[i - 1].score && p.tie === per[i - 1].tie ? per[i - 1].rank : i + 1; });
  const team = mode.scoring === 'coop' ? per.reduce((s, p) => s + p.score, 0) : null;
  return { players: per, team };
}
