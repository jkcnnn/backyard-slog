// Screens for the imported game: loading the APK, and the level map (tours, pages, levels, stars).
import * as A from './assets.js';
import { importApk, hasFiles } from './importer.js';
import { clearAll } from './store.js';
import { esc } from '../util.js';

const $ = id => document.getElementById(id);
const STARS_KEY = 'backyard-slog-stars';
// Level types this build plays; the rest show as coming soon.
const PLAYABLE = new Set(['chase', 'slog', 'boundaries', 'sixes', 'no_dots', 'survive', 'consecutive_boundaries', 'consecutive_sixes']);

let H = {}, levels = null, tab = 0, sel = null;
const loadStars = () => { try { return JSON.parse(localStorage.getItem(STARS_KEY)) || {}; } catch (e) { return {}; } };
export function saveStars(id, n) {
  const s = loadStars(); if ((s[id] || 0) < n) { s[id] = n; try { localStorage.setItem(STARS_KEY, JSON.stringify(s)); } catch (e) { /* private mode */ } }
}

export function initSc2Screens(hooks) {
  H = hooks;
  $('apkfile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    $('lbar').hidden = false; $('lmsg').textContent = 'Unpacking…';
    try {
      const n = await importApk(f, p => { $('lfill').style.width = Math.round(p * 100) + '%'; });
      $('lmsg').textContent = `Loaded ${n} files.`;
      levels = null; await showLevels();
    } catch (err) { $('lmsg').textContent = err.message; }
    e.target.value = '';
  });
  $('ltabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { tab = +b.dataset.i; sel = null; renderLevels(); } });
  $('lgrid').addEventListener('click', e => { const b = e.target.closest('.lv'); if (b) { sel = b.dataset.id; renderLevels(); } });
  $('lfiles').addEventListener('click', async () => {
    if (confirm('Remove the game files from this phone? You can load the APK again any time.')) { await clearAll(); location.reload(); }
  });
}

// Start pressed: load the game files if needed, otherwise the levels.
export async function enter() {
  if (await hasFiles()) await showLevels(); else showOnly('loadv');
}

function showOnly(id) {
  document.querySelectorAll('.scr').forEach(s => { s.hidden = s.id !== id; });
}

async function pages() {
  if (levels) return levels;
  const L = await A.json('assets/json/levelsData.json');
  levels = [];
  for (const tour of L) for (const pg of tour.pages) levels.push({ name: pg.name, tour: tour.name, levels: pg.levels.filter(l => l.type !== 'tutorial') });
  return levels;
}

export async function showLevels() {
  await pages();
  showOnly('levelsv');
  renderLevels();
}

function renderLevels() {
  const st = loadStars(), pg = levels[tab];
  $('ltabs').innerHTML = levels.slice(0, 3).map((p, i) => `<button role="tab" data-i="${i}" aria-selected="${i === tab}">${esc(p.name)}</button>`).join('');
  if (!sel || !pg.levels.some(l => l.id === sel)) sel = (pg.levels.find(l => PLAYABLE.has(l.type) && !st[l.id]) || pg.levels[0]).id;
  $('lgrid').innerHTML = pg.levels.map(l => `<button class="lv${PLAYABLE.has(l.type) ? '' : ' soon'}" data-id="${l.id}" aria-pressed="${l.id === sel}">
    <b>${l.number}</b><small>${esc(l.name)}</small><span class="st">${'★'.repeat(st[l.id] || 0)}${'☆'.repeat(3 - (st[l.id] || 0))}</span></button>`).join('');
  const l = pg.levels.find(x => x.id === sel);
  const ok = PLAYABLE.has(l.type);
  $('linfo').innerHTML = `<h3>${esc(l.name)}</h3><p>${esc(l.description)}</p><p class="goal">${esc(goal(l))}</p>
    ${ok ? '<button class="big" id="lplay">Play</button>' : '<p>This kind of level is coming in a later update.</p>'}`;
  if (ok) $('lplay').addEventListener('click', () => H.play(l));
}

export function goal(l) {
  const s = l.stars || {}, u = (s.unit || '').replace('_', ' '), ov = `${l.overs} over${l.overs === '1' ? '' : 's'}`;
  if (l.type === 'chase') return `Chase ${l.target} in ${ov}. Stars for doing it in ${s.one}, ${s.two} or ${s.three} balls.`;
  return `${ov}. Stars at ${s.one}, ${s.two} and ${s.three} ${u}.`;
}
