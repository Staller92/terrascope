/* ═══ СКВАЖИНА ПО ШАГАМ ═══ буровик ведёт долото и сам решает у каждого препятствия.
   Наружу отдаётся только то, что видно на настоящей буровой: керн, эхо впереди, расход */
import type { Body, Bore, BoreEvent, BorePlan, BoreRoute, Point, Session, World } from './types';
import { SENSE } from '../content/sense';
import { CELL, CHANCE, RELICS } from '../content/relics';
import { HAZARDS } from '../content/hazards';
import { MATERIALS, ROCKS } from '../content/rocks';
import type { RelicId } from './types';
import { ellipseRho } from './geometry';
import { clamp, hash01, lerp } from './math';
import { follow, lengthOf, rimOf } from './well';

/* шаг правил. Кадры могут идти как угодно: события от них не зависят */
const STEP = 2;

const between = (P: number[][], s: number) => {
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1],
      [bx, by] = P[i],
      d = Math.hypot(bx - ax, by - ay);
    if (s <= d || i === P.length - 1) {
      const k = d ? Math.min(1, s / d) : 1;
      return { x: lerp(ax, bx, k), y: lerp(ay, by, k), t: Math.atan2(bx - ax, by - ay), i, k };
    }
    s -= d;
  }
  return { x: P[0][0], y: P[0][1], t: 0, i: 1, k: 0 };
};
const cut = (P: number[][], s: number) => {
  const q = between(P, s);
  return [...P.slice(0, q.i), [q.x, q.y]];
};

/* находка в клетке, если есть: где лежит и что это */
const relicIn = (w: World, seed: number, x: number) => {
  const c = Math.floor(x / CELL),
    h = (k: number) => hash01(seed * 131 + 77, c * 8 + k);
  if (h(0) > CHANCE) return null;
  const k = Math.min(5, Math.floor(h(1) * 6)),
    top = w.layer(k, x),
    low = k === 5 ? top + 170 : w.layer(k + 1, x),
    y = lerp(top, low, 0.2 + 0.6 * h(2)),
    all = (Object.keys(RELICS) as RelicId[]).filter((id) => RELICS[id].k.includes(k)),
    sum = all.reduce((a, id) => a + RELICS[id].rare, 0);
  let r = h(3) * sum;
  for (const id of all) if ((r -= RELICS[id].rare) <= 0) return { id, y, c };
  return null;
};

