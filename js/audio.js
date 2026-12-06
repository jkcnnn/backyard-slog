// Synthesised sound effects (no audio files). Browsers only allow sound after a tap, so call
// unlock() from a tap handler before the first effect.
let AC = null, muted = false;

export function unlock() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
}
export const setMuted = m => { muted = !!m; };
export const isMuted = () => muted;

function noise(dur, freq, q, gain, shape) {
  if (!AC || muted) return;
  const n = AC.createBuffer(1, Math.ceil(AC.sampleRate * dur), AC.sampleRate), d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) { const u = i / d.length; d[i] = (Math.random() * 2 - 1) * (shape === 'swell' ? Math.sin(Math.PI * u) ** 0.6 : (1 - u) ** 3); }
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = n; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
  s.connect(f); f.connect(g); g.connect(AC.destination); s.start();
}
function tone(fr, dur, gain) {
  if (!AC || muted) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.frequency.value = fr; g.gain.setValueAtTime(gain, AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
  o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
}

export function sfx(k) {
  if (k === 'crack') { noise(0.09, 2400, 1.4, 1.2); tone(1150, 0.06, 0.25); }
  else if (k === 'edge') noise(0.05, 3200, 2, 0.6);
  else if (k === 'wicket') { noise(0.3, 1600, 0.7, 0.9); tone(520, 0.12, 0.15); }
  else if (k === 'crowd') noise(1.8, 900, 0.35, 0.55, 'swell');
}
