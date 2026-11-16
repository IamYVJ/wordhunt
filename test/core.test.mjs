import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decode, encode, build } from '../js/dict.js';
import { rollBoard, generateBoard, neighbors, pathFor } from '../js/board.js';
import { solve } from '../js/solver.js';
import { scoreWord, computeResults } from '../js/scoring.js';
import { MODES } from '../js/modes.js';

const dict = build(decode(readFileSync(new URL('../data/words.txt', import.meta.url), 'utf8')));

test('dict round trip', () => {
  const s = ['apple', 'apply', 'banana'];
  assert.deepEqual(decode(encode(s)), s);
  assert.ok(dict.has('hello'));
});
test('board deterministic and sized', () => {
  assert.deepEqual(rollBoard('x', 4), rollBoard('x', 4));
  assert.equal(rollBoard('x', 5).length, 25);
});
test('neighbors', () => { assert.equal(neighbors(0, 4).length, 3); assert.equal(neighbors(5, 4).length, 8); });
test('pathFor: reuse, adjacency, Qu', () => {
  const t = ['c', 'a', 't', 's', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'];
  assert.equal(pathFor(t, 4, 'cats').length, 4);
  assert.equal(pathFor(t, 4, 'cac'), null);
  assert.equal(pathFor(t, 4, 'cts'), null);
  const q = ['qu', 'i', 't', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'];
  assert.deepEqual(pathFor(q, 4, 'quit'), [0, 1, 2]);
});
test('solver agrees with pathFor; gate yields rich boards', () => {
  const tiles = generateBoard('seed1', 4, dict);
  const all = solve(tiles, 4, dict);
  assert.ok(all.size >= 40);
  for (const [w, p] of all) {
    assert.ok(dict.has(w));
    assert.ok(pathFor(tiles, 4, w), w);
    assert.equal(p.map((i) => tiles[i]).join(''), w);
  }
});
test('scoring table', () => {
  assert.deepEqual(['abc', 'abcd', 'abcde', 'abcdef', 'abcdefg', 'abcdefgh'].map(scoreWord), [1, 1, 2, 3, 5, 11]);
});
test('unique cancels duplicates, forged words dropped', () => {
  const tiles = generateBoard('seed1', 4, dict), all = [...solve(tiles, 4, dict).keys()];
  const [a, b, c] = all;
  const r = computeResults(MODES.unique, [{ id: 1, name: 'A', words: [a, b, 'zzzzzz'] }, { id: 2, name: 'B', words: [a, c] }], tiles, 4, dict);
  const A = r.players.find((p) => p.id === 1);
  assert.equal(A.words.length, 2);
  assert.ok(A.words.find((x) => x.w === a).dup);
});
test('board generation speed', () => {
  const t0 = Date.now();
  for (let i = 0; i < 30; i++) generateBoard('s' + i, 4, dict);
  assert.ok(Date.now() - t0 < 5000);
});
