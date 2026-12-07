// Screens: home, quick-match setup, help, settings, pause, scorecards, end of match.
// Each screen fits a landscape phone with no scrolling; only one shows at a time.
// Screens never change game state themselves: they call the actions passed to initScreens().
import { TEAMS } from '../data/teams.js';
import { OVER_CHOICES, WICKET_CHOICES } from '../config.js';
import { oversText } from '../engine/innings.js';
import { esc } from '../util.js';
import * as store from '../save.js';

const $ = id => document.getElementById(id);
const SCREENS = ['splash', 'home', 'setup', 'help', 'settings', 'pausev', 'cardv', 'endv', 'loadv', 'levelsv'];
let A = {};          // actions from game.js
let cardGo = null;   // what Continue on the scorecard does

export function initScreens(actions) {
  A = actions;
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go === 'home' ? 'home' : b.dataset.go)));
  $('start').addEventListener('click', () => A.start());
  $('qm').addEventListener('click', showSetup);
  $('teams').addEventListener('click', e => {
    const b = e.target.closest('.team'); if (!b) return;
    store.get().settings.opp = +b.dataset.i; store.save();
    $('teams').querySelectorAll('.team').forEach(x => x.setAttribute('aria-checked', x === b));
  });
  segment('sov', 'ov'); segment('swk', 'wk');
  $('play').addEventListener('click', () => A.play());
  $('resume').addEventListener('click', () => A.resume());
  $('restart').addEventListener('click', () => A.play());
  $('quit').addEventListener('click', () => A.quit());
  $('pause').addEventListener('click', () => A.openMenu());
  $('skip').addEventListener('click', () => A.skip());
  $('eagain').addEventListener('click', () => A.play());
  $('emenu').addEventListener('click', () => A.quit());
  $('cgo').addEventListener('click', () => { $('cardv').hidden = true; const go = cardGo; cardGo = null; A.cardDone(go); });
  $('mute').addEventListener('click', () => A.toggleMute());
  $('ssound').addEventListener('click', e => { const b = e.target.closest('button'); if (b && (b.dataset.v === '1') === store.get().settings.muted) A.toggleMute(); });
  $('bexport').addEventListener('click', backupExport);
  $('bimport').addEventListener('click', backupImport);
  ['bl', 'br'].forEach(id => $(id).addEventListener('pointerdown', e => { e.preventDefault(); A.shot(id === 'bl' ? 'leg' : 'off'); }));
  tabs('ctabs', 'cbody'); tabs('etabs', 'ebody');
}

export function setInMatch(on) { $('stage').classList.toggle('idle', !on); }
function show(id) {
  SCREENS.forEach(s => { $(s).hidden = s !== id; });
  if (id === 'home') renderHome();
  if (id === 'settings') renderSettings();
}
export const showHome = () => show('home');
export const showPause = () => show('pausev');
export function hideOverlays() { SCREENS.forEach(s => { $(s).hidden = true; }); }
export const anyOpen = () => SCREENS.some(s => !$(s).hidden);
export const cardOpen = () => !$('cardv').hidden;
export const showCardAgain = () => show('cardv');

function segment(id, key) {
  $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    store.get().settings[key] = +b.dataset.v; store.save();
    $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  });
}

// ---------- home ----------
function renderHome() {
  const R = store.get().record, played = R.w + R.l + R.t;
  $('rec').innerHTML = played ? `<span><b>${R.w}</b>won</span><span><b>${R.l}</b>lost</span>${R.t ? `<span><b>${R.t}</b>tied</span>` : ''}` : '';
}

// ---------- quick match setup ----------
const kit = t => `<svg class="kit" viewBox="0 0 40 40" aria-hidden="true"><path d="M13 5l-9 6 4 8 4-2v20h16V17l4 2 4-8-9-6c-1 3-4 5-7 5s-6-2-7-5z" fill="${t.c}" stroke="#141a2b" stroke-width="1.5"/><path d="M13 5l-9 6 2 4 8-5zM27 5l9 6-2 4-8-5z" fill="${t.c2}"/></svg>`;
export function showSetup() {
  const S = store.get().settings;
  $('teams').innerHTML = TEAMS.map((t, i) => `<button class="team" role="radio" data-i="${i}" aria-checked="${i === S.opp}">${kit(t)}<span class="ab">${t.ab}</span><span class="nm">${esc(t.n)}</span><span class="st" aria-label="${t.st} stars">${'★'.repeat(t.st)}${'☆'.repeat(5 - t.st)}</span></button>`).join('');
  $('sov').innerHTML = OVER_CHOICES.map(v => `<button data-v="${v}" aria-pressed="${v === S.ov}">${v}</button>`).join('');
  $('swk').innerHTML = WICKET_CHOICES.map(v => `<button data-v="${v}" aria-pressed="${v === S.wk}">${v}</button>`).join('');
  show('setup');
}

