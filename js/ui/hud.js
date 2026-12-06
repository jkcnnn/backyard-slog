// Scoreboard boxes over the stage.
import { oversText } from '../engine/innings.js';

const $ = id => document.getElementById(id);

export function hud(G) {
  const I = G.I;
  if (!I) return;
  const tg = I.tg, other = G.mode === 'sim' || G.mode === 'break' ? null : G.A;
  $('hT').textContent = `${I.bat.ab} ${I.runs}/${I.wkts}`;
  $('hT2').textContent = other ? `(${other.bat.ab} ${other.runs})` : '1st innings';
  if (tg) {
    const left = I.ov * 6 - I.balls, need = Math.max(0, tg - I.runs);
    $('hRl').textContent = `Need ${need} from ${left}`;
    $('hRv').textContent = left ? 'RR ' + (need / (left / 6)).toFixed(1) : '';
  } else {
    $('hRl').textContent = 'Current run rate';
    $('hRv').textContent = I.balls ? (I.runs / (I.balls / 6)).toFixed(1) : '0.0';
  }
  const S = I.bats[I.s], N = I.bats[I.ns];
  $('b1n').textContent = '▸ ' + S.n; $('b1r').textContent = `${S.r} (${S.b})`;
  $('b2n').textContent = N.n; $('b2r').textContent = `${N.r} (${N.b})`;
  $('h6').textContent = I.f6;
  $('hO').textContent = `${oversText(I.balls)} (${I.ov})`;
  const bw = I.bw[I.cb]; $('hB').textContent = bw.n; $('hBt').textContent = bw.type;
  const ob = [...I.ob]; while (ob.length < 6) ob.push('');
  $('dots').innerHTML = ob.slice(0, 6).map(s => `<i class="${s === 'W' ? 'w' : s === '6' || s === '4' ? 's' : s && s !== '•' ? 'f' : ''}">${s === '•' ? '·' : s}</i>`).join('');
}
