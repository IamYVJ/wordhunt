import { loadDict } from './dict.js';
import { MODES, SOLO_MODES, MULTI_MODES, dailySeed } from './modes.js';
import { LS } from './config.js';
import * as Store from './storage.js';
import { LocalSession, HostSession, ClientSession } from './session.js';
import { createTrace } from './trace.js';
import { wordOf } from './board.js';
import { scoreWord } from './scoring.js';
import { solve } from './solver.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['home', 'solo', 'join', 'lobby', 'game', 'results'];
let dict = null, session = null, cur = null; // cur = live round info
let screen = 'home';

// ---------------------------------------------------------------- helpers
function show(id) { screen = id; for (const s of SCREENS) $(s).hidden = s !== id; window.scrollTo(0, 0); }
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const myName = () => ($('name').value.trim() || 'Anonymous').slice(0, 16);
const disp = (w) => w.replace(/qu/g, 'Qu');
const modeMeta = (m) => `${m.size}×${m.size}${m.duration ? ' · ' + m.duration / 60 + ' min' : ' · untimed'}`.replace('0.5', '30s').replace('1 min', '1 min');
const metaOf = (m) => `${m.size}×${m.size} · ${m.duration ? (m.duration >= 60 ? m.duration / 60 + ' min' : m.duration + 's') : 'no clock'}`;

async function needDict() {
  if (dict) return dict;
  try { dict = await loadDict(); $('dictnote').textContent = ''; return dict; }
  catch { toast('Could not load the dictionary — check your connection'); throw new Error('dict'); }
}

// ---------------------------------------------------------------- navigation
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (!go) return;
  if (go === 'host') return startHost();
  show(go);
  if (go === 'join') $('code').focus();
});
$('brand').onclick = () => { if (screen === 'home') return; if (session && (screen === 'game' || screen === 'lobby') && !confirm('Leave this game?')) return; leave(); };
$('help').onclick = () => $('how').showModal();
$('theme').onclick = () => {
  const r = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const now = r.dataset.theme || (dark ? 'dark' : 'light'), next = now === 'dark' ? 'light' : 'dark';
  r.dataset.theme = next; Store.set(LS.theme, next);
};
$('name').value = Store.get(LS.name, '');
$('name').addEventListener('input', () => Store.set(LS.name, $('name').value.trim()));

function leave() {
  try { session?.leave(); } catch {}
  session = null; cur = null; clearInterval(tick); $('net').hidden = true; show('home');
}

// ---------------------------------------------------------------- solo
function modeRows(list, target, onPick, selected) {
  target.innerHTML = '';
  for (const m of list) {
    const b = document.createElement('button');
    b.className = 'row' + (m.id === selected ? ' sel' : '') + (onPick ? '' : ' static');
    b.innerHTML = `<b>${m.name}<span class="meta">${metaOf(m)}</span></b><small>${m.blurb}</small>${onPick ? '<i>→</i>' : ''}`;
    if (onPick) b.onclick = () => onPick(m);
    target.appendChild(b);
  }
}
modeRows(SOLO_MODES, $('solo-modes'), async (m) => {
  await needDict();
  if (m.daily) {
    const d = Store.getJSON(LS.daily);
    if (d && d.date === dailySeed()) return showDailyDone(d);
  }
  session = new LocalSession(dict, myName());
  bind(session); session.start(m.id);
});

