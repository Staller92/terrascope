/* ═══ РОБОТЫ ═══ пользуются сессией, как человек: заказывают приборы, читают показания, ставят план. Недра им не видны */
import { ORES } from '../content/ores';
import { ellipseRho, makeBody } from '../core/geometry';
import { lerp } from '../core/math';
import { READ } from '../core/read';
import { solveWorld } from '../core/well';

/* дорога к точке в обход того, что робот считает препятствием */
export const planAround = (G, x, y, obs, straight) => {
  const free = (r) => {
    let m = 0;
    for (const [px, py] of r.pts)
      for (const o of obs) {
        const q = ellipseRho(o, px, py);
        if (q < 1) m += 1 - q;
      }
    return m;
  };
  let B = null;
  const tr = (p) => {
    if (p.x0 < 20 || p.x0 > G.W - 20) return;
    const r = G.plan(p);
    if (!r.ok || r.cost > G.money) return;
    const s = r.cost + free(r) * 900;
    if (!B || s < B.s) B = { s, p, r, f: free(r) };
  };
  tr({ x0: x, end: { x, y } });
  if (straight || (!B && G.money < G.minCost) || (B && B.f === 0)) return B && B.p;
  for (const d of [-90, 90, -160, 160, -250, 250, -360, 360]) tr({ x0: x + d, end: { x, y } });
  if (B && B.f === 0) return B.p;
  for (const d of [0, -120, 120, -240, 240])
    for (const e of [-90, 90, -160, 160, -230, 230])
      for (const f of [0.35, 0.55, 0.75]) {
        const x0 = x + d;
        if (x0 > 20 && x0 < G.W - 20)
          tr({ x0, bend: { x: x + e, y: lerp(G.ground(x0), y, f) }, end: { x, y } });
      }
  return B && B.p;
};
/* всё, что видно глазом и похоже на эту руду: приметы на земле и следы в слоях */
export const seen = (G) =>
  [
    ...G.signs.filter((s) => s.k === ORES[G.mineral].sign),
    ...G.traces.filter((s) => s.sign === ORES[G.mineral].sign),
  ].map((s) => s.x);
export const searchSpots = (G, half) => {
  const [a, b] = ORES[G.mineral].zone.map((p) => (G.flip ? 1 - p : p) * G.W).sort((x, y) => x - y),
    n = Math.max(1, Math.ceil((b - a) / (half * 1.9))),
    o = [];
  for (let i = 0; i < n; i++) o.push(lerp(a, b, (i + 0.5) / n));
  return o;
};
/* обычная глубина этой руды в этом месте: только по карте района */
export const usualDepth = (G, x) => {
  const g = G.ground(x),
    m = G.mineral;
  return m === 'iron'
    ? G.regional(5, x) + 65
    : m === 'copper'
      ? G.regional(5, x) + 6
      : m === 'oil'
        ? G.regional(4, x) - 45
        : m === 'diamond'
          ? g + 400
          : m === 'uranium'
            ? G.regional(3, x) - 16
            : g + 420;
};

