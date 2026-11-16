import { neighbors } from './board.js';

// Returns Map<word, path[]> of every dictionary word on the board.
export function solve(tiles, size, dict, minLen = 3) {
  const found = new Map(), used = new Array(tiles.length).fill(false), path = [];
  const nb = tiles.map((_, i) => neighbors(i, size));
  const walk = (i, node, word) => {
    let n = node;
    for (const ch of tiles[i]) { n = n[ch]; if (!n) return; }
    word += tiles[i]; used[i] = true; path.push(i);
    if (n.$ && word.length >= minLen && !found.has(word)) found.set(word, path.slice());
    for (const j of nb[i]) if (!used[j]) walk(j, n, word);
    used[i] = false; path.pop();
  };
  for (let i = 0; i < tiles.length; i++) walk(i, dict.trie, '');
  return found;
}
