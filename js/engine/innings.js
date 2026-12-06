// Innings bookkeeping: score, batters, bowlers, strike and overs. No drawing, no timers.

export function createInnings(bat, bowl, overs, wickets, target) {
  return {
    bat, bowl, ov: overs, wk: wickets, tg: target,
    runs: 0, wkts: 0, balls: 0, ext: 0, f6: 0,
    s: 0, ns: 1, next: 2,   // striker, non-striker, next batter in
    cb: 0,                  // current bowler index
    ob: [],                 // this over's balls, as shown on the scoreboard
    bats: bat.pl.map((n, i) => ({ n, r: 0, b: 0, f4: 0, f6: 0, how: null, in: i < 2 })),
    bw: bowl.pl.slice(6).map((n, i) => ({ n, b: 0, r: 0, w: 0, type: bowl.types[i] })),
  };
}

export const oversText = balls => `${Math.floor(balls / 6)}.${balls % 6}`;

// res: {wide:true} | {runs:n} | {how:'c mid-off b {b}'} ({b} becomes the bowler's name)
export function addBall(I, res) {
  const bw = I.bw[I.cb];
  if (res.wide) { I.runs++; I.ext++; bw.r++; return; }
  if (I.balls % 6 === 0) I.ob = [];
  I.balls++; bw.b++;
  const b = I.bats[I.s]; b.b++;
  if (res.how) {
    I.wkts++;
    b.how = res.how.replace('{b}', bw.n);
    if (!/run out/.test(res.how)) bw.w++;
    I.ob.push('W');
    if (I.wkts < I.wk && I.next < 11) { I.bats[I.next].in = true; I.s = I.next++; }
  } else {
    const r = res.runs;
    b.r += r; I.runs += r; bw.r += r;
    if (r === 4) b.f4++;
    if (r === 6) { b.f6++; I.f6++; }
    I.ob.push(r ? String(r) : '•');
    if (r % 2) [I.s, I.ns] = [I.ns, I.s];
  }
  if (I.balls % 6 === 0) { [I.s, I.ns] = [I.ns, I.s]; I.cb = (I.balls / 6) % 5; }
}

export const inningsDone = I => I.balls >= I.ov * 6 || I.wkts >= I.wk || !!(I.tg && I.runs >= I.tg);
