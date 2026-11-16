// session.js — one API for solo, host and client play.
//   session.state            latest public state (see viewOf)
//   session.words            Set of words this player has found this round
//   session.onState(fn)      subscribe to state changes
//   session.onStatus(fn)     subscribe to connection status ('online'|'reconnecting'|'error', msg)
//   session.found(word)      record a locally-validated word
//   session.submit()         hand in the round (at time-up)
// Host-only: setMode, start, toLobby, kick.  Everyone: leave().

import { PEER_BROKER, ROOM_ID_PREFIX, ROOM_CODE_LENGTH, ROOM_CODE_CHARSET, COUNTDOWN_MS, SUBMIT_GRACE_MS, RECONNECT } from './config.js';
import { MODES, dailySeed } from './modes.js';
import { generateBoard, } from './board.js';
import { computeResults, validate } from './scoring.js';
import { randomSeed } from './rng.js';
import * as Store from './storage.js';

class Base {
  constructor() { this.words = new Set(); this._s = []; this._t = []; this.state = null; this.status = 'online'; }
  onState(fn) { this._s.push(fn); }
  onStatus(fn) { this._t.push(fn); }
  _emit() { for (const f of this._s) f(this.state); }
  _status(s, msg) { this.status = s; for (const f of this._t) f(s, msg); }
  leave() {}
}

// ----------------------------------------------------------------- solo
export class LocalSession extends Base {
  constructor(dict, name) {
    super(); this.dict = dict; this.name = name || 'You'; this.round = 0; this.isSolo = true;
    this.state = { phase: 'menu', round: 0, players: [] };
  }
  start(modeId, seed) {
    const mode = MODES[modeId];
    seed = seed || (mode.daily ? dailySeed() : randomSeed());
    this.words = new Set(); this.round++;
    const tiles = generateBoard(seed, mode.size, this.dict, mode.minLen);
    this.state = { phase: 'play', round: this.round, modeId, seed, tiles, size: mode.size, startsIn: COUNTDOWN_MS, endsIn: mode.duration ? COUNTDOWN_MS + mode.duration * 1000 : null,
      players: [{ id: 'me', name: this.name, count: 0, connected: true }], coop: [] };
    this._emit();
  }
  found(w) { this.words.add(w); }
  submit() {
    if (this.state.phase !== 'play') return;
    const mode = MODES[this.state.modeId];
    const results = computeResults(mode, [{ id: 'me', name: this.name, words: [...this.words] }], this.state.tiles, this.state.size, this.dict);
    this.state = { ...this.state, phase: 'results', results };
    this._emit();
  }
  toMenu() { this.state = { phase: 'menu', round: this.round, players: [] }; this._emit(); }
}

// ----------------------------------------------------------------- host
const newCode = () => { let s = ''; for (let i = 0; i < ROOM_CODE_LENGTH; i++) s += ROOM_CODE_CHARSET[Math.floor(Math.random() * ROOM_CODE_CHARSET.length)]; return s; };

