// One versioned save, kept in this browser's localStorage. Later phases add to it:
// team (team and captain creator), league (season progress), stadiums (custom venues).
// When the shape changes, bump VERSION and add a step to migrate().
import { MATCH_DEFAULTS } from './config.js';

const KEY = 'backyard-slog-save';
export const VERSION = 1;
const CODE_PREFIX = 'BYS1:';

export function defaults() {
  return {
    v: VERSION,
    settings: { opp: 0, ov: MATCH_DEFAULTS.overs, wk: MATCH_DEFAULTS.wickets, muted: false },
    record: { w: 0, l: 0, t: 0 },
    team: null,
    league: null,
    stadiums: [],
  };
}

export function migrate(raw) {
  const base = defaults();
  if (!raw || typeof raw !== 'object') return base;
  // v1 is the first version; future versions convert older shapes here, step by step.
  return {
    ...base, ...raw, v: VERSION,
    settings: { ...base.settings, ...(raw.settings || {}) },
    record: { ...base.record, ...(raw.record || {}) },
  };
}

let data = null;

export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
  data = migrate(raw);
  return data;
}

export function get() { return data || load(); }

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(get())); return true; } catch (e) { return false; }
}

// Backup code: the whole save as text, safe to paste into a note or message.
export function exportCode() {
  const json = JSON.stringify(get());
  return CODE_PREFIX + btoa(unescape(encodeURIComponent(json)));
}

// Returns true when the code was valid and the save was replaced.
export function importCode(code) {
  const s = String(code || '').trim();
  if (!s.startsWith(CODE_PREFIX)) return false;
  try {
    const raw = JSON.parse(decodeURIComponent(escape(atob(s.slice(CODE_PREFIX.length)))));
    if (!raw || typeof raw !== 'object' || !raw.settings) return false;
    data = migrate(raw);
    save();
    return true;
  } catch (e) { return false; }
}
