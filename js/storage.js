import { LS } from './config.js';

export const get = (k, d = null) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
export const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
export const getJSON = (k, d = null) => { try { return JSON.parse(get(k)) ?? d; } catch { return d; } };
export const setJSON = (k, v) => set(k, JSON.stringify(v));

export function token() {
  let t = get(LS.token);
  if (!t) { t = Math.random().toString(36).slice(2) + Date.now().toString(36); set(LS.token, t); }
  return t;
}
