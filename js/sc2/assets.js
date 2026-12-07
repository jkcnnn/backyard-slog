// Reading the imported game files: JSON, images, Spine texture atlases, sprite-sheet plists and GAF
// animations. Files come from this device's storage, or (for local testing only) from a folder of
// unpacked files given with ?files=<url>.
import { getFile } from './store.js';

const devBase = (() => { try { return new URLSearchParams(location.search).get('files'); } catch (e) { return null; } })();
export const usingDevFiles = !!devBase;
const cache = new Map();
const once = (key, fn) => { if (!cache.has(key)) cache.set(key, fn().catch(e => { cache.delete(key); throw e; })); return cache.get(key); };

export async function blob(path) {
  if (devBase) { const r = await fetch(devBase.replace(/\/$/, '') + '/' + path); if (!r.ok) throw new Error('Missing ' + path); return r.blob(); }
  const b = await getFile(path);
  if (!b) throw new Error('Missing game file ' + path);
  return b;
}
export const text = path => once('t:' + path, async () => (await blob(path)).text());
export const json = path => once('j:' + path, async () => {
  // A few of the game's JSON files use curly quotes; straighten them before parsing.
  const t = (await text(path)).replace(/[“”]/g, '"');
  return JSON.parse(t);
});
export const image = path => once('i:' + path, async () => createImageBitmap(await blob(path)));

// ---- Spine texture atlas (libGDX text format) ----
// Returns Map(name -> region). A region knows its page image and where it sits in the original
// (untrimmed) image; region.canvas() gives it upright on its own canvas.
export const atlas = path => once('a:' + path, async () => {
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  const lines = (await text(path)).split(/\r?\n/);
  const regions = new Map();
  let page = null, cur = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) { page = null; continue; }
    if (!page) { page = await image(dir + line.trim()); cur = null; continue; }
    const m = line.match(/^\s*(\w+):\s*(.*)$/);
    if (m) {
      if (!cur) continue;                       // page settings (format, filter, repeat)
      const v = m[2].split(',').map(s => s.trim());
      if (m[1] === 'rotate') cur.rotate = v[0] === 'true';
      else if (m[1] === 'xy') { cur.x = +v[0]; cur.y = +v[1]; }
      else if (m[1] === 'size') { cur.w = +v[0]; cur.h = +v[1]; }
      else if (m[1] === 'orig') { cur.ow = +v[0]; cur.oh = +v[1]; }
      else if (m[1] === 'offset') { cur.ox = +v[0]; cur.oy = +v[1]; }
      continue;
    }
    cur = { name: line.trim(), page, rotate: false, ox: 0, oy: 0 };
    regions.set(cur.name, makeRegion(cur));
  }
  return regions;
});