export const createBoring = (G: Session, w: World) => {
  const { drill } = G.cfg,
    taken = new Set<number>(),
    round = (v: number) => Math.round(v / 10) * 10;
  /* метр дорожает с крепостью породы и с глубиной */
  const price = (h: number, x: number, y: number) =>
    drill.meter * h * (1 + Math.max(0, y - w.ground(x)) / drill.deep);
  const known = (x: number, y: number) => {
    let k = 5;
    while (k > 0 && y < G.regional(k, x)) k--;
    return ROCKS[k].h;
  };
  const estimate = (P: number[][]) => {
    let c = 0;
    for (let i = 1; i < P.length; i++) {
      const [x, y] = P[i];
      c += Math.hypot(x - P[i - 1][0], y - P[i - 1][1]) * price(known(x, y), x, y);
    }
    return c;
  };
  const survey = (p: BorePlan): BoreRoute => {
    const y0 = w.ground(p.x0),
      f = follow(
        p.x0,
        y0,
        0,
        p.aims.map((a) => [a.x, a.y]),
        drill.turn,
        w.D,
      );
    return {
      pts: f.pts,
      ok: f.ok && !f.skip,
      kick: 0,
      len: lengthOf(f.pts),
      cost: round(drill.rig + estimate(f.pts)),
    };
  };

  const spud = (p: BorePlan): Bore | null => {
    const first = survey(p);
    if (G.state !== 'play' || G.bore || !first.ok || G.money < drill.rig + 200) return null;
    const heard = new Set<Body>(),
      passed = new Set<Body>();
    let done = 0 /* сколько пройдено по нынешней ветке плана */,
      inside: Body | null = null,
      closest = 1e9,
      hit = -1,
      debt = 0,
      lost = 0,
      mark = -9;
    const ores: { type: string; v: number }[] = [],
      duds: string[] = [];
    const pay = (v: number) => {
      const c = Math.min(G.money, v);
      G.money -= c;
      B.spent += c;
      return c;
    };
    const bodyAt = (x: number, y: number) =>
      w.bodies.find((q) => Math.abs(q.x - x) < q.a + q.b && ellipseRho(q, x, y) < 1) ?? null;
    const gap = (q: Body, x: number, y: number) => {
      if (Math.abs(q.x - x) + Math.abs(q.y - y) > (q.a + q.b + 160) * 1.5) return 1e9;
      let d = 1e9;
      for (const r of rimOf(q)) d = Math.min(d, Math.hypot(r[0] - x, r[1] - y));
      return d;
    };
    /* что радар слышит прямо по пути */
    const ahead = (): BoreEvent | null => {
      for (let d = 12; d <= SENSE.range; d += 8) {
        if (done + d > B.route.len) return null;
        const q = between(B.route.pts, done + d),
          b = bodyAt(q.x, q.y);
        if (!b || b === inside || heard.has(b) || passed.has(b)) continue;
        heard.add(b);
        return { k: 'ping', s: B.s, d, v: loud(b) };
      }
      return null;
    };
    const loud = (b: Body) => clamp((MATERIALS as any)[b.type].s * 0.85 + 0.15, 0, 1);

    const B: Bore = {
      pts: [[p.x0, w.ground(p.x0)]],
      s: 0,
      rest: 0,
      tip: { x: p.x0, y: w.ground(p.x0), t: 0 },
      route: first,
      core: [],
      signs: [],
      relics: [],
      branches: [],
      spent: 0,
      stuck: null,
      over: false,
      /* новый план от долота. Если отсюда не довернуть, уходим вбок выше по стволу: ищем самое глубокое место */
      plan(aims: Point[]) {
        const A = aims.map((a) => [a.x, a.y]),
          top = B.stuck ? Math.max(0, B.s - 26) : B.s;
        for (let s = top; ; s = Math.max(0, s - 8)) {
          const q = s >= B.s ? B.tip : between(B.pts, s),
            f = follow(q.x, q.y, s < 8 ? 0 : q.t, A, drill.turn, w.D);
          if ((f.ok && !f.skip) || !s) {
            const back = s < B.s - 1;
            return {
              pts: f.pts,
              ok: f.ok && !f.skip,
              kick: s,
              len: lengthOf(f.pts),
              cost: round(estimate(f.pts) + (back ? drill.window : 0)),
            };
          }
        }
      },
      steer(aims) {
        const r = B.plan(aims);
        if (!r.ok || B.over || G.money < drill.window) return null;
        if (r.kick < B.s - 1) {
          B.branches.push({ pts: B.pts, core: B.core });
          pay(drill.window);
          B.pts = cut(B.pts, r.kick);
          B.core = B.core.filter((c) => c.s0 < r.kick).map((c) => ({ ...c }));
          if (B.core.length) B.core[B.core.length - 1].s1 = r.kick;
          B.signs = B.signs.filter((q) => q.s <= r.kick);
          B.relics = B.relics.filter((q) => q.s <= r.kick);
          B.s = r.kick;
          mark = r.kick;
          const [x, y] = B.pts[B.pts.length - 1];
          B.tip = { x, y, t: r.kick < 8 ? 0 : between(B.pts, r.kick).t };
          inside = null;
        }
        B.route = r;
        B.stuck = null;
        B.rest = done = 0;
        return r;
      },
      through() {
        if (!B.stuck || B.stuck === 'void') return null;
        const c = B.stuck === 'water' ? drill.casing : 0;
        if (G.money < c) return null;
        if (c) pay(c);
        if (inside) passed.add(inside);
        B.stuck = null;
        return c;
      },
      go(ds) {
        if (B.over || B.stuck) return null;
        B.rest += ds;
        while (B.rest >= STEP) {
          if (done >= B.route.len - 0.01) {
            B.rest = 0;
            return { k: 'end', s: B.s };
          }
          const d = Math.min(STEP, B.route.len - done),
            q = between(B.route.pts, done + d),
            b = bodyAt(q.x, q.y),
            rock = b ? b.type : w.rock(q.x, q.y),
            h = b?.type === 'hard' ? drill.slab : b ? 1 : ROCKS[rock as number].h;
          if (b?.type === 'hard' && !passed.has(b)) {
            /* упёрлись: долото ещё снаружи */
            inside = b;
            B.stuck = 'hard';
            B.rest = 0;
            return { k: 'hard', s: B.s };
          }
          debt += d * price(h, q.x, q.y);
          if (debt >= 1) {
            const c = Math.floor(debt);
            if (G.money < c) return { k: 'broke', s: B.s };
            pay(c);
            debt -= c;
          }
          B.rest -= STEP;
          done += d;
          B.s += d;
          B.pts.push([q.x, q.y]);
          B.tip = { x: q.x, y: q.y, t: q.t };
          const last = B.core[B.core.length - 1];
          if (last && last.c === rock) last.s1 = B.s;
          else B.core.push({ c: rock as any, s0: B.s - d, s1: B.s });
          if (B.s - mark >= 6) {
            mark = B.s;
            /* керн: чем ближе руда, тем гуще вкрапления. С какой стороны, керн не говорит */
            const near = gap(w.target, q.x, q.y),
              wet = Math.min(
                1e9,
                ...w.bodies.filter((o) => o.type === 'water').map((o) => gap(o, q.x, q.y)),
              ),
              rough = 0.82 + 0.36 * hash01(G.seed * 7 + 5, Math.round(B.s / 6) * 31 + (p.x0 | 0));
            closest = Math.min(closest, near);
            B.signs.push({
              s: B.s,
              ore: b === w.target ? 1 : clamp((1 - near / SENSE.halo) * rough, 0, 0.92),
              wet: b?.type === 'water' ? 1 : clamp((1 - wet / SENSE.damp) * rough, 0, 0.92),
            });
          }
          if (b === w.target) {
            hit = B.s;
            return { k: 'hit', s: B.s };
          }
          if (b && b !== inside && !passed.has(b)) {
            inside = b;
            if (b.type === 'water') {
              B.stuck = 'water';
              const c = pay(drill.flood);
              lost += c;
              return { k: 'water', s: B.s, paid: c };
            }
            if (b.type === 'void') {
              B.stuck = 'void';
              const c = pay(drill.lost);
              lost += c;
              return { k: 'void', s: B.s, paid: c };
            }
            passed.add(b);
            if (b.ore) {
              const v = round(b.value * G.cfg.money.value);
              ores.push({ type: b.type, v });
              G.money += v;
              G.bonus += v;
              return { k: 'ore', s: B.s, what: b.type, paid: v };
            }
            duds.push(b.type);
            return { k: 'dud', s: B.s, what: b.type };
          }
          if (!b) inside = null;
          const r = relicIn(w, G.seed, q.x);
          if (r && !taken.has(r.c) && Math.abs(q.y - r.y) <= Math.max(2, d)) {
            taken.add(r.c);
            B.relics.push({ id: r.id, s: B.s });
            const v = RELICS[r.id].v;
            G.money += v;
            G.bonus += v;
            return { k: 'relic', s: B.s, what: r.id, paid: v };
          }
          const e = ahead();
          if (e) return e;
        }
        return null;
      },
      /* эхо от краёв, повёрнутых к долоту. Чем дальше, тем больше ошибка */
      radar() {
        const out: { x: number; y: number; v: number }[] = [],
          { x, y, t } = B.tip;
        w.bodies.forEach((b, n) => {
          if (b === inside || Math.abs(b.x - x) + Math.abs(b.y - y) > 800) return;
          const own = Math.hypot(b.x - x, b.y - y);
          rimOf(b).forEach((r, i) => {
            const dx = r[0] - x,
              dy = r[1] - y,
              d = Math.hypot(dx, dy);
            if (d > SENSE.range || d > own + b.b * 0.3) return;
            let turn = Math.atan2(dx, dy) - t;
            if (Math.abs(turn) > SENSE.cone) return;
            turn += (hash01(n * 97 + 3, i) - 0.5) * 0.16;
            const k = d * (1 + (hash01(n * 61 + 9, i) - 0.5) * 0.12);
            out.push({
              x: x + Math.sin(t + turn) * k,
              y: y + Math.cos(t + turn) * k,
              v: loud(b) * (1 - 0.55 * (d / SENSE.range)),
            });
          });
        });
        return out;
      },
      lift() {
        if (B.over) return G.holes[G.holes.length - 1];
        B.over = true;
        G.bore = null;
        let acc = 0;
        if (hit >= 0) {
          /* в руде бурим насквозь: точность это насколько близко прошли к середине */
          let { x, y } = B.tip,
            best = ellipseRho(w.target, x, y);
          for (let n = 0; n < 400 && ellipseRho(w.target, x, y) < 1; n++) {
            x += Math.sin(B.tip.t) * STEP;
            y += Math.cos(B.tip.t) * STEP;
            const r = ellipseRho(w.target, x, y);
            if (r < 1) {
              B.s += STEP;
              B.pts.push([x, y]);
              B.core[B.core.length - 1].s1 = B.s;
              best = Math.min(best, r);
            }
          }
          B.tip = { x: B.pts[B.pts.length - 1][0], y: B.pts[B.pts.length - 1][1], t: B.tip.t };
          acc = clamp(1 - best, 0, 1);
        }
        const hole = {
          pts: B.pts,
          len: B.s,
          s: B.s,
          end: hit >= 0 ? 'hit' : (B.stuck ?? 'miss'),
          hit: hit >= 0 ? hit : null,
          acc,
          cost: B.spent - lost,
          lost,
          gain: 0,
          core: B.core,
          signs: B.signs,
          branches: B.branches,
          relics: B.relics,
          near: hit < 0 && closest < 60 ? { s: B.s, v: clamp(1 - closest / 60, 0, 1) } : null,
          ores,
          duds,
        } as any;
        if (hit >= 0) {
          hole.gain = round(w.target.value * G.cfg.money.value * (0.5 + 0.5 * acc));
          hole.cls = w.target.cls;
          G.found = hole.gain;
          G.state = 'won';
        }
        G.holes.push(hole);
        G.check();
        return hole;
      },
    };
    if (HAZARDS[(bodyAt(p.x0, w.ground(p.x0) + 1)?.type ?? '') as 'hard']) return null;
    pay(drill.rig);
    G.bore = B;
    return B;
  };
  return { survey, spud };
};