// ---------- settings ----------
function renderSettings() {
  const m = store.get().settings.muted;
  $('ssound').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === '1') !== m));
  $('bmsg').textContent = '';
}
async function backupExport() {
  const code = store.exportCode();
  $('bcode').value = code;
  try { await navigator.clipboard.writeText(code); $('bmsg').textContent = 'Copied. Paste it somewhere safe, like a note.'; }
  catch (e) { $('bcode').select(); $('bmsg').textContent = 'Select the code and copy it.'; }
}
function backupImport() {
  if (store.importCode($('bcode').value)) { A.restored(); renderSettings(); $('bmsg').textContent = 'Restored.'; }
  else $('bmsg').textContent = "That code didn't work. It should start with BYS1: and be copied in full.";
}

// ---------- in-match controls ----------
export function showBats(on) { $('bl').hidden = $('br').hidden = !on; }
export function setSkip(on) { $('skip').hidden = !on; }
export function setMuteIcon(muted) {
  $('wav').style.display = muted ? 'none' : '';
  $('mute').setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
  if (!$('settings').hidden) renderSettings();
}
export function flashPress(side) { const b = $(side === 'leg' ? 'bl' : 'br'); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 160); }

// ---------- scorecards (tabs, no scrolling) ----------
const panes = {};
function tabs(tabId, bodyId) {
  $(tabId).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    selectTab(tabId, bodyId, +b.dataset.i);
  });
}
function selectTab(tabId, bodyId, i) {
  $(tabId).querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-selected', j === i));
  $(bodyId).innerHTML = panes[tabId][i].html;
  requestAnimationFrame(() => fitBody($(bodyId)));
}
// Long scorecards (an all-out innings is 11 batters) shrink their text until they fit, rather than scroll.
function fitBody(el) {
  el.style.fontSize = '';
  let px = parseFloat(getComputedStyle(el.querySelector('table') || el).fontSize) || 15;
  el.classList.remove('tight');
  if (el.scrollHeight > el.clientHeight + 1) el.classList.add('tight');
  while (el.scrollHeight > el.clientHeight + 1 && px > 10) { px -= 0.5; el.style.setProperty('--fs', px + 'px'); }
}
function fillTabs(tabId, bodyId, list) {
  panes[tabId] = list;
  $(tabId).innerHTML = list.map((p, i) => `<button role="tab" data-i="${i}">${esc(p.label)}</button>`).join('');
  selectTab(tabId, bodyId, 0);
}

// tabs: [{label, html}] from battingTab / bowlingTab
export function showCard(heading, text, list, go) {
  $('ch').textContent = heading; $('cp').textContent = text;
  fillTabs('ctabs', 'cbody', list);
  cardGo = go; show('cardv');
}
export function showEnd(heading, text, list) {
  $('eh').textContent = heading; $('ep').textContent = text;
  fillTabs('etabs', 'ebody', list);
  show('endv');
}

export function battingTab(I, label = `${I.bat.ab} batting`) {
  const rows = I.bats.filter(p => p.in).map(p => {
    const i = I.bats.indexOf(p), on = (i === I.s || i === I.ns) && !p.how;
    return `<tr class="${on ? 'on' : ''}"><td>${esc(p.n)}</td><td class="how">${esc(p.how || 'not out')}</td><td>${p.r}</td><td>${p.b}</td><td>${p.f4}</td><td>${p.f6}</td><td>${p.b ? Math.round(p.r / p.b * 100) : ''}</td></tr>`;
  }).join('');
  const yet = I.bats.filter(p => !p.in).map(p => p.n);
  return {
    label,
    html: `<table><tr><th>Batter</th><th></th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr>${rows}</table>
      <div class="foot"><span>${yet.length ? 'Yet to bat: ' + esc(yet.join(', ')) : ''}</span><span>Total ${I.runs}/${I.wkts} (${oversText(I.balls)} of ${I.ov} ov)${I.ext ? `, extras ${I.ext}` : ''}</span></div>`,
  };
}
export function bowlingTab(I, label = `${I.bowl.ab} bowling`) {
  const rows = I.bw.map(p => `<tr class="${p.b ? '' : 'yet'}"><td>${esc(p.n)}</td><td class="how">${p.type}</td><td>${oversText(p.b)}</td><td>${p.r}</td><td>${p.w}</td><td>${p.b ? (p.r / (p.b / 6)).toFixed(1) : ''}</td></tr>`).join('');
  return { label, html: `<table><tr><th>Bowler</th><th></th><th>O</th><th>R</th><th>W</th><th>Econ</th></tr>${rows}</table>` };
}
