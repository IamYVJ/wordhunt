// Tunables. Networking uses the free public PeerJS signaling broker (0.peerjs.com);
// only the WebRTC handshake touches it, gameplay traffic is direct peer-to-peer.
// To self-host: `npx peerjs --port 9000 --path /wordhunt` and set host/port/path/secure here.
export const PEER_BROKER = { debug: 1 };
export const ROOM_ID_PREFIX = 'wordhunt-';
export const ROOM_CODE_LENGTH = 4;
export const ROOM_CODE_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const COUNTDOWN_MS = 3000;
export const SUBMIT_GRACE_MS = 3500;
export const RECONNECT = { baseDelayMs: 800, maxDelayMs: 8000, heartbeatMs: 5000, deadAfterMs: 14000 };
export const LS = { name: 'wh.name', token: 'wh.token', theme: 'wh.theme', daily: 'wh.daily', best: 'wh.best' };
