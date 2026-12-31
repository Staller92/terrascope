import { TWINS } from '../content/hazards';
import { MATERIALS } from '../content/rocks';
import { bodyTop, ellipseRho, makeBody } from './geometry';
import { clamp, hash01, lerp, noise1, noise2d, smoothstep } from './math';
import { oreChance } from './world';

/* длинное тело считаем цепочкой коротких */
export const splitBody = (b) => {
  if (b.sp) return b.sp;
  const n = Math.max(1, Math.min(12, Math.round(b.a / b.b))),
    o = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * 2 - 1,
      h = Math.sqrt(1 - u * u);
    s += h;
    o.push([b.x + u * b.a * b.cs, b.y + u * b.a * b.sn, h]);
  }
  const A = Math.PI * b.a * b.b;
  return (b.sp = o.map((q) => [q[0], q[1], (q[2] / s) * A]));
};
/* картинка по глубине для ERT и IP: чем глубже, тем мутнее, место и глубина слегка врут */
export const depthImage = (w, x0, h, nz, deep, prop, sd) => {
  const st = 12,
    nx = Math.floor((2 * h) / st) + 1,
    ny = Math.floor(deep / st) + 1,
    v = new Float32Array(nx * ny).fill(NaN),
    L = [],
    ip = prop === 'p';
  w.bodies.forEach((b, i) => {
    const c = MATERIALS[b.type][prop] || 0,
      d = b.y - w.ground(b.x),
      s = w.seed * sd + i;
    if (Math.abs(b.x - x0) > h + b.a + 90 || Math.abs(c) < 0.06) return;
    const g = ip ? 26 + 0.11 * d : 10 + 0.05 * d,
      e = Math.min(1.5, nz) * (ip ? 1.5 : 1);
    L.push({
      c: c * Math.min(1, (b.b / (b.b + g * 0.55)) * (ip ? 1.9 : 1.4)) * Math.exp(-((d / 860) ** 2)),
      q: makeBody(
        b.type,
        b.x + e * 0.05 * d * noise1(s, 0.5),
        b.y + e * 0.085 * d * noise1(s, 7.5),
        b.a + g,
        b.b + g,
        b.t,
      ),
    });
  });
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 - h + i * st;
      if (x < 0 || x > w.W || j * st > 40 + (h - Math.abs(x - x0)) * 2.4) continue;
      const y = w.ground(x) + j * st;
      let q = 0;
      for (const b of L) {
        const r = ellipseRho(b.q, x, y);
        if (r < 1.35) q += b.c * smoothstep((1.35 - r) / 0.85);
      }
      q +=
        nz *
        (ip ? 0.07 + (0.1 * j) / ny : 0.1 + (0.12 * j) / ny) *
        noise2d(w.seed + sd * 3, x / 70, y / 45);
      v[j * nx + i] = clamp(q, ip ? 0 : -1, 1);
    }
  return { v, nx, ny, st, gx: x0 - h };
};
export const sampleLine = (w, x0, h, st, f) => {
  const o = [];
  for (let x = x0 - h; x <= x0 + h; x += st) if (x >= 0 && x <= w.W) o.push(f(x));
  return o;
};
/* как громко отзывается верх каждого слоя. Границы лежат по порядку, поэтому геолог знает, которая чья */
const ECHO = [0, 0.28, 0.34, 0.46, 0.52, 0.85],
  WALK = 8;
/* эта линия сейсмики граница слоя? Какого? 0, если это дуга от тела или помеха */
export const layerOf = (l: { s: number; p: number[][] }) =>
  l.p[1][0] - l.p[0][0] === WALK ? Math.max(0, ECHO.indexOf(l.s)) : 0;

