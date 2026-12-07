// Entry point: wires the screens to the game, runs the frame loop, registers the offline worker.
import * as game from './game.js';
import * as ui from './ui/screens.js';
import * as store from './save.js';
import { view } from './render/view.js';
import { drawMatch } from './render/match-view.js';
import { drawOverhead } from './render/field-view.js';
import { invalidateBackground, background } from './render/stadium.js';
import * as sc2 from './sc2/match.js';
import * as sc2ui from './sc2/ui.js';
import { hud } from './ui/hud.js';

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');

function resize() {
  const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
  view.W = Math.max(1, r.width); view.H = Math.max(1, r.height);
  cv.width = Math.round(view.W * d); cv.height = Math.round(view.H * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
const ro = new ResizeObserver(resize); ro.observe(cv); resize();

store.load();

// ---- levels played with the imported game files ----
let level = null;                     // the level being played (or last played)
async function playLevel(l) {
  level = l;
  document.getElementById('emenu').textContent = 'Levels';
  document.getElementById('quit').textContent = 'Quit to levels';
  ui.hideOverlays(); ui.setInMatch(true); ui.showBats(true);
  document.getElementById('stage').classList.add('full');
  await sc2.startLevel(l, {
    scored: G => hud(G),
    ballStarted: () => hud(sc2.M.G),
    ended: stars => {
      sc2ui.saveStars(l.id, stars);
      ui.showBats(false);
      const I = sc2.M.I;
      ui.showEnd(stars ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : 'Not this time', `${l.name}: ${I.runs}/${I.wkts} from ${I.balls} balls. ${sc2ui.goal(l)}`,
        [ui.battingTab(I), ui.bowlingTab(I)]);
    },
  });
  hud(sc2.M.G);
}
const inLevel = () => sc2.M.active;
function leaveLevel() { sc2.quit(); ui.showBats(false); ui.setInMatch(false); document.getElementById('stage').classList.remove('full'); sc2ui.showLevels(); }

sc2ui.initSc2Screens({ play: playLevel });
ui.initScreens({
  start: () => { goLandscape(); game.applySettings(); sc2ui.enter(); },
  play: () => (level ? playLevel(level) : game.startMatch()),
  resume: () => { if (inLevel()) { sc2.resume(); ui.hideOverlays(); } else game.resume(); },
  quit: () => (level ? leaveLevel() : game.quit()),
  openMenu: () => { if (inLevel()) { sc2.pause(); ui.showPause(); } else game.openMenu(); },
  skip: game.skipSim,
  cardDone: game.cardDone,
  toggleMute: game.toggleMute,
  shot: side => (inLevel() ? sc2.tap(side === 'leg' ? 'L' : 'R') : game.shot(side)),
  restored: game.applySettings,
});
game.applySettings();

// Tap either half of the stage, or use the arrow keys, as well as the two round buttons.
cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  const r = cv.getBoundingClientRect(), left = (e.clientX - r.left) < r.width / 2;
  if (inLevel()) { sc2.tap(left ? 'L' : 'R'); return; }
  if (game.getG().mode !== 'bat') return;
  game.shot(left ? 'leg' : 'off');
});
addEventListener('keydown', e => {
  if (e.repeat || game.isPaused()) return;
  const k = e.key.toLowerCase();
  const shot = side => (inLevel() ? sc2.tap(side === 'leg' ? 'L' : 'R') : game.shot(side));
  if (k === 'a' || k === 'arrowleft') shot('leg');
  else if (k === 'd' || k === 'arrowright') shot('off');
  else return;
  e.preventDefault();
});
// Landscape on phones: the manifest locks orientation only when Chrome installs the game as an app.
// Otherwise, go full-screen and lock to landscape on the first tap (Android allows the lock only in
// full screen, and only from a tap). iPhones ignore this; there the rotate hint shows instead.
const isPortrait = () => matchMedia('(orientation: portrait)').matches;
const isStandalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
async function goLandscape() {
  try {
    if (!isStandalone() && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
  } catch (e) { /* not supported here: the rotate hint covers it */ }
}
const isTouch = () => matchMedia('(pointer: coarse)').matches;
document.addEventListener('pointerup', () => { if (isTouch() && (isPortrait() || (!document.fullscreenElement && !isStandalone()))) goLandscape(); }, true);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && !ui.anyOpen()) { if (inLevel()) { sc2.pause(); ui.showPause(); } else game.openMenu(); }
});

// Behind the home screens: the empty ground.
function drawIdle() { ctx.drawImage(background(), 0, 0, view.W, view.H); }

let last = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000) * (window.__slog.timeScale || 1); last = ts;   // timeScale: slow motion for tests
  if (inLevel()) {
    sc2.update(dt);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, view.W, view.H);
    sc2.draw(ctx, view.W, view.H);
    requestAnimationFrame(loop);
    return;
  }
  game.tick(dt);
  game.update();
  const G = game.getG(), t = game.now();
  if (G.mode === 'sim') drawOverhead(ctx, G, t);
  else if (G.I) drawMatch(ctx, G, t);
  else drawIdle();
  requestAnimationFrame(loop);
}

try { document.fonts.ready.then(invalidateBackground); } catch (e) { /* older browsers */ }
requestAnimationFrame(loop);   // the splash screen shows first; its Start button goes full screen

// Offline support and install as a home-screen app (only works over https or localhost).
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Exposed for automated tests only.
window.__slog = { game, ui, sc2 };
