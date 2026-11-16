// trace.js — pointer drag + keyboard input over the board.
import { isAdjacent, neighbors, pathFor } from './board.js';

export function createTrace(boardEl, line, { getTiles, getSize, enabled, onChange, onSubmit }) {
  let path = [], dragging = false, typed = '';

  const cell = (e) => {
    const size = getSize(), r = boardEl.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * size, y = (e.clientY - r.top) / r.height * size;
    const c = Math.floor(x), rr = Math.floor(y);
    if (c < 0 || rr < 0 || c >= size || rr >= size) return -1;
    // only register near the tile centre so diagonal moves are forgiving
    if (Math.hypot(x - c - 0.5, y - rr - 0.5) > 0.42) return -1;
    return rr * size + c;
  };
  const draw = () => {
    const size = getSize();
    line.setAttribute('points', path.map((i) => `${((i % size) + 0.5) / size * 100},${(Math.floor(i / size) + 0.5) / size * 100}`).join(' '));
    onChange(path);
  };
  const add = (i) => {
    if (i < 0) return;
    const last = path[path.length - 1];
    if (i === last) return;
    if (path.length > 1 && i === path[path.length - 2]) { path.pop(); draw(); return; }
    if (path.includes(i)) return;
    if (path.length && !isAdjacent(last, i, getSize())) return;
    path.push(i); draw();
  };
  const finish = () => { const p = path; path = []; line.setAttribute('points', ''); onChange(path); if (p.length) onSubmit(p); };

  boardEl.addEventListener('pointerdown', (e) => {
    if (!enabled()) return; typed = '';
    dragging = true; path = []; boardEl.setPointerCapture(e.pointerId); add(cell(e)); e.preventDefault();
  });
  boardEl.addEventListener('pointermove', (e) => { if (dragging) add(cell(e)); });
  const up = () => { if (!dragging) return; dragging = false; finish(); };
  boardEl.addEventListener('pointerup', up); boardEl.addEventListener('pointercancel', () => { dragging = false; path = []; draw(); });

  document.addEventListener('keydown', (e) => {
    if (!enabled() || e.ctrlKey || e.metaKey || e.altKey || document.activeElement?.tagName === 'INPUT') return;
    if (e.key === 'Enter') { e.preventDefault(); if (path.length) { const p = path; path = []; typed = ''; line.setAttribute('points', ''); onChange([]); onSubmit(p, true); } return; }
    if (e.key === 'Escape') { typed = ''; path = []; draw(); return; }
    if (e.key === 'Backspace') typed = typed.slice(0, -1);
    else if (/^[a-zA-Z]$/.test(e.key)) typed += e.key.toLowerCase();
    else return;
    e.preventDefault();
    path = typed ? pathFor(getTiles(), getSize(), typed) || [] : [];
    draw();
  });
  return { clear() { path = []; typed = ''; line.setAttribute('points', ''); onChange([]); } };
}