function showDailyDone(d) {
  const text = `Word Hunt ${d.date.slice(6)} — ${d.score} pts, ${d.count} words`;
  if (navigator.share) navigator.share({ text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast('Result copied')).catch(() => {});
  toast(`You've played today's board: ${d.score} pts · ${d.count} words`);
}

// ---------------------------------------------------------------- host / join
async function startHost() {
  await needDict();
  session = new HostSession(dict, myName()); bind(session);
  $('code-show').textContent = '····';
  show('lobby'); renderLobby(session.state);
  session.ready.then(() => renderLobby(session.state));
}
$('join-go').onclick = async () => {
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) return ($('join-msg').textContent = 'Enter the four-letter code.');
  $('join-msg').textContent = 'Connecting…';
  await needDict();
  const s = new ClientSession(code, myName());
  try { await s.ready; } catch (e) { $('join-msg').textContent = e.message || 'Could not connect'; s.leave(); return; }
  $('join-msg').textContent = ''; session = s; bind(s); show('lobby'); onState(s.state);
};
$('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('join-go').click(); });
$('code-show').onclick = () => {
  const url = location.origin + location.pathname + '?room=' + session.code;
  (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => toast('Invite link copied'), () => toast('Code: ' + session.code));
};
$('leave').onclick = leave;
$('start').onclick = () => session.start();

function bind(s) {
  s.onState(onState);
  s.onStatus((st, msg) => {
    const n = $('net'); n.hidden = st === 'online';
    n.textContent = st === 'reconnecting' ? 'reconnecting…' : msg || 'offline';
    if (st === 'error' && !s.isHost) { toast(msg || 'Disconnected'); leave(); }
  });
}

function renderLobby(s) {
  if (!session?.isHost && !session?.you) return;
  const host = !!session.isHost;
  $('code-show').textContent = s.code || session.code;
  $('roster').innerHTML = s.players.map((p) =>
    `<li class="${p.connected ? '' : 'off'}">${esc(p.name)}${p.id === session.you ? ' <small>you</small>' : ''}${p.isHost ? ' <small>host</small>' : ''}${p.connected ? '' : ' <small>offline</small>'}<span class="sp"></span>${p.wins ? `<small>${p.wins} win${p.wins > 1 ? 's' : ''}</small>` : ''}${host && !p.isHost ? `<button class="x" data-kick="${p.id}" aria-label="Remove">×</button>` : ''}</li>`).join('');
  modeRows(MULTI_MODES, $('lobby-modes'), host ? (m) => session.setMode(m.id) : null, s.modeId);
  $('start').hidden = !host; $('wait').hidden = host;
}
$('roster').onclick = (e) => { const k = e.target.closest('[data-kick]'); if (k && session?.isHost) session.kick(k.dataset.kick); };

// ---------------------------------------------------------------- state routing
function onState(s) {
  if (s.phase === 'lobby') { if (screen !== 'lobby') show('lobby'); cur = null; clearInterval(tick); renderLobby(s); }
  else if (s.phase === 'play') {
    if (!cur || cur.round !== s.round) beginRound(s);
    else updateLive(s);
  } else if (s.phase === 'results') {
    if (screen !== 'results' || cur?.shownRound !== s.round) showResults(s);
  } else if (s.phase === 'menu') leave();
}

// ---------------------------------------------------------------- round
let tick = null, trace = null;
function beginRound(s) {
  const mode = MODES[s.modeId], now = performance.now();
  cur = {
    round: s.round, mode, tiles: s.tiles, size: s.size, started: false, over: false,
    startAt: now + s.startsIn, endAt: s.endsIn == null ? null : now + s.endsIn, order: [], coop: s.coop || [],
  };
  // mid-round rejoin: restore found words
  for (const w of session.words) cur.order.push(w);
  show('game');
  $('mode-name').textContent = mode.name;
  $('hud-l1').textContent = mode.duration ? 'Time' : 'Mode';
  $('hud-l2').textContent = mode.scoring === 'longest' ? 'Longest' : mode.scoring === 'coop' ? 'Team' : 'Score';
  $('finish').hidden = !!mode.duration;
  const b = $('board'); b.className = 'board s' + s.size;
  [...b.querySelectorAll('.tile')].forEach((t) => t.remove());
  s.tiles.forEach((t) => { const d = document.createElement('div'); d.className = 'tile' + (t === 'qu' ? ' qu' : ''); d.textContent = t === 'qu' ? 'Qu' : t; b.insertBefore(d, $('trail')); });
  b.classList.add('hide'); $('veil').className = 'veil'; $('current').textContent = ' '; $('current').className = 'current';
  renderFound(); renderHud();
  clearInterval(tick); tick = setInterval(frame, 120); frame();
}

function frame() {
  if (!cur) return;
  const now = performance.now();
  if (!cur.started) {
    const left = cur.startAt - now;
    if (left > 0) {
      const n = Math.ceil(left / 1000);
      const v = $('veil'); v.classList.add('show');
      if (cur.n !== n) { cur.n = n; $('veil-t').remove(); const sp = document.createElement('span'); sp.id = 'veil-t'; sp.textContent = n; v.appendChild(sp); }
      if (cur.endAt != null) $('timer').textContent = fmt(cur.endAt - cur.startAt);
      return;
    }
    cur.started = true; $('veil').classList.remove('show'); $('board').classList.remove('hide');
  }
  if (cur.endAt != null && !cur.over) {
    const left = cur.endAt - now;
    $('timer').textContent = fmt(left); $('timer').classList.toggle('low', left < 10000);
    if (left <= 0) endRound();
  } else if (cur.endAt == null) $('timer').textContent = '∞';
}

function endRound() {
  if (!cur || cur.over) return;
  cur.over = true; trace.clear(); $('timer').textContent = '0:00';
  const v = $('veil'); v.className = 'veil show wait'; v.innerHTML = '<span id="veil-t">Time</span>';
  session.submit();
}
$('finish').onclick = () => { if (confirm('Finish and reveal the board?')) endRound(); };

const live = () => cur && cur.started && !cur.over;
trace = createTrace($('board'), $('trail-line'), {
  getTiles: () => cur?.tiles || [], getSize: () => cur?.size || 4, enabled: live,
  onChange(path) {
    const el = $('current');
    $('board').querySelectorAll('.tile').forEach((t, i) => t.classList.toggle('on', path.includes(i)));
    if (path.length) { el.textContent = disp(wordOf(cur.tiles, path)); el.className = 'current'; }
    else if (!el.classList.contains('shake') && !/ok|bad/.test(el.className)) el.innerHTML = '&nbsp;';
  },
  onSubmit(path) { submitWord(path); },
});

function say(text, kind, path) {
  const el = $('current'); el.textContent = text; el.className = 'current ' + kind;
  if (kind === 'bad' || kind === 'dim') { void el.offsetWidth; el.classList.add('shake'); }
  const tiles = $('board').querySelectorAll('.tile');
  if (path) path.forEach((i) => tiles[i].classList.add(kind === 'ok' ? 'flash-ok' : 'flash-bad'));
  clearTimeout(say.t);
  say.t = setTimeout(() => { el.className = 'current'; el.innerHTML = '&nbsp;'; tiles.forEach((t) => t.classList.remove('flash-ok', 'flash-bad')); }, 650);
}

function submitWord(path) {
  if (!live()) return;
  const w = wordOf(cur.tiles, path), shown = disp(w);
  if (w.length < cur.mode.minLen) return say(w.length > 1 ? 'Too short' : ' ', 'dim');
  if (session.words.has(w) || cur.coop.some((x) => x.w === w)) return say('Already found', 'dim', path);
  if (!dict.has(w)) return say('Not a word', 'bad', path);
  session.found(w); cur.order.unshift(w);
  const pts = scoreWord(w);
  say(cur.mode.scoring === 'longest' ? shown : `${shown}  +${pts}`, 'ok', path);
  if (cur.mode.sprint) { const add = Math.max(1, w.length - 2) * 1000; cur.endAt += add; }
  renderFound(w); renderHud();
}

function myPoints() {
  const ws = [...session.words];
  if (cur.mode.scoring === 'longest') return ws.reduce((m, w) => Math.max(m, w.length), 0);
  if (cur.mode.scoring === 'coop') return new Set([...ws, ...cur.coop.map((x) => x.w)]).size && [...new Set([...ws, ...cur.coop.map((x) => x.w)])].reduce((s, w) => s + scoreWord(w), 0);
  return ws.reduce((s, w) => s + scoreWord(w), 0);
}
function renderHud() {
  if (!cur) return;
  $('score').textContent = myPoints();
  const s = session.state, others = (s.players || []).length > 1;
  $('who').textContent = others ? s.players.map((p) => `${p.name} ${p.count}`).join(' · ') : '';
}
function renderFound(newest) {
  const list = cur.mode.scoring === 'coop' ? [...new Set([...cur.order, ...cur.coop.map((x) => x.w)])] : cur.order;
  $('found-label').textContent = `Found · ${list.length}`;
  $('found').innerHTML = list.map((w) => `<span class="${w === newest ? 'new' : ''}">${disp(w)}<sup>${scoreWord(w)}</sup></span>`).join('');
}
function updateLive(s) {
  if (!cur) return;
  cur.coop = s.coop || [];
  renderHud(); if (cur.mode.scoring === 'coop') renderFound();
}

// ---------------------------------------------------------------- results
function showResults(s) {
  clearInterval(tick); if (cur) cur.shownRound = s.round;
  const mode = MODES[s.modeId], res = s.results;
  const tiles = s.tiles, size = s.size, you = session.you || 'me';
  show('results'); if (cur) cur.shownRound = s.round; else cur = { shownRound: s.round, round: s.round };
  const solo = !!session.isSolo;
  $('res-sub').textContent = mode.name + (s.players?.length > 1 ? ' · round ' + s.round : '');
  const me = res.players.find((p) => p.id === you) || res.players[0];
  $('res-title').textContent = solo ? `${me.score} ${mode.scoring === 'longest' ? 'letters' : 'points'}` : res.team != null ? `Team ${res.team}` : me.rank === 1 && res.players.length > 1 ? 'You won' : 'Results';
  $('standings').innerHTML = res.players.map((p) => {
    const sp = s.players.find((x) => x.id === p.id);
    const name = res.players.length > 1 ? `<button type="button" class="who" data-pid="${esc(p.id)}">${esc(p.name)}</button>` : esc(p.name);
    return `<li class="${p.id === you ? 'me' : ''} ${p.rank === 1 ? 'first' : ''}"><span class="rk">${p.rank}</span><span class="nm">${name}<small>${p.words.length} words${p.longest ? ' · longest ' + p.longest : ''}${sp && s.players.length > 1 && mode.scoring !== 'coop' ? ' · total ' + sp.total : ''}</small></span><span class="sc">${p.score}</span></li>`;
  }).join('');
  cur.res = res; cur.me = me.id;
  showWords(me.id);
  // solve the board to show what was missed
  const all = solve(tiles, size, dict, mode.minLen);
  cur.all = all;
  const got = new Set(me.words.map((x) => x.w));
  const missed = [...all.keys()].filter((w) => !got.has(w)).sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
  $('res-l2').textContent = `What you missed · ${missed.length} of ${all.size}`;
  $('missed').innerHTML = missed.slice(0, 60).map((w) => `<span class="miss" data-w="${w}">${disp(w)}</span>`).join('') + (missed.length > 60 ? `<span class="fine">+${missed.length - 60} more</span>` : '');
  const mini = $('mini'); mini.className = 'board mini s' + size;
  mini.querySelectorAll('.tile').forEach((t) => t.remove());
  tiles.forEach((t) => { const d = document.createElement('div'); d.className = 'tile' + (t === 'qu' ? ' qu' : ''); d.textContent = t === 'qu' ? 'Qu' : t; mini.insertBefore(d, mini.querySelector('svg')); });
  $('mini-line').setAttribute('points', '');
  cur.mini = { tiles, size };

  const a = $('res-actions'); a.innerHTML = '';
  const add = (t, fn, ghost) => { const b = document.createElement('button'); b.className = 'btn' + (ghost ? ' ghost' : ''); b.textContent = t; b.onclick = fn; a.appendChild(b); };
  if (solo) {
    if (mode.daily) {
      Store.setJSON(LS.daily, { date: dailySeed(), score: me.score, count: me.words.length });
      add('Share result', () => showDailyDone(Store.getJSON(LS.daily)));
    } else add('Play again', () => session.start(mode.id));
    add('Menu', leave, true);
  } else if (session.isHost) {
    add('Play again', () => session.start());
    add('Back to lobby', () => session.toLobby(), true);
    add('Leave', leave, true);
  } else {
    const p = document.createElement('p'); p.className = 'fine'; p.textContent = 'Waiting for the host to start the next round…'; a.appendChild(p);
    add('Leave', leave, true);
  }
}
// post-game: whose words are listed (yours by default; click a name to switch)
function showWords(pid) {
  const p = cur.res.players.find((x) => x.id === pid); if (!p) return;
  $('res-l1').textContent = p.id === cur.me ? 'Your words' : `${p.name}’s words`;
  $('my-words').innerHTML = p.words.slice().sort((a, b) => b.w.length - a.w.length || (a.w < b.w ? -1 : 1)).map((x) => `<span class="mine ${x.dup ? 'dup' : ''}" data-w="${x.w}">${disp(x.w)}<sup>${x.pts}</sup></span>`).join('') || '<span class="fine">None this round.</span>';
  $('standings').querySelectorAll('.who').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pid === pid)));
}
$('standings').addEventListener('click', (e) => {
  const pid = e.target.closest('li')?.querySelector('.who')?.dataset.pid; if (!pid || !cur?.res) return;
  showWords(pid);
  $('mini').querySelectorAll('.tile').forEach((t) => t.classList.remove('hi'));
  $('mini-line').setAttribute('points', '');
});
$('results').addEventListener('click', (e) => {
  const w = e.target.closest('[data-w]')?.dataset.w; if (!w || !cur?.all) return;
  const path = cur.all.get(w) || null, { size } = cur.mini;
  const tiles = $('mini').querySelectorAll('.tile');
  tiles.forEach((t, i) => t.classList.toggle('hi', !!path && path.includes(i)));
  $('mini-line').setAttribute('points', path ? path.map((i) => `${((i % size) + 0.5) / size * 100},${(Math.floor(i / size) + 0.5) / size * 100}`).join(' ') : '');
  $('mini').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});

// ---------------------------------------------------------------- boot
needDict().catch(() => {});
const room = new URLSearchParams(location.search).get('room');
if (room) { $('code').value = room.slice(0, 4).toUpperCase(); show('join'); }
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
