// Menu, scorecard, end-of-match and backup screens, plus the on-stage buttons.
// Screens never change game state themselves: they call the actions passed to initScreens().
import { TEAMS } from '../data/teams.js';
import { OVER_CHOICES, WICKET_CHOICES } from '../config.js';
import { oversText } from '../engine/innings.js';
import { esc } from '../util.js';
import * as store from '../save.js';

const $ = id => document.getElementById(id);
let A = {};          // actions from game.js
let cardGo = null;   // what Continue on the scorecard does

export function initScreens(actions) {
  A = actions;
  segment('teams', 'opp'); segment('sov', 'ov'); segment('swk', 'wk');
  $('play').addEventListener('click', () => A.play());
  $('resume').addEventListener('click', () => { $('menu').hidden = true; A.resume(); });
  $('pause').addEventListener('click', () => A.openMenu());
  $('skip').addEventListener('click', () => A.skip());
  $('eagain').addEventListener('click', () => A.play());
  $('emenu').addEventListener('click', () => { $('endv').hidden = true; showMenu(false); });
  $('cgo').addEventListener('click', () => { $('cardv').hidden = true; const go = cardGo; cardGo = null; A.cardDone(go); });
  $('mute').addEventListener('click', () => A.toggleMute());
  $('bexport').addEventListener('click', backupExport);
  $('bimport').addEventListener('click', backupImport);
  ['bl', 'br'].forEach(id => $(id).addEventListener('pointerdown', e => { e.preventDefault(); A.shot(id === 'bl' ? 'leg' : 'off'); }));
}

function segment(id, key) {
  $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    store.get().settings[key] = +(b.dataset.v ?? b.dataset.i); store.save();
    $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  });
}

export function showMenu(fromGame) {
  const { settings: S, record: R } = store.get();
  $('teams').innerHTML = TEAMS.map((t, i) => `<button class="team" data-i="${i}" aria-pressed="${i === S.opp}"><i style="background:${t.c}"></i><div><span>${esc(t.n)}</span><small>${'★'.repeat(t.st)}${'☆'.repeat(5 - t.st)}</small></div></button>`).join('');
  $('sov').innerHTML = OVER_CHOICES.map(v => `<button data-v="${v}" aria-pressed="${v === S.ov}">${v}</button>`).join('');
  $('swk').innerHTML = WICKET_CHOICES.map(v => `<button data-v="${v}" aria-pressed="${v === S.wk}">${v}</button>`).join('');
  $('rec').textContent = R.w + R.l + R.t ? `Your record: won ${R.w}, lost ${R.l}${R.t ? `, tied ${R.t}` : ''}` : '';
  $('play').textContent = fromGame ? 'Restart match' : 'Start match';
  $('resume').hidden = !fromGame;
  $('bmsg').textContent = '';
  $('menu').hidden = false;
}

export const menuOpen = () => !$('menu').hidden;
export const cardOpen = () => !$('cardv').hidden;
export function hideOverlays() { ['menu', 'cardv', 'endv'].forEach(id => { $(id).hidden = true; }); }
export function showBats(on) { $('bl').hidden = $('br').hidden = !on; }
export function setSkip(on) { $('skip').hidden = !on; }
export function setMuteIcon(muted) { $('wav').style.display = muted ? 'none' : ''; $('mute').setAttribute('aria-label', muted ? 'Sound off' : 'Sound on'); }
export function flashPress(side) { const b = $(side === 'leg' ? 'bl' : 'br'); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 160); }

export function showCard(heading, text, body, go) {
  $('ch').textContent = heading; $('cp').textContent = text; $('cbody').innerHTML = body;
  cardGo = go; $('cardv').hidden = false;
}

export function showEnd(heading, text, body) {
  $('eh').textContent = heading; $('ep').textContent = text; $('ebody').innerHTML = body; $('endv').hidden = false;
}

export function cardHTML(I) {
  const bat = I.bats.map((p, i) => {
    const on = i === I.s || i === I.ns, how = p.how || (p.in ? 'not out' : '');
    return `<tr class="${!p.in ? 'yet' : on && !p.how ? 'on' : ''}"><td>${esc(p.n)}</td><td class="how">${esc(how)}</td><td>${p.in ? p.r : ''}</td><td>${p.in ? p.b : ''}</td><td>${p.in ? p.f4 : ''}</td><td>${p.in ? p.f6 : ''}</td><td>${p.in && p.b ? Math.round(p.r / p.b * 100) : ''}</td></tr>`;
  }).join('');
  const bowl = I.bw.map(p => `<tr class="${p.b ? '' : 'yet'}"><td>${esc(p.n)}</td><td class="how">${p.type}</td><td>${oversText(p.b)}</td><td>${p.r}</td><td>${p.w}</td><td>${p.b ? (p.r / (p.b / 6)).toFixed(1) : ''}</td></tr>`).join('');
  return `<div class="card"><div class="ti"><b>${esc(I.bat.n)}</b><span>${I.runs}/${I.wkts} &middot; ${oversText(I.balls)} of ${I.ov} overs${I.ext ? ` &middot; extras ${I.ext}` : ''}</span></div>
  <div class="scroll"><table><tr><th>Batting</th><th></th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr>${bat}</table></div>
  <div class="scroll"><table><tr><th>Bowling (${esc(I.bowl.n)})</th><th></th><th>O</th><th>R</th><th>W</th><th>Econ</th></tr>${bowl}</table></div></div>`;
}

async function backupExport() {
  const code = store.exportCode();
  $('bcode').value = code;
  try { await navigator.clipboard.writeText(code); $('bmsg').textContent = 'Copied. Paste it somewhere safe, like a note.'; }
  catch (e) { $('bcode').select(); $('bmsg').textContent = 'Select the code above and copy it.'; }
}
function backupImport() {
  if (store.importCode($('bcode').value)) { $('bmsg').textContent = 'Restored.'; showMenu(!$('resume').hidden); A.restored(); }
  else $('bmsg').textContent = "That code didn't work. Check it starts with BYS1: and was copied in full.";
}
