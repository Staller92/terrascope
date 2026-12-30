/* ═══ НЕДРА ═══ строятся один раз из зерна. Наружу не отдаются: игрок и роботы видят только сессию */
import type { Config, HazardId, Landform, OreId, World } from './types';
import { landformOf } from '../content/landforms';
import { HAZARDS, TWINS } from '../content/hazards';
import { ORES } from '../content/ores';
import { cloneConfig } from './config';
import { bodyGap, bodyTop, makeBody } from './geometry';
import { clamp, createRng, interpolate, lerp, noise1 } from './math';
import { solveWorld } from './well';

/* высота поверхности в метрах, вниз положительная */
export const makeGround = (form: Landform, flip: boolean, W: number) => {
  const g = form.g,
    n = g.length - 1,
    k = W / form.w;
  return (x: number) => {
    let p = clamp(x / W, 0, 1);
    if (flip) p = 1 - p;
    const i = Math.min(n - 1, Math.floor(p * n)),
      f = p * n - i;
    return (lerp(g[i], g[i + 1], f) - form.h) * k;
  };
};

export const makeWorld = (seed: number, mineral: OreId, cfg: Config): World => {
  for (let k = 0; k < 60; k++) {
    const w = tryWorld(seed * 101 + k, mineral, cfg);
    if (w) {
      w.seed = seed;
      return w;
    }
  }
  return tryWorld(
    seed * 101,
    mineral,
    Object.assign(cloneConfig(cfg), {
      map: Object.assign({}, cfg.map, { guardMin: 0, guardMax: 0, decoys: 0, strays: 0 }),
    }),
    true,
  );
};
export const tryWorld = (
  seed: number,
  mineral: OreId,
  cfg: Config,
  force?: boolean,
): World | null => {
  const r = createRng(seed),
    R = (a, b) => a + (b - a) * r(),
    W = cfg.map.width,
    D = cfg.map.depth,
    flip = r() < 0.5,
    form = landformOf(cfg),
    ground = makeGround(form, flip, W);
  const P = (x) => (flip ? 1 - x / W : x / W),
    X = (p) => (flip ? (1 - p) * W : p * W);
  /* кровля гранита: у гор близко, к озеру уходит вниз. Остальные слои делят толщу над ней */
  const bz = form.basement.map(([a, b]) => R(a, b)),
    f1 = R(0, 6),
    f2 = R(0, 6),
    a1 = R(9, 19),
    a2 = R(4, 9);
  const j = [R(0.85, 1.15), R(0.88, 1.12), R(0.9, 1.1), R(0.95, 1.05)],
    s1 = seed * 3 + 1;
  /* верхние пласты лежат почти ровно, глубокие повторяют кровлю гранита */
  const lay = (k, B) =>
      k === 1
        ? (34 + 0.02 * B) * j[0]
        : k === 2
          ? (66 + 0.07 * B) * j[1]
          : k === 3
            ? (88 + 0.25 * B) * j[2]
            : k === 4
              ? (62 + 0.61 * B) * j[3]
              : B,
    fold = [0, 0.15, 0.35, 0.7, 0.9, 1];
  const flat = (k, x) => {
    const g = ground(x);
    if (!k) return g;
    const B = interpolate(form.basementAt, bz, P(x));
    return (
      g +
      lay(k, B) +
      (a1 * Math.sin(x / 300 + f1) + a2 * Math.sin(x / 120 + f2)) * fold[k] +
      noise1(s1 + k, x / 90) * 5
    );
  };
  const world = {
    W,
    D,
    flip,
    ground,
    mineral,
    bodies: [],
    faults: [],
    domes: [],
    flat,
    P,
    X,
    cfg,
  } as any as World;
  /* разломы: сдвигают слои, у поверхности видны всем */
  const nf = 1 + (r() < 0.6 ? 1 : 0) + (mineral === 'gold' ? 1 : 0);
  for (let i = 0; i < nf; i++) {
    const x = X(i || mineral !== 'gold' ? R(0.08, 0.92) : R(...ORES.gold.zone));
    if (world.faults.some((f) => Math.abs(f.x - x) < 330)) continue;
    world.faults.push({
      x,
      k: (r() < 0.5 ? -1 : 1) * R(0.28, 0.62),
      th: (r() < 0.5 ? -1 : 1) * R(24, 46),
    });
  }
  const fx = (f, y) => f.x + f.k * (y - ground(f.x));
  world.fx = fx;
  world.layer = (k, x) => {
    let y = flat(k, x);
    if (!k) return y;
    for (const d of world.domes)
      y -= d.h * Math.exp(-(((x - d.x) / d.w) ** 2)) * (k > 1 ? 1 : 0.45);
    for (const f of world.faults) if (x > fx(f, y)) y += f.th * (k > 1 ? 1 : 0.5);
    return y;
  };
  world.rock = (x, y) => {
    let k = 5;
    while (k > 0 && y < world.layer(k, x)) k--;
    return k;
  };

  /* цель */
  const O = ORES[mineral],
    big = force ? 1 : r(),
    cls = big < 0.3 ? 0 : big < 0.8 ? 1 : big < 0.96 ? 2 : 3,
    x = X(R(...O.zone));
  let t;
  /* глубокая руда хуже видна, зато её больше */
  const deep =
      mineral === 'diamond' || mineral === 'gold' || mineral === 'uranium'
        ? 300
        : world.layer(mineral === 'oil' ? 4 : 5, x) - ground(x),
    sz = [0.78, 1, 1.35, 1.9][cls] * cfg.map.size * (1 + 0.95 * clamp((deep - 360) / 380, 0, 1)),
    a = R(...O.a) * sz,
    b = R(...O.b) * Math.sqrt(sz);
  if (mineral === 'iron')
    t = makeBody('iron', x, world.layer(5, x) + R(10, 130), a, b, R(-0.35, 0.35));
  if (mineral === 'copper') {
    const e = 40,
      s = Math.atan2(world.layer(5, x + e) - world.layer(5, x - e), 2 * e);
    t = makeBody('copper', x, world.layer(5, x) + R(-14, 26), a, b, clamp(s, -0.5, 0.5));
  }
  if (mineral === 'oil') {
    world.domes.push({ x, h: R(60, 90), w: a * R(1.05, 1.3) });
    t = makeBody('oil', x, world.layer(4, x) + b + R(6, 14), a, b, 0);
  }
  if (mineral === 'uranium')
    t = makeBody('uranium', x, world.layer(3, x) - b - R(2, 12), a, b, R(-0.06, 0.06));
  if (mineral === 'diamond') {
    const g = ground(x),
      top = R(140, 250);
    t = makeBody('diamond', x, g + top + a, a, b, Math.PI / 2 + R(-0.2, 0.2));
  }
  if (mineral === 'gold') {
    const f = world.faults[0],
      y = ground(f.x) + R(260, 640);
    t = makeBody('gold', fx(f, y), y, a, b, Math.atan2(1, f.k));
  }
  t.ore = 1;
  t.cls = sz < 0.95 ? 0 : sz < 1.4 ? 1 : sz < 2.1 ? 2 : 3;
  t.value = Math.round((O.value * (0.5 + 0.5 * sz)) / 50) * 50;
  if (
    t.x < 160 ||
    t.x > W - 160 ||
    t.y + Math.hypot(t.a * t.sn, t.b * t.cs) > D - 40 ||
    bodyTop(t) < ground(t.x) + 60
  )
    return null;
  world.target = t;
  world.bodies.push(t);
  const add = (b, d) => {
    if (b.x < 60 || b.x > W - 60 || bodyTop(b) < ground(b.x) + 45 || b.y + b.b > D - 15) return 0;
    if (world.bodies.some((q) => bodyGap(q, b) < d || bodyGap(b, q) < d)) return 0;
    world.bodies.push(b);
    return 1;
  };
  const bad = (type: HazardId, x: number, y: number) => {
      const q = HAZARDS[type];
      return makeBody(type, x, y, R(...q.a), R(...q.b), R(-q.tilt, q.tilt));
    },
    any = () => (['hard', 'water', 'void'] as HazardId[])[Math.floor(r() * 3)];
  /* стражи: стоят на прямой дороге к цели */
  const ng =
      cfg.map.guardMin +
      Math.floor(r() * (Math.max(cfg.map.guardMin, cfg.map.guardMax) - cfg.map.guardMin + 1)),
    tp = bodyTop(t),
    g0 = ground(t.x) + 60;
  let got = 0;
  for (let i = 0; i < ng; i++)
    for (let q = 0; q < 14; q++) {
      const y =
          tp - 45 > g0 ? lerp(g0, tp - 40, ng > 1 ? (i + R(0.15, 0.95)) / ng : R(0.25, 0.95)) : g0,
        w = bad(any(), 0, y);
      w.x = t.x + (r() < 0.72 ? R(-0.55, 0.55) : (r() < 0.5 ? -1 : 1) * R(1, 1.5)) * w.a;
      if (add(w, mineral === 'diamond' ? 12 : 26)) {
        got++;
        break;
      }
    }
  if (!force && got < Math.min(1, cfg.map.guardMin)) return null;
  /* двойники: на той же глубине и в тех же местах, где бывает цель, но в стороне от неё */
  for (let i = 0; i < cfg.map.decoys; i++)
    for (let q = 0, tw = TWINS[mineral][i % TWINS[mineral].length]; q < 24; q++) {
      let x = X(clamp(R(...O.zone) + R(-0.05, 0.05), 0.03, 0.97));
      const a = R(...tw.a),
        b = R(...tw.b);
      let y,
        tl = R(-0.2, 0.2);
      if (mineral === 'gold') {
        const f = world.faults.find((f) => f !== world.faults[0] && !f.used);
        if (!f) break;
        y = ground(f.x) + R(260, 560);
        x = fx(f, y);
        tl = Math.atan2(1, f.k);
        if (q > 20) break;
      } else if (Math.abs(x - t.x) < 360) continue;
      if (mineral === 'iron' || mineral === 'copper')
        y = world.layer(5, x) + R(-10, mineral === 'iron' ? 120 : 26);
      if (mineral === 'uranium') y = ground(x) + R(75, 170);
      if (mineral === 'diamond') {
        y = ground(x) + R(140, 250) + a;
        tl = Math.PI / 2 + R(-0.2, 0.2);
      }
      if (mineral === 'oil') {
        const d = { x, h: R(60, 90), w: a * R(1.05, 1.3) };
        if (world.domes.some((o) => Math.abs(o.x - x) < 420)) continue;
        world.domes.push(d);
        y = world.layer(4, x) + b + R(6, 14);
        tl = 0;
        const w = makeBody('water', x, y, a, b, 0, { twin: 1 });
        if (add(w, 30)) break;
        world.domes.pop();
        continue;
      }
      if (add(makeBody(tw.t, x, y, a, b, tl, { twin: 1 }), 36)) {
        if (mineral === 'gold') world.faults.find((f) => f !== world.faults[0] && !f.used).used = 1;
        break;
      }
    }
  for (let i = 0; i < cfg.map.strays; i++)
    for (let q = 0; q < 12; q++) {
      const x = R(80, W - 80);
      if (add(bad(any(), x, ground(x) + R(90, 640)), 34)) break;
    }
  /* чужая руда: найдёшь случайно, заплатят немного */
  if (r() < 0.6) {
    const o =
        (Object.keys(ORES) as OreId[]).filter(
          (k) => k !== mineral && k !== 'oil' && k !== 'gold' && k !== 'uranium',
        )[Math.floor(r() * 2)] || 'iron',
      q = ORES[o],
      x = X(R(...q.zone)),
      a = R(...q.a) * 0.8,
      b = R(...q.b) * 0.8,
      y = ground(x) + (o === 'diamond' ? R(70, 150) + a : R(180, 480));
    if (Math.abs(x - t.x) > 380) {
      const w = makeBody(o, x, y, a, b, o === 'diamond' ? Math.PI / 2 : R(-0.3, 0.3));
      w.ore = 1;
      w.other = 1;
      w.value = q.value * 0.3;
      add(w, 40);
    }
  }
  /* приметы на земле: настоящая бывает не всегда, ложные бывают */
  world.signs = [];
  const far = (x) => world.signs.every((s) => Math.abs(s.x - x) > 150),
    dt = bodyTop(t) - ground(t.x);
  if (r() < (dt < 330 ? 0.7 : 0.4))
    world.signs.push({ x: clamp(t.x + R(-90, 90), 40, W - 40), k: O.sign });
  for (let i = 0; i < cfg.map.falseSigns; i++) {
    const x = R(80, W - 80);
    if (far(x) && Math.abs(x - t.x) > 300) world.signs.push({ x, k: O.sign });
  }
  if (r() < 0.5) {
    const L = Object.values(ORES)
        .map((o) => o.sign)
        .filter((k) => k !== O.sign),
      x = R(80, W - 80);
    if (far(x)) world.signs.push({ x, k: L[Math.floor(r() * L.length)] });
  }
  /* следы в почве: облако над рудой, снесённое вбок, и одно принесённое водой */
  world.dust = [
    {
      x:
        t.x +
        (mineral === 'gold' ? (fx(world.faults[0], ground(t.x)) - t.x) * 0.55 : 0) +
        R(-45, 45),
      w: 60 + dt * 0.2,
      v: 13 * Math.exp(-dt / 270),
    },
  ];
  if (r() < 0.6) {
    const x = X(R(...O.zone));
    if (Math.abs(x - t.x) > 420) world.dust.push({ x, w: R(50, 90), v: R(1.5, 3.6) });
  }
  /* двойник тоже оставляет следы: гранит светит, вода разносит медь и золото */
  for (const b of world.bodies)
    if (b.twin) {
      if (mineral === 'uranium')
        world.dust.push({ x: b.x + R(-40, 40), w: R(60, 100), v: R(3, 7) });
      if (mineral === 'copper' && b.type === 'water')
        world.dust.push({ x: b.x + R(-40, 40), w: R(60, 100), v: R(1.4, 3.6) });
      if (mineral === 'gold') {
        const f = world.faults.find((f) => Math.abs(fx(f, b.y) - b.x) < 9);
        if (f) world.dust.push({ x: f.x + (b.x - f.x) * 0.45, w: R(60, 110), v: R(1.8, 4.4) });
      }
    }
  world.seed = seed;
  if (!force && !solveWorld(world)) return null;
  return world;
};
/* где эта руда вообще бывает: 0 не бывает, 3 самое место. Это знание из учебника, а не о недрах */
export const oreChance = (mineral, p) => {
  const [a, b] = ORES[mineral].zone,
    m = (a + b) / 2,
    h = (b - a) / 2,
    d = Math.abs(p - m) / h;
  return d < 0.55 ? 3 : d < 1.02 ? 2 : d < 1.25 ? 1 : 0;
};
