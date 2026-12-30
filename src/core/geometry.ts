/* ═══ ТЕЛА ═══ */
import type { Body, HazardId, OreId } from './types';

/* тело это эллипс. rho < 1 внутри, 0 в самом центре */
export const ellipseRho = (b: Body, x: number, y: number) => {
  const dx = x - b.x,
    dy = y - b.y,
    u = dx * b.cs + dy * b.sn,
    v = -dx * b.sn + dy * b.cs;
  return Math.hypot(u / b.a, v / b.b);
};
export const makeBody = (
  type: OreId | HazardId,
  x: number,
  y: number,
  a: number,
  b: number,
  tilt: number,
  o?: Partial<Body>,
): Body => Object.assign({ type, x, y, a, b, t: tilt, cs: Math.cos(tilt), sn: Math.sin(tilt) }, o);
export const bodyTop = (b: Body) => b.y - Math.hypot(b.a * b.sn, b.b * b.cs);
/* расстояние между телами по точкам контура */
export const bodyGap = (p: Body, q: Body) => {
  let m = 1e9;
  for (let i = 0; i < 12; i++) {
    const s = (i / 12) * 6.283,
      u = Math.cos(s) * p.a,
      v = Math.sin(s) * p.b,
      x = p.x + u * p.cs - v * p.sn,
      y = p.y + u * p.sn + v * p.cs,
      r = ellipseRho(q, x, y);
    if (r < 1) return 0;
    m = Math.min(m, (r - 1) * Math.min(q.a, q.b));
  }
  return m;
};
