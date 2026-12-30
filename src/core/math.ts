/* ═══ ОСНОВА ═══ случайность с зерном, мелкая математика */

export const createRng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
export const interpolate = (xs, ys, x) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i])
      return lerp(ys[i - 1], ys[i], smoothstep((x - xs[i - 1]) / (xs[i] - xs[i - 1])));
  return ys[ys.length - 1];
};
/* плавный шум: одно и то же место всегда даёт одно и то же число */
export const hash01 = (s, i) => {
  let h = Math.imul(s ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((i + 0x7f4a7c15) | 0, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 13;
  h = Math.imul(h, 0x297a2d39);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const noise1 = (s, x) => {
  const i = Math.floor(x),
    f = smoothstep(x - i);
  return lerp(hash01(s, i), hash01(s, i + 1), f) * 2 - 1;
};
export const noise2d = (s, x, y) => {
  const j = Math.floor(y),
    f = smoothstep(y - j);
  return lerp(noise1(s + j * 7919, x), noise1(s + (j + 1) * 7919, x), f);
};
