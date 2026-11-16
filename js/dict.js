// Dictionary: front-coded word list, decoded into a Set + prefix trie.
// Works in both browser and Node.
export function encode(list) {
  let prev = '', out = [];
  for (const w of list) {
    let n = 0; while (n < prev.length && n < w.length && prev[n] === w[n]) n++;
    out.push(n.toString(36) + w.slice(n)); prev = w;
  }
  return out.join('\n');
}
export function decode(text) {
  const out = []; let prev = '';
  for (const line of text.split('\n')) {
    if (!line) continue;
    const w = prev.slice(0, parseInt(line[0], 36)) + line.slice(1);
    out.push(w); prev = w;
  }
  return out;
}
export function build(list) {
  const set = new Set(list), trie = {};
  for (const w of list) {
    let n = trie;
    for (let i = 0; i < w.length; i++) n = n[w[i]] || (n[w[i]] = {});
    n.$ = 1;
  }
  return { set, trie, has: (w) => set.has(w) };
}
let _p = null;
export function loadDict(url = 'data/words.txt') {
  return _p || (_p = fetch(url).then((r) => { if (!r.ok) throw new Error('dict'); return r.text(); })
    .then((t) => build(decode(t))).catch((e) => { _p = null; throw e; }));
}
