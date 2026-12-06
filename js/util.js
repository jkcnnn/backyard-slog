export const D2R = Math.PI / 180;
export const rnd = (a, b, r = Math.random) => a + r() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// Weighted pick from {key: weight}.
export function pick(weights, r = Math.random) {
  let sum = 0;
  for (const k in weights) sum += weights[k];
  let x = r() * sum;
  for (const k in weights) { x -= weights[k]; if (x <= 0) return k; }
  return Object.keys(weights)[0];
}

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Deterministic random numbers from a string seed (used so team squads never change).
export function seeded(s) {
  let h = 1779033703 ^ s.length;
  for (const c of s) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = h << 13 | h >>> 19; }
  return () => {
    h = Math.imul(h ^ h >>> 16, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
