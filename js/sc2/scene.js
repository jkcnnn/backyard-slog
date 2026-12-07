// The batting scene drawn from the imported game files. Everything is placed in the game's own
// 2048-wide design space, the space its ball flights are recorded in. Like the original, the screen
// shows the full 2048 width and as much height as its shape allows, centred on VIEW_CY.
// Calibrated against a recording of the original on Jake's phone: a ball flight fitted to the
// recording to within a pixel gives the mapping, and the stadium images sit LAYER_Y lower than
// their own top-left origin.
import * as A from './assets.js';
import { SkeletonData, Skeleton, apply } from './spine.js';

const E = 'assets/EngineResources/hdr/', ST = E + 'Stadium/';
export const VIEW_W = 2048, VIEW_CY = 1026, LAYER_Y = 85;
export const viewFor = (W, H) => { const h = VIEW_W * H / W; return { x: 0, y: VIEW_CY - h / 2, w: VIEW_W, h }; };

// Where things stand, in design units (measured against the trailer). Spine skeletons are placed by
// their root bone; `s` is their scale.
export const LAYOUT = {
  // stadium images (their own coordinates, drawn LAYER_Y lower)
  field: { y: 825 }, fence: { y: 828 }, sight: { x: 1022, y: 822 },
  farStumps: { x: 1026, y: 969 }, nearStumps: { x: 1023, y: 1500 },
  // players (ball-flight coordinates). The bowler is placed per ball from the flight; see match.js.
  batter: { x: 1037, y: 1023, s: 0.95 },
  bowler: { x: 994, y: 1038, s: 1.2 },
  umpire: { x: 1088 - 65, y: 1035, s: 1 },
  fielders: [[88, 987], [645, 1011], [1344, 983], [1865, 1035], [1024, 916, 0.45]].map(([x, y, s = 0.62]) => ({ x, y: y - 35 * s, s })),
};

// A stadium as the level data names it: { sky, stadium, sightScreen, field, pitch, fence, stumps }.
export const DEFAULT_STADIUM = { sky: 'BG_Sky_clear.png', stadium: 'BG_Stadium_eng.png', sightScreen: 'BG_SightScreen_white.png',
  field: 'BG_Field_first_class_green.png', pitch: 'BG_Pitch_first_class.png', fence: 'BG_Fence_first_class.png', stumps: 'STUMPS_12.png' };

export async function loadStadium(s = DEFAULT_STADIUM) {
  const img = n => A.image(ST + n);
  const [sky, stadium, sight, field, pitch, fence, nearStumps, farStumps, brokenStumps] = await Promise.all([
    img(s.sky), img(s.stadium), img(s.sightScreen), img(s.field), img(s.pitch), img(s.fence),
    img('Batting_' + s.stumps), img('Bowling_' + s.stumps), img('Batting_Broken_' + s.stumps)]);
  return { sky, stadium, sight, field, pitch, fence, nearStumps, farStumps, brokenStumps };
}

export async function loadSkeleton(name) {
  const [json, regions] = await Promise.all([A.json('assets/json/' + name + '.json'), A.atlas(E + name + '.atlas')]);
  return new SkeletonData(json, regions);
}

export function makeSkeleton(data, skin, at) {
  const sk = new Skeleton(data);
  if (skin) sk.setSkins(Array.isArray(skin) ? skin : [skin]);
  sk.x = at.x; sk.y = at.y; sk.scale = at.s;
  return sk;
}
export const pose = (sk, anim, t, loop) => apply(sk, anim, t, loop);

// Kit colours from the team data, on the slots the game's colouring table names for each figure.
export async function applyKit(sk, kind, team, player) {
  const groups = (await A.json('assets/json/spineSlotColoring.json'))[kind] || {};
  for (const [g, slots] of Object.entries(groups)) {
    const key = g === 'sleeve' ? 'sleeves' : g;
    const col = (player && player[key]) || team[key];
    if (!col || g === 'ball') continue;
    for (const sl of slots) sk.tints.set(sl, '#' + col.slice(0, 6));
  }
}

export async function teams() {
  const d = await A.json('assets/json/teamDataMale.json');
  return new Map(d.team.map(t => [t.id, t]));
}

let bgCache = null;
function background(S, V, W, H, m) {
  const pw = Math.round(W * m.a / (W / V.w)), ph = Math.round(H * m.a / (W / V.w));   // device pixels
  const key = [S, V.x, V.y, V.w, pw, ph];
  if (bgCache && bgCache.key.every((v, i) => v === key[i])) return bgCache.cv;
  const cv = new OffscreenCanvas(Math.max(1, pw), Math.max(1, ph)), c = cv.getContext('2d'), k = pw / V.w, L = LAYOUT;
  c.scale(k, k); c.translate(-V.x, -V.y + LAYER_Y);
  c.drawImage(S.sky, 0, 0);
  c.drawImage(S.stadium, 0, 0);
  c.drawImage(S.field, 0, L.field.y);
  c.drawImage(S.fence, 0, L.fence.y);
  c.drawImage(S.sight, L.sight.x - S.sight.width / 2, L.sight.y - S.sight.height);
  c.drawImage(S.pitch, 0, 0);
  bgCache = { key, cv };
  return cv;
}

// Draw the whole scene. st: { stadium, batter, bowler, umpire, fielders: [], ball: {gaf, frame}, stumpsBroken }
export function drawScene(c, W, H, st) {
  const V = st.view || viewFor(W, H), k = W / V.w;
  c.save();
  c.scale(k, k);
  c.translate(-V.x, -V.y);
  const S = st.stadium, L = LAYOUT, bg = (img, x, y) => c.drawImage(img, x, y + LAYER_Y);
  // The ground behind the players never changes: drawn once per screen size, then copied.
  c.drawImage(background(S, V, W, H, c.getTransform()), V.x, V.y, V.w, V.w * H / W);
  for (const f of st.fielders || []) f.draw(c);
  bg(S.farStumps, L.farStumps.x - S.farStumps.width / 2, L.farStumps.y - S.farStumps.height);
  if (st.umpire) st.umpire.draw(c);
  if (st.bowler) st.bowler.draw(c);
  const ball = st.ball && st.ball.gaf ? st.ball : null;
  const ns = L.nearStumps, nimg = st.stumpsBroken ? S.brokenStumps : S.nearStumps;
  // The near stumps stand in front of the batter; the ball passes in front of both once it is past him.
  if (ball && !ball.front) A.drawGaf(c, ball.gaf, ball.frame);
  if (st.batter) st.batter.draw(c);
  bg(nimg, ns.x - nimg.width / 2, ns.y - nimg.height);
  if (ball && ball.front) A.drawGaf(c, ball.gaf, ball.frame);
  c.restore();
}