export const AGENTS = {
  random: {
    n: 'Наугад',
    play(G, r) {
      while (G.state === 'play') {
        const s = searchSpots(G, 100),
          x = s[Math.floor(r() * s.length)] + (r() - 0.5) * 180;
        if (!G.drill({ x0: x, end: { x, y: Math.min(G.D - 20, usualDepth(G, x) + 30) } }))
          G.giveUp();
      }
    },
  },
  signs: {
    n: 'По приметам',
    play(G, r) {
      /* какая из примет настоящая, он не знает: проверяет в случайном порядке */
      const L = seen(G)
        .map((x) => ({ x, n: r() }))
        .sort((a, b) => a.n - b.n)
        .map((q) => q.x);
      while (G.state === 'play') {
        const x = L.length
          ? L.shift() + (r() - 0.5) * 60
          : lerp(ORES[G.mineral].zone[0], ORES[G.mineral].zone[1], r()) * G.W;
        const X = L.length || !G.flip ? x : x;
        if (!G.drill({ x0: X, end: { x: X, y: Math.min(G.D - 20, usualDepth(G, X) + 30) } }))
          G.giveUp();
      }
    },
  },
  one: {
    n: 'Один прибор',
    play(G) {
      const m = G.mineral,
        id = {
          iron: 'mag',
          copper: 'cur',
          oil: 'snd',
          diamond: 'mag',
          gold: 'soil',
          uranium: 'rad',
        }[m],
        C = [];
      if (id === 'soil') {
        for (const c of G.cracks) {
          const o = G.measure('soil', c.x);
          if (o) C.push(READ.max(o));
        }
      } else
        for (const x of searchSpots(G, G.half(id))) {
          if (G.money < 2600) break;
          const o = G.measure(id, x);
          if (!o) break;
          if (id === 'mag') C.push(...READ.peaks(o, 1, 60));
          if (id === 'rad') C.push(READ.max(o));
          if (id === 'cur') C.push(...READ.blobs(G, o, 1));
          if (id === 'snd') C.push(...READ.arcs(o).map((a) => ({ x: a.x, y: a.y + 12, v: a.s })));
        }
      C.sort((a, b) => b.v - a.v);
      for (const c of C) {
        if (G.state !== 'play') return;
        if (
          !G.drill({
            x0: c.x,
            end: {
              x: c.x,
              y: Math.min(
                G.D - 20,
                c.y || (c.hw ? G.ground(c.x) + c.hw * 1.8 + 60 : usualDepth(G, c.x) + 30),
              ),
            },
          })
        )
          break;
      }
      G.giveUp();
    },
  },
  all: {
    n: 'Всё подряд',
    play(G, r) {
      const L = G.signs.filter((s) => s.k === ORES[G.mineral].sign),
        x = L.length ? L[0].x : searchSpots(G, 100)[0];
      for (const id of G.tools)
        for (const d of [-330, 330]) if (id !== 'log' && G.money > 2200) G.measure(id, x + d);
      AGENTS.geo.play(G, r);
    },
  },
  geo: {
    n: 'Геолог',
    play(G, r, opt: { ban?: string[]; straight?: boolean } = {}) {
      const m = G.mineral,
        ban = opt.ban || [],
        D = READ,
        buy = (id, x) =>
          ban.includes(id) || !G.tools.includes(id)
            ? null
            : G.readings.find((q) => q.id === id && Math.abs(q.x - x) < q.half * 0.35) ||
              G.measure(id, x),
        keep = 1500,
        bad = [],
        sign = seen(G);
      /* 1. где искать. Глубину, на которой эта руда обычно лежит, робот знает из учебника */
      let C = [];
      const near = (x, d = 190) => sign.some((s) => Math.abs(s - x) < d),
        zu = (x) => usualDepth(G, x) - G.ground(x),
        fit = (z, x) => 0.25 + Math.exp(-(((z - zu(x)) / 190) ** 2)),
        uniq = (L, d) =>
          L.sort((a, b) => b.v - a.v).filter(
            (c, i) => L.findIndex((q) => Math.abs(q.x - c.x) < d) === i,
          );
      const walk = (k) => {
        for (const x of searchSpots(G, 200)) {
          const o = buy('soil', x),
            q = o ? D.max(o) : null;
          C.push({
            x: q && q.v > 1.6 ? q.x : x,
            v: (q ? Math.max(0, q.v - 1.5) * k : 0.3) + (near(x) ? 0.5 : 0),
          });
        }
      };
      if (m === 'iron' || m === 'diamond') {
        for (const x of searchSpots(G, 520)) {
          const o = buy('mag', x);
          if (o)
            C.push(
              ...D.peaks(o, 1, 35).map((p) => ({
                x: p.x,
                v:
                  (Math.min(p.v, 260) / 100) *
                  (m === 'iron' ? fit(p.hw * 1.95, p.x) : 1) *
                  (near(p.x) ? 1.4 : 1),
              })),
            );
        }
        for (const x of sign) if (C.every((c) => Math.abs(c.x - x) > 150)) C.push({ x, v: 0.35 });
        if (!C.length) walk(1);
        C = uniq(C, 130);
        for (const c of C.slice(0, 4)) {
          if (G.money < keep + 700) break;
          const o = buy('grav', c.x);
          if (!o) break;
          const q = D.peaks(o, m === 'iron' ? 1 : -1, 0.04).find((q) => Math.abs(q.x - c.x) < 110),
            g = D.at(o, c.x) || 0;
          c.v *=
            m === 'iron'
              ? (g > 0.3 ? 2.4 : g > 0.16 ? 1 : 0.3) * (q ? fit(q.hw, c.x) : 0.5)
              : g < -0.09
                ? 3
                : g < -0.03
                  ? 1.2
                  : 0.2;
        }
      }
      if (m === 'copper') {
        walk(0.8);
        if (Math.max(0, ...C.map((c) => c.v)) < 1.2)
          for (const x of searchSpots(G, 460)) {
            if (G.money < keep + 1200) break;
            const o = buy('grav', x);
            if (o)
              C.push(
                ...D.peaks(o, 1, 0.05).map((p) => ({
                  x: p.x,
                  v: Math.min(p.v, 0.22) * 4 * fit(p.hw, p.x),
                })),
              );
          }
      }
      if (m === 'oil') walk(0.6);
      if (m === 'uranium') {
        for (const x of searchSpots(G, 420)) {
          const o = buy('rad', x);
          if (!o) continue;
          const q = D.max(o, 1, (p) => p[1] - Math.max(0, p[2] - 1.3) * 1.1);
          C.push({ x: q.x, v: Math.max(0, q.v - 1.3) + (near(q.x) ? 0.5 : 0) });
        }
        if (!C.length) walk(0.8);
        else
          for (const c of uniq(C, 150).slice(0, 2)) {
            const o = buy('soil', c.x),
              q = o && D.max(o);
            if (q) {
              c.v += Math.max(0, q.v - 1.5) * 0.6;
              if (q.v > 2.4) c.x = (c.x + q.x) / 2;
            }
          }
      }
      if (m === 'gold')
        for (const c of G.cracks) {
          const o = buy('soil', c.x + 50 * Math.sign(c.k)),
            a = buy('rad', c.x),
            q = o && D.max(o),
            k = a && D.max({ pts: a.pts.filter((p) => Math.abs(p[0] - c.x) < 230) }, 3);
          C.push({
            x: c.x,
            k: c.k,
            v:
              (q ? Math.max(0, q.v - 1.5) : 0.1) +
              (k ? Math.max(0, k.v - 1.3) * 0.9 : 0.1) +
              (near(c.x) ? 0.3 : 0),
          });
        }
      C = m === 'gold' ? uniq(C, 1) : uniq(C, 110);
      /* 2. проверить место, 3. обойти препятствия, 4. бурить */
      const Q = C.slice(0, 5);
      for (const c of Q) {
        if (G.state !== 'play') return;
        let x = c.x,
          y = usualDepth(G, c.x),
          sure = 0.5;
        const need = G.minCost + 700;
        if (m === 'gold') {
          x = c.x + c.k * 420;
          y = G.ground(c.x) + 420;
          const q = buy('ip', x),
            o = buy('cur', x) || q;
          if (o) {
            if (
              q &&
              !D.blobs(G, q, 1, 0.16).some(
                (b) => Math.abs(b.x - c.x - c.k * (b.y - G.ground(c.x))) < 90,
              ) &&
              !c.again
            ) {
              c.again = 1;
              Q.push(c);
              continue;
            }
            const b = D.blobs(G, o, 1, 0.2).filter(
              (b) => Math.abs(b.x - c.x - c.k * (b.y - G.ground(c.x))) < 60,
            )[0];
            if (b) {
              x = b.x;
              y = b.y;
              sure = 1;
            } else if (c.v < 1.2) continue;
          }
        }
        if (m === 'copper') {
          const q = buy('ip', x),
            o = q || buy('cur', x),
            rank = (o) =>
              D.blobs(G, o, 1, 0.26)
                .map((b) => ({ b, s: b.v * Math.sqrt(b.n) * fit(b.y - G.ground(b.x), b.x) }))
                .sort((p, q) => q.s - p.s),
            B = o ? rank(o) : [];
          if (!B.length || B[0].s < 1.3) continue;
          let b = B[0].b;
          if (q && G.money > need + 500) {
            const e = buy('cur', b.x),
              f =
                e &&
                rank(e)
                  .map((z) => z.b)
                  .filter((z) => Math.hypot(z.x - b.x, z.y - b.y) < 150)[0];
            if (f) b = f;
          }
          const g = buy('grav', b.x);
          if (g && !c.again) {
            const dn = D.peaks(g, -1, 0.04).find(
              (q) => Math.abs(q.x - b.x) < 90 && q.hw > (b.y - G.ground(b.x)) * 0.42,
            );
            if (dn) {
              c.again = 1;
              Q.push(c);
              continue;
            }
          }
          x = b.x;
          y = b.y;
          sure = 1;
        }
        if (m === 'iron' && G.money > need + 900) {
          const o = buy('cur', x),
            b =
              o &&
              D.blobs(G, o, 1, 0.2).find(
                (b) => Math.abs(b.x - x) < 110 && Math.abs(b.y - usualDepth(G, x)) < 160,
              );
          if (b) {
            y = b.y;
            sure = 1;
          }
        }
        const snd = G.money > need + G.price('snd') ? buy('snd', x) : null,
          obs = bad.slice();
        if (snd) {
          const A = D.arcs(snd);
          let T0 = null;
          if (m === 'iron')
            T0 = A.filter(
              (a) => Math.abs(a.x - x) < 130 && a.s > 0.8 && Math.abs(a.y - usualDepth(G, x)) < 190,
            ).sort(
              (p, q) =>
                Math.abs(p.y - usualDepth(G, x)) +
                Math.abs(p.x - x) -
                Math.abs(q.y - usualDepth(G, x)) -
                Math.abs(q.x - x),
            )[0];
          if (m === 'oil') {
            T0 = A.filter(
              (a) => a.a > 60 && a.s > 0.6 && Math.abs(a.y - usualDepth(G, a.x)) < 170,
            ).sort((p, q) => q.s * q.a - p.s * p.a)[0];
            if (!T0 && sure < 0.8) continue;
          }
          if (m === 'uranium') {
            let q = null;
            for (const l of snd.lines)
              for (const p of l.p)
                if (
                  Math.abs(p[0] - x) < 9 &&
                  Math.abs(p[1] - G.regional(3, x)) < 70 &&
                  (!q || Math.abs(p[1] - G.regional(3, x)) < Math.abs(q[1] - G.regional(3, x)))
                )
                  q = p;
            if (q) y = q[1] - 16;
          }
          if (m === 'oil' && T0) {
            const c2 = buy('cur', T0.x);
            if (c2 && D.mean(G, c2, T0.x, T0.y + 12, 70, 40) > 0.12) continue;
          }
          if (T0) {
            x = T0.x;
            y = T0.y + (m === 'oil' ? -8 : 34);
          }
          for (const a of A)
            if (a !== T0 && a.s > 0.38 && !(Math.abs(a.x - x) < 70 && Math.abs(a.y - y) < 60))
              obs.push(makeBody('hard', a.x, a.y + 16, a.a + 22, 40, a.t));
        }
        if (G.money > need + G.price('cur')) buy('cur', x);
        for (const o of G.readings)
          if (o.id === 'cur' && Math.abs(o.x - x) < 400)
            for (const b of D.blobs(G, o, 1, 0.34))
              if (Math.hypot(b.x - x, b.y - y) > 80)
                obs.push(makeBody('water', b.x, b.y, b.a + 18, b.b + 14, 0));
        for (let k = 0; k < 3 && G.state === 'play'; k++) {
          const ex = m === 'uranium' ? 26 : m === 'copper' ? 16 + 0.07 * (y - G.ground(x)) : 0,
            p = planAround(G, x, Math.min(G.D - 15, y + ex), obs, opt.straight);
          if (!p) break;
          const h = G.drill(p);
          if (!h || G.state !== 'play') break;
          if (h.end !== 'miss') {
            let s = 0,
              q = h.pts[h.pts.length - 1];
            for (let i = 1; i < h.pts.length; i++) {
              s += Math.hypot(h.pts[i][0] - h.pts[i - 1][0], h.pts[i][1] - h.pts[i - 1][1]);
              if (s >= h.s) {
                q = h.pts[i];
                break;
              }
            }
            const o = makeBody('hard', q[0], q[1] + 10, 80, 44, 0);
            obs.push(o);
            bad.push(o);
            continue;
          }
          /* промах: каротаж говорит, далеко ли. Сторону робот выбирает ту, что ближе к прежней догадке */
          let L = null;
          if (G.money > G.minCost + G.price('log') + 300 && !ban.includes('log')) {
            const o = G.measure('log', h.pts[h.pts.length - 1][0], h.pts[h.pts.length - 1][1]);
            if (o) {
              for (const q of o.pts) if (q[2] !== null && (!L || q[2] < L[2])) L = q;
              if (!L) break;
            }
          }
          if (L && L[5] > h.s - 26) {
            const d = L[2] + 30;
            x = L[0] + L[4] * d;
            y = L[1] - L[3] * d;
          } else if (L) {
            const d = L[2] + 14,
              S = [1, -1]
                .map((e) => [L[0] + L[3] * d * e, L[1] + L[4] * d * e])
                .sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
            [x, y] = k ? S[1] : S[0];
          } else if (h.near) {
            x += [34, -68][k] || 0;
            y += 20;
          } else if (sure < 0.9) break;
          else {
            y += 26;
            x += [34, -68][k] || 0;
          }
        }
      }
      G.giveUp();
    },
  },
  oracle: {
    n: 'Всезнающий',
    play(G) {
      const q = solveWorld(G._cheat());
      if (q) G.drill(q.p);
      G.giveUp();
    },
  },
};
