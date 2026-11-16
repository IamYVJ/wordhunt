// Mode registry. scoring: classic | unique | longest | coop
export const MODES = {
  classic: { id: 'classic', name: 'Classic', blurb: 'Three minutes. Find as many words as you can.', size: 4, minLen: 3, duration: 180, scoring: 'classic', solo: true, multi: true },
  unique: { id: 'unique', name: 'Unique', blurb: 'Words found by more than one player score nothing. Be original.', size: 4, minLen: 3, duration: 180, scoring: 'unique', solo: false, multi: true },
  longest: { id: 'longest', name: 'Longest', blurb: 'Two minutes. Only your longest word counts.', size: 4, minLen: 3, duration: 120, scoring: 'longest', solo: true, multi: true },
  big: { id: 'big', name: 'Big Board', blurb: 'A 5×5 grid, four minutes, words of four letters or more.', size: 5, minLen: 4, duration: 240, scoring: 'classic', solo: true, multi: true },
  coop: { id: 'coop', name: 'Co-op', blurb: 'One shared list. Everyone plays against the board.', size: 4, minLen: 3, duration: 180, scoring: 'coop', solo: false, multi: true },
  sprint: { id: 'sprint', name: 'Sprint', blurb: 'Sixty seconds, and every word buys you more time.', size: 4, minLen: 3, duration: 60, scoring: 'classic', solo: true, multi: false, sprint: true },
  zen: { id: 'zen', name: 'Zen', blurb: 'No clock. Find them all, or reveal what you missed.', size: 4, minLen: 3, duration: null, scoring: 'classic', solo: true, multi: false },
  daily: { id: 'daily', name: 'Daily', blurb: 'One shared board per day. One attempt.', size: 4, minLen: 3, duration: 180, scoring: 'classic', solo: true, multi: false, daily: true },
};
export const SOLO_MODES = Object.values(MODES).filter((m) => m.solo);
export const MULTI_MODES = Object.values(MODES).filter((m) => m.multi);
export const dailySeed = (d = new Date()) =>
  'daily-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
