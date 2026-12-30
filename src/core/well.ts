/* ═══ ТРУБА ═══ скважина начинается вертикально и поворачивает не круче предела. План: вышка, изгиб (если нужен), цель */
import type { Config, Route, WellPlan, World } from './types';
import { HAZARDS } from '../content/hazards';
import { ellipseRho } from './geometry';
import { clamp, lerp } from './math';

/* вести трубу из точки под углом t через цели. Возвращает точки и дошли ли. skip: сколько изгибов прошли рядом */
export const follow = (
  x: number,
  y: number,
  t: number,
  aim: number[][],
  R: number,
  depth: number,
) => {
  const st = 6,
    P = [[x, y]];
  let i = 0,
    best = 1e9,
    n = 0,
    skip = 0;
  const last = () => i === aim.length - 1;
  while (n++ < 700) {
    const [ax, ay] = aim[i],
      dx = ax - x,
      dy = ay - y,
      d = Math.hypot(dx, dy);
    if (d <= st * 1.1) {
      if (last()) {
        P.push([ax, ay]);
        return { pts: P, ok: true, skip };
      }
      i++;
      best = 1e9;
      continue;
    }
    /* точка внутри круга самого крутого поворота: довернуть уже нельзя. Изгиб тогда проходим рядом, а конец считаем недостижимым */
    if (d > best + 0.01) {
      const e = Math.atan2(dx, dy) > t ? 1 : -1,
        tight = Math.hypot(ax - x - e * R * Math.cos(t), ay - y + e * R * Math.sin(t)) < R - 3;
      if (tight || dy < 0) {
        if (last()) return { pts: P, ok: d < 14, skip };
        i++;
        skip++;
        best = 1e9;
        continue;
      }
    }
    best = Math.min(best, d);
    /* угол от вертикали: 0 вниз, плюс вправо. Вверх бурить нельзя */
    let w = Math.atan2(dx, dy);
    w = clamp(w, -1.6, 1.6);
    t += clamp(w - t, -st / R, st / R);
    x += Math.sin(t) * st;
    y += Math.cos(t) * st;
    if (y > depth) return { pts: P, ok: false, skip };
    P.push([x, y]);
  }
  return { pts: P, ok: false, skip };
};
export const lengthOf = (P: number[][]) => {
  let len = 0;
  for (let k = 1; k < P.length; k++)
    len += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  return len;
};
export const routeWell = (
  ground: (x: number) => number,
  plan: WellPlan,
  cfg: Config,
  depth: number,
): Route => {
  const aim = [];
  if (plan.bend) aim.push([plan.bend.x, plan.bend.y]);
  aim.push([plan.end.x, plan.end.y]);
  const { pts, ok } = follow(plan.x0, ground(plan.x0), 0, aim, cfg.drill.radius, depth),
    len = lengthOf(pts);
  return { pts, len, ok, cost: Math.round((cfg.drill.rig + len * cfg.drill.meter) / 10) * 10 };
};
/* край тела точками */
export const rimOf = (t: any): number[][] =>
  t.rim ||
  (t.rim = [...Array(36).keys()].map((k) => {
    const u = Math.cos((k / 36) * 6.2832) * t.a,
      v = Math.sin((k / 36) * 6.2832) * t.b;
    return [t.x + u * t.cs - v * t.sn, t.y + u * t.sn + v * t.cs];
  }));