export const MEASURE = {
  mag(w, x0, h, nz) {
    return {
      pts: sampleLine(w, x0, h, 10, (x) => {
        const y0 = w.ground(x);
        let v = 0;
        for (const b of w.bodies) {
          const k = MATERIALS[b.type].k;
          if (k)
            for (const [bx, by, A] of splitBody(b)) {
              const z = Math.max(25, by - y0),
                d = x - bx,
                q = z * z + d * d;
              v += (k * A * (z * z - d * d)) / (q * q);
            }
        }
        return [x, v + nz * (6 * noise1(w.seed + 11, x / 34) + 4 * noise1(w.seed + 12, x / 120))];
      }),
    };
  },
  grav(w, x0, h, nz) {
    return {
      pts: sampleLine(w, x0, h, 10, (x) => {
        const y0 = w.ground(x);
        let v = 0;
        for (const b of w.bodies) {
          const k = MATERIALS[b.type].r;
          for (const [bx, by, A] of splitBody(b)) {
            const z = Math.max(25, by - y0),
              d = x - bx;
            v += (k * A * z) / (z * z + d * d);
          }
        }
        return [
          x,
          v * 0.01 +
            nz * (0.016 * noise1(w.seed + 21, x / 40) + 0.014 * noise1(w.seed + 22, x / 170)),
        ];
      }),
    };
  },
  cur: (w, x0, h, nz, deep) => depthImage(w, x0, h, nz, deep, 'c', 13),
  ip: (w, x0, h, nz, deep) => depthImage(w, x0, h, nz, deep, 'p', 17),
  /* сейсмика: линии границ и дуги от тел. Что именно отразило, не говорит */
  snd(w, x0, h, nz) {
    const L = [],
      er = (x) =>
        1 + nz * (0.022 * noise1(w.seed + 41, x / 420) + 0.01 * noise1(w.seed + 42, x / 130)),
      a = Math.max(0, x0 - h),
      b = Math.min(w.W, x0 + h),
      Y = (x, y) => {
        const g = w.ground(x);
        return g + (y - g) * er(x);
      };
    const gone = (x, y) => w.bodies.some((q) => q.type === 'diamond' && ellipseRho(q, x, y) < 1.15);
    ECHO.forEach((s, k) => {
      if (!k) return;
      let p = [],
        py = null;
      for (let x = a; x <= b; x += WALK) {
        const y = w.layer(k, x);
        if (gone(x, y) || (py !== null && Math.abs(y - py) > 16)) {
          if (p.length > 3) L.push({ s, p });
          p = [];
        }
        if (!gone(x, y)) p.push([x, Y(x, y)]);
        py = y;
      }
      if (p.length > 3) L.push({ s, p });
    });
    for (const q of w.bodies) {
      const s = MATERIALS[q.type].s;
      if (s < 0.2 || q.x + q.a < a || q.x - q.a > b) continue;
      for (const e of [-1, 1]) {
        const f = q.type === 'oil' ? (e > 0 ? 1.1 : 0.5) : e < 0 ? 1 : 0.5,
          p = [];
        for (let i = 0; i <= 18; i++) {
          const u = ((i / 18) * 2 - 1) * 0.96,
            m = q.type === 'oil' && e > 0 ? 0.75 : Math.sqrt(1 - u * u),
            dx = u * q.a,
            dy = e * q.b * m,
            x = q.x + dx * q.cs - dy * q.sn,
            y = q.y + dx * q.sn + dy * q.cs;
          if (x > a && x < b) p.push([x, Y(x, y)]);
        }
        if (p.length > 3) L.push({ s: Math.min(1, s * f), p });
      }
    }
    for (let i = 0; i < Math.round(6 * nz); i++) {
      const x = lerp(a, b, hash01(w.seed + 43, i + Math.round(x0))),
        y = w.ground(x) + 90 + 760 * hash01(w.seed + 44, i + Math.round(x0)),
        l = 30 + 60 * hash01(w.seed + 45, i),
        k = hash01(w.seed + 46, i) - 0.5,
        p = [];
      for (let q = -l; q <= l; q += 8) if (x + q > a && x + q < b) p.push([x + q, y + q * k * 0.5]);
      if (p.length > 3) L.push({ s: 0.16 + 0.16 * hash01(w.seed + 47, i), p });
    }
    return { lines: L, a, b };
  },
  soil(w, x0, h, nz) {
    return {
      pts: sampleLine(w, x0, h, 36, (x) => {
        let v = 0;
        for (const d of w.dust) v += d.v * Math.exp(-(((x - d.x) / d.w) ** 2));
        return [
          x,
          Math.max(
            0.6,
            1 +
              v * (1 + nz * 0.22 * noise1(w.seed + 51, x / 23)) +
              nz * 0.25 * noise1(w.seed + 52, x / 31),
          ),
        ];
      }),
      rock: w.rock(x0, w.ground(x0) + 70),
      chance: oreChance(w.mineral, w.P(x0)),
    };
  },
  /* гамма-съёмка: во сколько раз урана, тория и калия больше обычного */
  rad(w, x0, h, nz) {
    return {
      pts: sampleLine(w, x0, h, 20, (x) => {
        const o = [1, 1, 1];
        for (const b of w.bodies) {
          const g = MATERIALS[b.type].g;
          if (!g) continue;
          let bx = b.x;
          const t = bodyTop(b) - w.ground(b.x);
          if (b.type === 'gold') bx = b.x + (w.fx(w.faults[0], w.ground(b.x)) - b.x) * 0.6;
          const e = Math.exp(-t / 125) * Math.exp(-(((x - bx) / (55 + t * 0.28)) ** 2));
          for (let i = 0; i < 3; i++) o[i] += g[i] * e;
        }
        return [
          x,
          ...o.map((v, i) =>
            Math.max(
              0.5,
              v * (1 + nz * 0.1 * noise1(w.seed + 61 + i, x / 27)) +
                nz * 0.12 * noise1(w.seed + 65 + i, x / 60),
            ),
          ),
        ];
      }),
    };
  },
  /* каротаж вдоль готовой скважины: расстояние до ближайшего похожего тела. Сторону он не различает */
  log(w, hole, nz) {
    const F = [w.mineral, ...TWINS[w.mineral].map((t) => t.t)],
      L = w.bodies.filter((b) => F.includes(b.type) && !b.other),
      o = [],
      P = hole.pts;
    let s = 0;
    for (let i = 1; i < P.length && s < hole.s; i++) {
      const [a, b] = P[i - 1],
        [x, y] = P[i],
        l = Math.hypot(x - a, y - b);
      s += l;
      if (i % 3) continue;
      let m = 1e9;
      for (const q of L) {
        for (let k = 0; k < 24; k++) {
          const t = (k / 24) * 6.283,
            u = Math.cos(t) * q.a,
            v = Math.sin(t) * q.b;
          m = Math.min(m, Math.hypot(q.x + u * q.cs - v * q.sn - x, q.y + u * q.sn + v * q.cs - y));
        }
        if (ellipseRho(q, x, y) < 1) m = 0;
      }
      o.push([
        x,
        y,
        m < 220 ? Math.max(0, m * (1 + nz * 0.05 * noise1(w.seed + 71, s / 40))) : null,
        -(y - b) / l,
        (x - a) / l,
        s,
      ]);
    }
    let mn = null;
    for (const p of o) if (p[2] !== null && (!mn || p[2] < mn[2])) mn = [p[0], p[1], p[2], p[5]];
    return { pts: o, min: mn };
  },
};
