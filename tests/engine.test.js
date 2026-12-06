// Engine tests: run with `npm test` (Node 18+). No browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInnings, addBall, inningsDone } from '../js/engine/innings.js';
import { makeField } from '../js/engine/field.js';
import { simBall, toResult } from '../js/engine/sim.js';
import { newDelivery, ballAtZ, timingWindows, judge, passResult } from '../js/engine/delivery.js';
import { TEAMS, ME, squad } from '../js/data/teams.js';
import { seeded } from '../js/util.js';
import { PITCH } from '../js/config.js';

test('squads are fixed per team name and have 11 unique players', () => {
  assert.deepEqual(squad('Harbour Gulls'), squad('Harbour Gulls'));
  const s = squad('Kauri Kings');
  assert.equal(s.length, 11);
  assert.equal(new Set(s.map(n => n.slice(3))).size, 11);
});

test('odd runs swap strike, overs swap strike and change bowler', () => {
  const I = createInnings(ME, TEAMS[0], 2, 10, 0);
  addBall(I, { runs: 1 });
  assert.equal(I.s, 1);
  for (let i = 0; i < 5; i++) addBall(I, { runs: 0 });
  assert.equal(I.balls, 6);
  assert.equal(I.s, 0, 'end of over swaps strike back');
  assert.equal(I.cb, 1, 'next bowler');
});

test('a wicket brings in the next batter and credits the bowler', () => {
  const I = createInnings(ME, TEAMS[0], 2, 10, 0);
  addBall(I, { how: 'b {b}' });
  assert.equal(I.wkts, 1);
  assert.equal(I.bats[0].how, 'b ' + I.bw[0].n);
  assert.equal(I.s, 2);
  assert.equal(I.bw[0].w, 1);
});

test('wides add a run without using a ball', () => {
  const I = createInnings(ME, TEAMS[0], 2, 10, 0);
  addBall(I, { wide: true });
  assert.equal(I.runs, 1); assert.equal(I.balls, 0); assert.equal(I.ext, 1);
});

test('innings ends on overs, wickets or reaching the target', () => {
  const I = createInnings(ME, TEAMS[0], 1, 2, 10);
  addBall(I, { runs: 6 }); assert.equal(inningsDone(I), false);
  addBall(I, { runs: 4 }); assert.equal(inningsDone(I), true);
});

test('simulated innings scale with team strength', () => {
  const avg = stars => {
    const r = seeded('sim' + stars); let total = 0;
    for (let m = 0; m < 300; m++) {
      const F = makeField(3, r), I = createInnings(TEAMS[0], ME, 5, 10, 0);
      while (!inningsDone(I)) addBall(I, toResult(simBall(F, stars, r)));
      total += I.runs;
    }
    return total / 300;
  };
  const weak = avg(1), strong = avg(5);
  assert.ok(weak > 32 && weak < 50, `1-star average ${weak}`);
  assert.ok(strong > 80 && strong < 100, `5-star average ${strong}`);
});

test('the best side matches the ball line at the bat', () => {
  const r = seeded('lines');
  for (let i = 0; i < 200; i++) {
    const d = newDelivery(['pace', 'medium', 'spin'][i % 3], 3, r);
    const x = ballAtZ(d, PITCH.hitZ).x;
    assert.equal(d.best, x < 0.1 ? 'leg' : 'off');
  }
});

test('timing tiers: perfect right-side shots are sixes, misses beyond the window', () => {
  const r = seeded('judge'), win = timingWindows(1);
  const d = newDelivery('medium', 1, r);
  assert.equal(judge(d, d.best, 0, win, r).outcome, 6);
  assert.equal(judge(d, d.best, win.g * 0.9, win, r).outcome, 4);
  assert.equal(judge(d, d.best, -win.q * 1.5, win, r).miss, true);
  assert.equal(judge(d, d.best, -win.q * 1.5, win, r).label, 'Far too early');
});

test('stronger sides shrink the timing windows', () => {
  assert.ok(timingWindows(5).p < timingWindows(1).p);
});

test('leaving a ball that hits the stumps is bowled', () => {
  const r = seeded('bowled');
  let found = false;
  for (let i = 0; i < 400 && !found; i++) {
    const d = newDelivery('medium', 1, r), s = ballAtZ(d, PITCH.stumpsZ);
    if (Math.abs(s.x) < 0.15 && s.y < 0.74) { const p = passResult(d, false, null, r); assert.equal(p.res.how, 'b {b}'); assert.equal(p.bowled, true); found = true; }
  }
  assert.ok(found, 'generated at least one ball on the stumps');
});
