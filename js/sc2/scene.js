// The batting scene drawn from the imported game files. Everything is placed in the game's own
// 2048 x 2048 design space (the space its ball flights are recorded in); a phone shows the
// 1600 x 900 window VIEW of it, scaled to fit the canvas.
import * as A from './assets.js';
import { SkeletonData, Skeleton, apply } from './spine.js';

const E = 'assets/EngineResources/hdr/', ST = E + 'Stadium/';
export const VIEW = { x: -20, y: 362, w: 2048, h: 1152 };

// Where things stand, in design units (measured against the trailer). Spine skeletons are placed by
// their root bone; `s` is their scale.
export const LAYOUT = {
  field: { y: 825 }, fence: { y: 828 }, sight: { x: 1105, y: 874 },
  farStumps: { x: 1092, y: 1052 }, nearStumps: { x: 950, y: 1500, s: 1 },
  batter: { x: 800, y: 1314 - 381, s: 1 },
  bowler: { x: 1059 - 165, y: 1022 - 37, s: 1.05 },
  umpire: { x: 1150, y: 1000, s: 0.8 },
  fielders: [ { x: 30, y: 900 - 35 * 0.62, s: 0.62 }, { x: 593, y: 912 - 22, s: 0.62 }, { x: 1284, y: 887 - 22, s: 0.6 }, { x: 1809, y: 958 - 24, s: 0.68 } ],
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

// Draw the whole scene. st: { stadium, batter, bowler, umpire, fielders: [], ball: {gaf, frame}, stumpsBroken }
export function drawScene(c, W, H, st) {
  const k = W / VIEW.w;
  c.save();
  c.scale(k, k);
  c.translate(-VIEW.x, -VIEW.y);
  const S = st.stadium;
  c.drawImage(S.sky, 0, 0);
  c.drawImage(S.stadium, 0, 0);
  c.drawImage(S.field, 0, LAYOUT.field.y);
  c.drawImage(S.fence, 0, LAYOUT.fence.y);
  c.drawImage(S.sight, LAYOUT.sight.x - S.sight.width / 2, LAYOUT.sight.y - S.sight.height);
  c.drawImage(S.pitch, 0, 0);
  for (const f of st.fielders || []) f.draw(c);
  if (st.umpire) st.umpire.draw(c);
  c.drawImage(S.farStumps, LAYOUT.farStumps.x - S.farStumps.width / 2, LAYOUT.farStumps.y - S.farStumps.height);
  if (st.bowler) st.bowler.draw(c);
  const ball = st.ball && st.ball.gaf ? st.ball : null;
  const ns = LAYOUT.nearStumps, nimg = st.stumpsBroken ? S.brokenStumps : S.nearStumps;
  // The near stumps stand in front of the batter; the ball passes in front of both once it is past him.
  if (ball && !ball.front) A.drawGaf(c, ball.gaf, ball.frame);
  if (st.batter) st.batter.draw(c);
  c.drawImage(nimg, ns.x - nimg.width / 2 * ns.s, ns.y - nimg.height * ns.s, nimg.width * ns.s, nimg.height * ns.s);
  if (ball && ball.front) A.drawGaf(c, ball.gaf, ball.frame);
  c.restore();
}
