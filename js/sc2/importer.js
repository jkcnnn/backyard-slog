// Load the game files from the player's own copy of the Stick Cricket 2 APK. The APK is read in the
// browser; the files the game needs are copied into this device's storage (store.js).
import { openZip } from './zip.js';
import { putFiles, setMeta, getMeta } from './store.js';
import { usingDevFiles } from './assets.js';

// What to keep: game data, the iPad-resolution art (it matches the ball-flight coordinates),
// ball flights, kit items and sounds. Skips the phone-resolution duplicates and app code.
const KEEP = [/^assets\/json\//, /^assets\/EngineResources\/hdr\//, /^assets\/ShellResources\/hdr\//, /^assets\/BallAnimations\//,
  /^assets\/(Bats|Gloves|Shoes|Headwear|Outfit)\//, /^assets\/Sounds_Android\//];
const MUST = ['assets/json/batsman.json', 'assets/json/HittingMatrixRight.json', 'assets/EngineResources/hdr/batsman.atlas',
  'assets/BallAnimations/engine_ball_flights_BOWLING_fast/engine_ball_flights_BOWLING_fast_white.gaf'];
export const FILES_VERSION = 1;

export async function importApk(file, progress = () => {}) {
  const zip = await openZip(file);
  for (const m of MUST) if (!zip.entries.has(m)) throw new Error("This doesn't look like the Stick Cricket 2 APK (missing " + m.split('/').pop() + ').');
  const names = zip.names.filter(n => !n.endsWith('/') && KEEP.some(r => r.test(n)));
  let done = 0, batch = [];
  for (const n of names) {
    batch.push([n, await zip.read(n)]);
    done++;
    if (batch.length >= 40) { await putFiles(batch); batch = []; }
    progress(done / names.length);
  }
  if (batch.length) await putFiles(batch);
  await setMeta('version', FILES_VERSION);
  await setMeta('count', names.length);
  return names.length;
}

export async function hasFiles() {
  if (usingDevFiles) return true;
  try { return (await getMeta('version')) === FILES_VERSION; } catch (e) { return false; }
}