export class HostSession extends Base {
  constructor(dict, name) {
    super(); this.dict = dict; this.isHost = true; this.you = 'host';
    this.code = newCode(); this.phase = 'lobby'; this.modeId = 'classic'; this.round = 0;
    this.players = new Map([['host', { id: 'host', name, token: 'host', conn: null, connected: true, words: new Set(), submitted: false, total: 0, wins: 0, isHost: true }]]);
    this.coop = []; this.results = null; this.tiles = null; this.ready = new Promise((r) => { this._ready = r; });
    this._createPeer();
    this.state = this._view();
  }
  _createPeer() {
    const peer = new Peer(ROOM_ID_PREFIX + this.code, PEER_BROKER);
    this.peer = peer;
    peer.on('open', () => { this._status('online'); this._ready(this.code); });
    peer.on('connection', (c) => this._onConn(c));
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') { this.code = newCode(); try { peer.destroy(); } catch {} this._createPeer(); }
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') this._status('reconnecting', 'Lost the signaling server');
      else this._status('error', e.type);
    });
    peer.on('disconnected', () => { if (!this.closed) { this._status('reconnecting'); try { peer.reconnect(); } catch {} } });
  }
  _onConn(conn) {
    let player = null;
    conn.on('data', (m) => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        const name = String(m.name || 'Player').slice(0, 16);
        player = [...this.players.values()].find((p) => p.token === m.token && !p.isHost);
        if (player) { try { player.conn?.close(); } catch {} player.conn = conn; player.connected = true; player.name = name; }
        else {
          player = { id: 'p' + Math.random().toString(36).slice(2, 7), name, token: m.token, conn, connected: true, words: new Set(), submitted: false, total: 0, wins: 0 };
          this.players.set(player.id, player);
        }
        conn.send({ t: 'welcome', you: player.id, state: this._view(), mine: [...player.words] });
        this._changed();
      } else if (!player) return;
      else if (m.t === 'ping') conn.send({ t: 'pong' });
      else if (m.t === 'found') this._found(player, String(m.w || ''));
      else if (m.t === 'submit') { for (const w of (m.words || []).slice(0, 500)) player.words.add(String(w)); player.submitted = true; this._maybeFinish(); }
    });
    const drop = () => { if (player && player.conn === conn) { player.connected = false; player.conn = null; this._changed(); this._maybeFinish(); } };
    conn.on('close', drop); conn.on('error', drop);
  }
  _found(p, w) {
    if (this.phase !== 'play') return;
    const mode = MODES[this.modeId];
    if (!validate(w, this.tiles, mode.size, this.dict, mode.minLen)) return;
    if (mode.scoring === 'coop') { if (this.coop.some((x) => x.w === w)) return; this.coop.push({ w, by: p.id }); }
    p.words.add(w); this._changed();
  }
  // host's own actions
  found(w) { this._found(this.players.get('host'), w); this.words.add(w); }
  submit() { const h = this.players.get('host'); for (const w of this.words) h.words.add(w); h.submitted = true; this._maybeFinish(); }
  setMode(id) { if (MODES[id]?.multi && this.phase !== 'play') { this.modeId = id; this._changed(); } }
  start() {
    if (this.phase === 'play') return;
    const mode = MODES[this.modeId];
    this.round++; this.coop = []; this.results = null; this.words = new Set();
    this.seed = randomSeed();
    this.tiles = generateBoard(this.seed, mode.size, this.dict, mode.minLen);
    for (const p of this.players.values()) { p.words = new Set(); p.submitted = !p.connected; }
    this.phase = 'play'; this.startAt = Date.now() + COUNTDOWN_MS; this.endAt = this.startAt + mode.duration * 1000;
    clearTimeout(this._fin); this._fin = setTimeout(() => this._finish(), this.endAt - Date.now() + SUBMIT_GRACE_MS);
    this._changed(true);
  }
  _maybeFinish() { if (this.phase === 'play' && [...this.players.values()].every((p) => p.submitted || !p.connected) && Date.now() >= this.endAt - 1500) this._finish(); }
  _finish() {
    if (this.phase !== 'play') return;
    clearTimeout(this._fin);
    const mode = MODES[this.modeId];
    const list = [...this.players.values()].map((p) => ({ id: p.id, name: p.name, words: [...p.words] }));
    this.results = computeResults(mode, list, this.tiles, mode.size, this.dict);
    for (const r of this.results.players) {
      const p = this.players.get(r.id); if (!p) continue;
      p.total += r.score; if (r.rank === 1 && mode.scoring !== 'coop' && this.players.size > 1) p.wins++;
    }
    this.phase = 'results'; this._changed(true);
  }
  toLobby() { if (this.phase === 'results') { this.phase = 'lobby'; this._changed(); } }
  kick(id) { const p = this.players.get(id); if (!p || p.isHost) return; try { p.conn?.send({ t: 'kicked' }); setTimeout(() => p.conn?.close(), 100); } catch {} this.players.delete(id); this._changed(); }
  _view() {
    const mode = MODES[this.modeId], now = Date.now(), play = this.phase !== 'lobby';
    return {
      code: this.code, phase: this.phase, modeId: this.modeId, round: this.round,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, connected: p.connected, count: p.words.size, total: p.total, wins: p.wins, isHost: !!p.isHost })),
      tiles: play ? this.tiles : null, size: mode.size,
      startsIn: this.phase === 'play' ? Math.max(0, this.startAt - now) : 0,
      endsIn: this.phase === 'play' ? this.endAt - now : 0,
      coop: this.coop, results: this.phase === 'results' ? this.results : null,
    };
  }
  _changed(now) {
    this.state = this._view(); this._emit();
    if (now) return this._broadcast();
    if (!this._bt) this._bt = setTimeout(() => { this._bt = null; this._broadcast(); }, 80);
  }
  _broadcast() {
    const st = this._view();
    for (const p of this.players.values()) if (p.conn && p.connected) { try { p.conn.send({ t: 'state', state: st }); } catch {} }
  }
  leave() { this.closed = true; clearTimeout(this._fin); for (const p of this.players.values()) { try { p.conn?.close(); } catch {} } try { this.peer.destroy(); } catch {} }
}

