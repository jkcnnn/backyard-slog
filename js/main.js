// Entry point: wires the screens to the game, runs the frame loop, registers the offline worker.
import * as game from './game.js';
import * as ui from './ui/screens.js';
import * as store from './save.js';
import { view } from './render/view.js';
import { drawMatch } from './render/match-view.js';
import { drawOverhead } from './render/field-view.js';
import { invalidateBackground, background } from './render/stadium.js';

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');

function resize() {
  const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
  view.W = Math.max(1, r.width); view.H = Math.max(1, r.height);
  cv.width = Math.round(view.W * d); cv.height = Math.round(view.H * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
const ro = new ResizeObserver(resize); ro.observe(cv); resize();

store.load();
ui.initScreens({
  start: () => { goLandscape(); game.applySettings(); },
  play: game.startMatch,
  resume: game.resume,
  quit: game.quit,
  openMenu: game.openMenu,
  skip: game.skipSim,
  cardDone: game.cardDone,
  toggleMute: game.toggleMute,
  shot: game.shot,
  restored: game.applySettings,
});
game.applySettings();

// Tap either half of the stage, or use the arrow keys, as well as the two round buttons.
cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (game.getG().mode !== 'bat') return;
  const r = cv.getBoundingClientRect();
  game.shot((e.clientX - r.left) < r.width / 2 ? 'leg' : 'off');
});
addEventListener('keydown', e => {
  if (e.repeat || game.isPaused()) return;
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') game.shot('leg');
  else if (k === 'd' || k === 'arrowright') game.shot('off');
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
  if (document.hidden && !ui.anyOpen()) game.openMenu();
});

// Behind the home screens: the empty ground.
function drawIdle() { ctx.drawImage(background(), 0, 0, view.W, view.H); }

let last = performance.now();
function loop(ts) {
  game.tick(Math.min(0.05, (ts - last) / 1000) * (window.__slog.timeScale || 1)); last = ts;   // timeScale: slow motion for tests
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
window.__slog = { game, ui };