// A region is drawn from its own upright canvas: (w x h) pixels, placed inside the original image
// box (ow x oh) at offset (ox, oy) measured from the bottom-left, as Spine expects.
function makeRegion(r) {
  let cv = null;
  r.canvas = () => {
    if (cv) return cv;
    cv = new OffscreenCanvas(Math.max(1, r.w), Math.max(1, r.h));
    const c = cv.getContext('2d');
    if (r.rotate) {   // stored turned a quarter turn in the page: turn it back
      c.translate(r.w, 0); c.rotate(Math.PI / 2);
      c.drawImage(r.page, r.x, r.y, r.h, r.w, 0, 0, r.h, r.w);
    } else c.drawImage(r.page, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    return cv;
  };
  return r;
}

// ---- Cocos sprite-sheet plist (kit items) ----
export const plistFrames = path => once('p:' + path, async () => {
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  const doc = new DOMParser().parseFromString(await text(path), 'text/xml');
  const top = doc.querySelector('plist > dict');
  const val = el => {
    if (el.tagName === 'dict') { const o = {}; const k = [...el.children]; for (let i = 0; i < k.length; i += 2) o[k[i].textContent] = val(k[i + 1]); return o; }
    if (el.tagName === 'true') return true; if (el.tagName === 'false') return false;
    return el.textContent;
  };
  const d = val(top), nums = s => (s.match(/-?[\d.]+/g) || []).map(Number);
  const page = await image(dir + (d.metadata && (d.metadata.textureFileName || d.metadata.realTextureFileName) || path.split('/').pop().replace('.plist', '.png')));
  const regions = new Map();
  for (const [file, f] of Object.entries(d.frames)) {
    const [x, y, w, h] = nums(f.frame || f.textureRect), [sx, sy, sw, sh] = nums(f.sourceColorRect || `{{0,0},{${w},${h}}}`), [ow, oh] = nums(f.sourceSize || f.spriteSourceSize);
    const rot = f.rotated === true || f.textureRotated === true;
    // plist offsets are from the top-left; convert to Spine's bottom-left offsets.
    regions.set(file.replace(/\.png$/, ''), makeRegion({ name: file, page, x, y, w: sw, h: sh, ow, oh, ox: sx, oy: oh - sy - sh, rotate: rot, cw: true }));
  }
  return regions;
});

// ---- GAF animations (ball flights) ----
// Parsed into: { fps, w, h, sequences: {name: [start, end]}, elements: Map(id -> {img, x, y, w, h, px, py}),
// objects: Map(objectId -> elementId), frames: [ Map(objectId -> {z, a, m}) ] (full state of every frame) }.
export const gaf = path => once('g:' + path, async () => {
  const buf = await (await blob(path)).arrayBuffer(), dv = new DataView(buf), dir = path.slice(0, path.lastIndexOf('/') + 1);
  let p = 10;
  const u8 = () => dv.getUint8(p++), u16 = () => { const v = dv.getUint16(p, true); p += 2; return v; };
  const u32 = () => { const v = dv.getUint32(p, true); p += 4; return v; }, i32 = () => { const v = dv.getInt32(p, true); p += 4; return v; };
  const f32 = () => { const v = dv.getFloat32(p, true); p += 4; return v; };
  const str = () => { const n = u16(); const s = new TextDecoder().decode(new Uint8Array(buf, p, n)); p += n; return s; };
  if (dv.getUint8(0) !== 0x46) throw new Error('Compressed GAF files are not supported: ' + path);
  const out = { frameCount: u16(), sequences: {}, elements: new Map(), objects: new Map(), fps: 30 };
  p += 24;   // stage bounds and pivot
  let changes = [];
  while (p < buf.byteLength) {
    const tag = u16(), len = u32(), end = p + len;
    if (tag === 0) break;
    if (tag === 1) {             // atlas
      f32(); const na = u8(), pages = new Map();
      for (let i = 0; i < na; i++) { const id = u32(), ns = u8(); let file = null; for (let j = 0; j < ns; j++) { const s = str(); f32(); file = file || s; } pages.set(id, await image(dir + file)); }
      const ne = u32();
      for (let i = 0; i < ne; i++) {
        const px = f32(), py = f32(), x = f32(), y = f32(); f32(); const w = f32(), h = f32(), a = u32(), id = u32();
        out.elements.set(id, { img: pages.get(a), x, y, w, h, px, py });
      }
    } else if (tag === 3) {      // objects
      const n = u32(); for (let i = 0; i < n; i++) { const o = u32(), e = u32(); out.objects.set(o, e); }
    } else if (tag === 6) {      // sequences
      const n = u32(); for (let i = 0; i < n; i++) { const name = str().trim(), s = u16(), e = u16(); out.sequences[name] = [s, e]; }
    } else if (tag === 4) {      // frames: only the objects that changed
      const n = u32();
      for (let i = 0; i < n; i++) {
        const fn = u32(), ns = u32(), states = [];
        for (let j = 0; j < ns; j++) {
          const hc = u8(), hm = u8(), he = u8(), o = u32(), z = i32(), a = f32(), m = [f32(), f32(), f32(), f32(), f32(), f32()];
          if (hc) p += 28;
          if (hm) p += 4;
          if (he) { const nf = u8(); for (let k = 0; k < nf; k++) { const t = u32(); p += t === 0 ? 20 : t === 1 ? 8 : t === 2 ? 28 : 80; } }
          states.push({ o, z, a, m });
        }
        changes[fn] = states;
      }
    } else if (tag === 9) { p += 1; out.fps = dv.getUint8(p - 1); }
    p = end;
  }
  // Expand to the full state of every frame (1-based, as the file numbers them). Each sequence
  // starts from nothing, so objects left over from the previous one don't show.
  const starts = new Set(Object.values(out.sequences).map(([s]) => s));
  const frames = [];
  let state = new Map();
  for (let f = 1; f <= out.frameCount; f++) {
    if (starts.has(f)) state = new Map();
    for (const s of changes[f] || []) state.set(s.o, s);
    frames[f] = new Map(state);
  }
  out.frames = frames;
  return out;
});

// Draw frame f of a GAF animation in its own coordinate space (y down).
export function drawGaf(c, g, f) {
  const st = g.frames[f];
  if (!st) return;
  const list = [...st.values()].filter(s => s.a > 0.01).sort((a, b) => a.z - b.z);
  for (const s of list) {
    const e = g.elements.get(g.objects.get(s.o));
    if (!e) continue;
    c.save();
    c.globalAlpha *= s.a;
    c.transform(s.m[0], s.m[1], s.m[2], s.m[3], s.m[4], s.m[5]);
    c.drawImage(e.img, e.x, e.y, e.w, e.h, -e.px, -e.py, e.w, e.h);
    c.restore();
  }
}
