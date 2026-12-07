// A small player for Spine 2.1 skeletons (the format the game's batter, bowler and fielders use):
// bones, slots, region attachments, skins, and rotate / translate / scale / attachment / colour /
// draw-order timelines. Draws to a 2D canvas. No meshes or IK: the game's files don't use them.

const D2R = Math.PI / 180;

export class SkeletonData {
  constructor(json, regions) {
    this.json = json;
    this.regions = regions;                     // Map(name -> region) from assets.atlas / plistFrames
    this.bones = json.bones.map(b => ({
      name: b.name, parent: b.parent || null, x: b.x || 0, y: b.y || 0, rotation: b.rotation || 0,
      scaleX: b.scaleX ?? 1, scaleY: b.scaleY ?? 1, inheritScale: b.inheritScale ?? true, inheritRotation: b.inheritRotation ?? true,
    }));
    this.boneIndex = new Map(this.bones.map((b, i) => [b.name, i]));
    this.slots = json.slots.map(s => ({ name: s.name, bone: this.boneIndex.get(s.bone), color: s.color || 'ffffffff', attachment: s.attachment || null, additive: !!s.additive }));
    this.slotIndex = new Map(this.slots.map((s, i) => [s.name, i]));
    this.skins = json.skins;
    this.animations = json.animations;
  }
}

export class Skeleton {
  constructor(data) {
    this.data = data;
    this.bones = data.bones.map(b => ({ ...b, parentI: b.parent ? data.boneIndex.get(b.parent) : -1 }));
    this.slots = data.slots.map(s => ({ ...s }));
    this.drawOrder = this.slots.map((_, i) => i);
    this.skins = ['default'];
    this.tints = new Map();                     // slot name -> '#rrggbb' multiply colour (kit colours)
    this.overrides = new Map();                 // attachment name -> region name (kit items)
    this.hidden = new Set();                    // slot names not drawn (hair under a helmet)
    this.x = 0; this.y = 0; this.scale = 1; this.flipX = false;
  }
  setSkins(names) { this.skins = ['default', ...names]; }
  setToSetupPose() {
    this.data.bones.forEach((b, i) => Object.assign(this.bones[i], { x: b.x, y: b.y, rotation: b.rotation, scaleX: b.scaleX, scaleY: b.scaleY }));
    this.data.slots.forEach((s, i) => Object.assign(this.slots[i], { attachment: s.attachment, color: s.color }));
    this.drawOrder = this.slots.map((_, i) => i);
  }
  attachmentFor(slotName, name) {
    for (let i = this.skins.length - 1; i >= 0; i--) {
      const sk = this.data.skins[this.skins[i]];
      const a = sk && sk[slotName] && sk[slotName][name];
      if (a) return a;
    }
    return null;
  }
  updateWorld() {
    for (const b of this.bones) {
      const p = b.parentI >= 0 ? this.bones[b.parentI] : null;
      if (p) {
        b.wx = b.x * p.m00 + b.y * p.m01 + p.wx; b.wy = b.x * p.m10 + b.y * p.m11 + p.wy;
        b.wsx = b.inheritScale ? p.wsx * b.scaleX : b.scaleX; b.wsy = b.inheritScale ? p.wsy * b.scaleY : b.scaleY;
        b.wr = b.inheritRotation ? p.wr + b.rotation : b.rotation;
      } else { b.wx = b.x; b.wy = b.y; b.wsx = b.scaleX; b.wsy = b.scaleY; b.wr = b.rotation; }
      const c = Math.cos(b.wr * D2R), s = Math.sin(b.wr * D2R);
      b.m00 = c * b.wsx; b.m10 = s * b.wsx; b.m01 = -s * b.wsy; b.m11 = c * b.wsy;
    }
  }
  bone(name) { return this.bones[this.data.boneIndex.get(name)]; }

  // Draw with the skeleton origin at canvas point (x, y), `scale` canvas pixels per skeleton unit.
  draw(c) {
    c.save();
    c.translate(this.x, this.y);
    c.scale(this.flipX ? -this.scale : this.scale, -this.scale);       // Spine is y-up
    for (const si of this.drawOrder) {
      const slot = this.slots[si];
      if (!slot.attachment || this.hidden.has(slot.name)) continue;
      const a = this.attachmentFor(slot.name, slot.attachment);
      if (!a || (a.type && a.type !== 'region')) continue;
      const rname = this.overrides.get(a.name || slot.attachment) || a.name || slot.attachment;
      const r = this.data.regions.get(rname);
      if (!r) continue;
      const b = this.bones[slot.bone];
      const alpha = parseInt((slot.color || 'ffffffff').slice(6, 8), 16) / 255 * (a.color ? parseInt(a.color.slice(6, 8), 16) / 255 : 1);
      if (alpha <= 0.01) continue;
      c.save();
      c.transform(b.m00, b.m10, b.m01, b.m11, b.wx, b.wy);
      c.translate(a.x || 0, a.y || 0);
      c.rotate((a.rotation || 0) * D2R);
      c.scale(a.scaleX ?? 1, a.scaleY ?? 1);
      const w = a.width, h = a.height, kx = w / r.ow, ky = h / r.oh;
      const x0 = -w / 2 + r.ox * kx, y0 = -h / 2 + r.oy * ky, rw = r.w * kx, rh = r.h * ky;
      c.scale(1, -1);
      c.globalAlpha = alpha;
      if (slot.additive) c.globalCompositeOperation = 'lighter';
      c.drawImage(tinted(r, this.tints.get(slot.name)), x0, -(y0 + rh), rw, rh);
      c.restore();
    }
    c.restore();
  }
}