/* чем кончится скважина, если пройти её по этим недрам */
export const walkWell = (w: World, pts: number[][], cfg: Config) => {
  let s = 0,
    inb = null,
    pen = 0,
    hit = null,
    acc = 1e9,
    near = 1e9,
    ns = 0,
    end = 'miss',
    se = 0;
  const core = [],
    ores = [],
    duds = [];
  /* рядом ли руда, меряем настоящими метрами до края тела */
  const t = w.target,
    rim = rimOf(t);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1],
      [x1, y1] = pts[i],
      l = Math.hypot(x1 - x0, y1 - y0),
      n = Math.max(1, Math.round(l / 2));
    for (let j = 1; j <= n; j++) {
      const x = lerp(x0, x1, j / n),
        y = lerp(y0, y1, j / n),
        ds = l / n;
      s += ds;
      let b = null;
      for (const q of w.bodies)
        if (Math.abs(q.x - x) < q.a + q.b && ellipseRho(q, x, y) < 1) {
          b = q;
          break;
        }
      const r = ellipseRho(t, x, y),
        r0 = Math.abs(x - t.x) + Math.abs(y - t.y);
      if (!hit && r0 < (t.a + 60) * 1.5) {
        let d = 1e9;
        for (const p of rim) d = Math.min(d, Math.hypot(p[0] - x, p[1] - y));
        if (d < near) {
          near = d;
          ns = s;
        }
      }
      const c = b ? b.type : w.rock(x, y);
      if (!core.length || core[core.length - 1].c !== c) core.push({ c, s0: s - ds, s1: s });
      else core[core.length - 1].s1 = s;
      if (b !== inb) {
        if (hit && inb === t) {
          se = s;
          return done('hit');
        }
        inb = b;
        pen = 0;
      }
      if (!b) continue;
      pen += ds;
      if (b === t) {
        hit = hit || { s: s - ds };
        acc = Math.min(acc, r);
      } else if (b.ore) {
        if (!ores.includes(b)) ores.push(b);
      } else if (HAZARDS[b.type].dud) {
        if (!duds.includes(b.type)) duds.push(b.type);
      } else if (pen >= cfg.drill.graze) {
        se = s;
        return done(hit ? 'hit' : b.type);
      }
    }
  }
  se = s;
  return done(hit ? 'hit' : 'miss');
  function done(e) {
    end = e;
    return {
      end,
      s: se,
      hit: hit && hit.s,
      acc: hit ? clamp(1 - acc, 0, 1) : 0,
      core,
      near: near < 34 ? { s: ns, v: clamp(1 - near / 34, 0, 1) } : null,
      ores,
      duds,
    };
  }
};
/* есть ли вообще дорога к цели: прямая, наклонная или с одним изгибом. Самую дешёвую знает только всезнающий робот */
export const solveWorld = (w) => {
  if (w.sol !== undefined) return w.sol;
  const t = w.target,
    cfg = w.cfg,
    D = w.D,
    ok = (p) => {
      const r = routeWell(w.ground, p, cfg, D);
      if (!r.ok) return null;
      const e = walkWell(w, r.pts, cfg);
      return e.end === 'hit' && e.acc > 0.55 ? { p, r, e } : null;
    };
  let B = null;
  const tr = (p) => {
    const q = ok(p);
    if (q && (!B || q.r.cost < B.r.cost)) B = q;
  };
  const E =
    t.type === 'diamond'
      ? [
          [t.x, t.y],
          [t.x - t.cs * t.a * 0.5, t.y - Math.abs(t.sn) * t.a * 0.5],
        ]
      : [[t.x, t.y]];
  for (const [x, y] of E) tr({ x0: x, end: { x, y } });
  w.straight = !!B;
  if (!B)
    for (const [x, y] of E)
      for (const d of [-90, 90, -160, 160, -250, 250, -360, 360]) {
        const x0 = x + d;
        if (x0 > 20 && x0 < w.W - 20) tr({ x0, end: { x, y } });
      }
  if (!B)
    for (const [x, y] of E)
      for (const d of [0, -120, 120, -240, 240])
        for (const e of [-90, 90, -150, 150, -220, 220])
          for (const f of [0.35, 0.55, 0.75]) {
            const x0 = x + d,
              g = w.ground(x),
              by = lerp(g, y, f);
            if (x0 > 20 && x0 < w.W - 20) tr({ x0, bend: { x: x + e, y: by }, end: { x, y } });
          }
  return (w.sol = B);
};
