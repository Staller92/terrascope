/* ═══ РОБОТ НА БУРОВОЙ ═══ ведёт скважину по шагам теми же кнопками, что и человек.
   Думает как геолог: где по приборам руда, туда и идём, всё остальное по пути обходим */
import type { Bore, BoreEvent, Hole, Point, Session, WellPlan } from '../core/types';
import { SENSE } from '../content/sense';
import { AGENTS } from './agents';

const ahead = (B: Bore, d: number): Point => ({
  x: B.tip.x + Math.sin(B.tip.t) * d,
  y: B.tip.y + Math.cos(B.tip.t) * d,
});
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/* дешёвый обход точки p по дороге к goal */
const around = (G: Session, B: Bore, p: Point, goal: Point) => {
  let best: { aims: Point[]; cost: number } | null = null;
  for (const side of [-1, 1])
    for (const w of [105, 150]) {
      const aims = [{ x: p.x + side * w, y: p.y }, goal],
        r = B.plan(aims);
      if (r.ok && r.cost < G.money - 50 && (!best || r.cost < best.cost))
        best = { aims, cost: r.cost };
    }
  return best;
};

export const drive = (G: Session, p: WellPlan, watch?: (e: BoreEvent) => void): Hole | null => {
  const goal = { x: p.end.x, y: p.end.y },
    B = G.spud({ x0: p.x0, aims: p.bend ? [p.bend, goal] : [goal] });
  if (!B) return null;
  let tries = 0,
    goalNow: Point = goal,
    detours = 0;
  for (let n = 0; n < 900; n++) {
    const e = B.go(30);
    if (!e) continue;
    watch?.(e);
    if (e.k === 'hit') break;
    if (e.k === 'broke') break;
    if (e.k === 'dud' && dist(B.tip, goalNow) < 130 && !B.signs.some((q) => q.ore > 0.15)) break;
    if (e.k === 'ping' && e.v! > 0.35) {
      const at = ahead(B, e.d!);
      if (dist(at, goalNow) < 105 || detours > 3) continue;
      const a = around(G, B, at, goalNow);
      if (a && B.steer(a.aims)) detours++;
      continue;
    }
    if (e.k === 'hard' || e.k === 'water' || e.k === 'void') {
      const at = ahead(B, 14),
        a = around(G, B, at, goalNow),
        slab = 55 * G.cfg.drill.meter * G.cfg.drill.slab,
        push = e.k === 'hard' ? slab : G.cfg.drill.casing;
      if (e.k !== 'void' && G.money > push + 400 && (!a || a.cost > push + 250)) {
        if (B.through() !== null) continue;
      }
      if (!a || detours++ > 4 || !B.steer(a.aims)) break;
      continue;
    }
    if (e.k === 'end') {
      /* план пройден, руды нет. Если в керне были вкрапления, она рядом: пробуем вбок */
      const top = B.signs.reduce((a, q) => (q.ore > a.ore ? q : a), { s: 0, ore: 0, wet: 0 });
      if (top.ore < 0.1 || tries > 2) break;
      const d = (1 - top.ore) * SENSE.halo + 26;
      let at: Point = B.tip,
        s = 0;
      for (let i = 1; i < B.pts.length; i++) {
        s += Math.hypot(B.pts[i][0] - B.pts[i - 1][0], B.pts[i][1] - B.pts[i - 1][1]);
        if (s >= top.s) {
          at = { x: B.pts[i][0], y: B.pts[i][1] };
          break;
        }
      }
      const list: Point[] =
        top.s > B.s - 14 && tries === 0
          ? [{ x: B.tip.x, y: Math.min(G.D - 12, B.tip.y + d) }]
          : [-1, 1]
              .map((q) => ({ x: at.x + q * d, y: Math.min(G.D - 12, at.y + 10) }))
              .sort((a, b) => dist(a, goal) - dist(b, goal));
      if (tries === 2) list.reverse();
      tries++;
      const ok = list.some((q) => {
        const r = B.plan([q]);
        if (!r.ok || r.cost > G.money - 20) return false;
        goalNow = q;
        return !!B.steer([q]);
      });
      if (!ok) break;
    }
  }
  return B.lift();
};

/* тот же геолог, но бурит по шагам */
export const driller = {
  n: 'Геолог на буровой',
  play(G: Session, r: () => number, opt?: any) {
    const old = G.drill;
    G.drill = (p) => drive(G, p);
    try {
      (AGENTS as any)[opt?.brain ?? 'geo'].play(G, r, opt);
    } finally {
      G.drill = old;
    }
  },
};