// Kit colours: the game's white "Base" pieces are multiplied by the team colour.
const tintCache = new WeakMap();
function tinted(r, colour) {
  const src = r.canvas();
  if (!colour) return src;
  let m = tintCache.get(r); if (!m) tintCache.set(r, m = new Map());
  if (m.has(colour)) return m.get(colour);
  const cv = new OffscreenCanvas(src.width, src.height), c = cv.getContext('2d');
  c.drawImage(src, 0, 0);
  c.globalCompositeOperation = 'multiply'; c.fillStyle = colour; c.fillRect(0, 0, cv.width, cv.height);
  c.globalCompositeOperation = 'destination-in'; c.drawImage(src, 0, 0);
  m.set(colour, cv);
  return cv;
}

// ---- animation ----
// Spine 2.1 curves: "stepped", or a bezier [cx1, cy1, cx2, cy2] sampled the same way the runtime does.
function curvePercent(curve, t) {
  if (curve === 'stepped') return 0;
  if (!Array.isArray(curve)) return t;
  const [cx1, cy1, cx2, cy2] = curve;
  // Solve x(u) = t by bisection, return y(u).
  let lo = 0, hi = 1, u = t;
  for (let i = 0; i < 20; i++) {
    u = (lo + hi) / 2;
    const x = 3 * (1 - u) * (1 - u) * u * cx1 + 3 * (1 - u) * u * u * cx2 + u * u * u;
    if (x < t) lo = u; else hi = u;
  }
  return 3 * (1 - u) * (1 - u) * u * cy1 + 3 * (1 - u) * u * u * cy2 + u * u * u;
}
// Find the keyframes around time t. Returns [prev, next, percent] or [last, null, 0].
function frameAt(keys, t) {
  if (t < keys[0].time) return null;
  let i = keys.length - 1;
  if (t >= keys[i].time) return [keys[i], null, 0];
  while (keys[i].time > t) i--;
  const a = keys[i], b = keys[i + 1];
  return [a, b, curvePercent(a.curve, (t - a.time) / (b.time - a.time))];
}

export function duration(anim) {
  let d = 0;
  for (const grp of ['bones', 'slots']) for (const tl of Object.values(anim[grp] || {})) for (const keys of Object.values(tl)) d = Math.max(d, keys[keys.length - 1].time);
  for (const k of ['drawOrder', 'draworder', 'events']) if (anim[k] && anim[k].length) d = Math.max(d, anim[k][anim[k].length - 1].time);
  return d;
}

// Pose the skeleton at time t of an animation (from the setup pose; alpha 1, like setAnimation).
export function apply(sk, name, t, loop = false) {
  const anim = sk.data.animations[name];
  if (!anim) return;
  if (!anim._dur) anim._dur = duration(anim);
  if (loop && anim._dur > 0) t %= anim._dur;
  else t = Math.min(t, anim._dur);
  sk.setToSetupPose();
  for (const [bn, tls] of Object.entries(anim.bones || {})) {
    const bi = sk.data.boneIndex.get(bn); if (bi == null) continue;
    const b = sk.bones[bi], d = sk.data.bones[bi];
    if (tls.rotate) { const f = frameAt(tls.rotate, t); if (f) {
      const [a, n, k] = f; let ang = a.angle;
      if (n) { let diff = n.angle - a.angle; diff -= Math.ceil(diff / 360 - 0.5) * 360; ang = a.angle + diff * k; }
      b.rotation = d.rotation + ang; } }
    if (tls.translate) { const f = frameAt(tls.translate, t); if (f) {
      const [a, n, k] = f; b.x = d.x + (n ? a.x + (n.x - a.x) * k : a.x); b.y = d.y + (n ? a.y + (n.y - a.y) * k : a.y); } }
    if (tls.scale) { const f = frameAt(tls.scale, t); if (f) {
      const [a, n, k] = f; b.scaleX = d.scaleX * (n ? a.x + (n.x - a.x) * k : a.x); b.scaleY = d.scaleY * (n ? a.y + (n.y - a.y) * k : a.y); } }
  }
  for (const [sn, tls] of Object.entries(anim.slots || {})) {
    const si = sk.data.slotIndex.get(sn); if (si == null) continue;
    const s = sk.slots[si];
    if (tls.attachment) { const f = frameAt(tls.attachment, t); if (f) s.attachment = f[0].name; }
    if (tls.color) { const f = frameAt(tls.color, t); if (f) s.color = f[0].color; }
  }
  const dord = anim.drawOrder || anim.draworder;
  if (dord) {
    const f = frameAt(dord, t);
    if (f && f[0].offsets) {
      const n = sk.slots.length, order = new Array(n).fill(-1), unchanged = [];
      let orig = 0;
      for (const o of f[0].offsets) {
        const si = sk.data.slotIndex.get(o.slot);
        while (orig !== si) unchanged.push(orig++);
        order[orig + o.offset] = orig++;
      }
      while (orig < n) unchanged.push(orig++);
      for (let i = n - 1; i >= 0; i--) if (order[i] === -1) order[i] = unchanged.pop();
      sk.drawOrder = order;
    }
  }
  sk.updateWorld();
}