// ----------------------------------------------------------------- client
export class ClientSession extends Base {
  constructor(code, name) {
    super(); this.code = code.toUpperCase(); this.name = name; this.you = null; this.attempt = 0; this.everConnected = false;
    this.state = { phase: 'joining', players: [], code: this.code };
    this.ready = new Promise((res, rej) => { this._res = res; this._rej = rej; });
    this._connect();
  }
  _connect() {
    if (this.closed) return;
    try { this.peer?.destroy(); } catch {}
    clearInterval(this._hb);
    const peer = new Peer(PEER_BROKER); this.peer = peer;
    peer.on('open', () => {
      const conn = peer.connect(ROOM_ID_PREFIX + this.code, { reliable: true }); this.conn = conn;
      const to = setTimeout(() => { if (!conn.open) { try { conn.close(); } catch {} this._retry('timeout'); } }, 9000);
      conn.on('open', () => { clearTimeout(to); conn.send({ t: 'hello', name: this.name, token: Store.token() }); });
      conn.on('data', (m) => this._data(m));
      conn.on('close', () => this._retry('closed')); conn.on('error', () => this._retry('error'));
    });
    peer.on('error', (e) => {
      if (e.type === 'peer-unavailable') { if (!this.everConnected) { this.closed = true; this._rej(new Error('Room not found')); this._status('error', 'Room not found'); } else this._retry('gone'); }
      else this._retry(e.type);
    });
  }
  _retry() {
    if (this.closed || this._rt) return;
    this._status('reconnecting');
    const d = Math.min(RECONNECT.maxDelayMs, RECONNECT.baseDelayMs * 2 ** this.attempt++);
    this._rt = setTimeout(() => { this._rt = null; this._connect(); }, d);
  }
  _data(m) {
    this.lastRx = Date.now();
    if (m.t === 'welcome') {
      this.you = m.you; this.everConnected = true; this.attempt = 0; this._res(); this._status('online');
      this._apply(m.state);
      for (const w of m.mine || []) this.words.add(w);
      clearInterval(this._hb);
      this._hb = setInterval(() => {
        if (Date.now() - this.lastRx > RECONNECT.deadAfterMs) { try { this.conn.close(); } catch {} return; }
        try { this.conn.send({ t: 'ping' }); } catch {}
      }, RECONNECT.heartbeatMs);
    } else if (m.t === 'state') this._apply(m.state);
    else if (m.t === 'kicked') { this.closed = true; this._status('error', 'You were removed from the room'); this.leave(); }
  }
  _apply(s) {
    if (!this.state || s.round !== this.state.round || s.phase === 'lobby') { if (s.round !== this.state?.round) this.words = new Set(); }
    this.state = s; this._emit();
  }
  found(w) { this.words.add(w); try { this.conn.send({ t: 'found', w }); } catch {} }
  submit() { try { this.conn.send({ t: 'submit', words: [...this.words] }); } catch {} }
  leave() { this.closed = true; clearInterval(this._hb); clearTimeout(this._rt); try { this.peer?.destroy(); } catch {} }
}
