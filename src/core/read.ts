/* ═══ ЧТЕНИЕ ПОКАЗАНИЙ ═══ одно и то же для роботов и для предупреждений на плане. Берёт только купленные снимки */

export const READ = {
  med: (a) => {
    const b = [...a].sort((x, y) => x - y);
    return b[b.length >> 1];
  },
  /* пики кривой. hw полуширина на половине высоты, по ней прикидывают глубину */
  peaks(o, sg, min) {
    const p = o.pts,
      L = [];
    for (let i = 2; i < p.length - 2; i++) {
      const v = p[i][1] * sg;
      if (v < min) continue;
      let top = 1;
      for (let k = -14; k <= 14; k++)
        if (p[i + k] && p[i + k][1] * sg > v) {
          top = 0;
          break;
        }
      if (!top) continue;
      let l = i,
        r = i;
      while (l > 0 && p[l][1] * sg > v / 2) l--;
      while (r < p.length - 1 && p[r][1] * sg > v / 2) r++;
      L.push({ x: p[i][0], v, hw: Math.min(i - l || 99, r - i || 99) * 10 });
    }
    return L.sort((a, b) => b.v - a.v);
  },
  /* самое сильное место на профиле: k номер столбца */
  max(o, k = 1, f = null) {
    let b = null;
    for (const p of o.pts) {
      const v = f ? f(p) : p[k];
      if (!b || v > b.v) b = { x: p[0], v };
    }
    return b;
  },
  at(o, x) {
    let b = o.pts[0];
    for (const p of o.pts) if (Math.abs(p[0] - x) < Math.abs(b[0] - x)) b = p;
    return Math.abs(b[0] - x) < 25 ? b[1] : null;
  },
  /* пятна на картинке тока */
  blobs(G, o, sg, th = 0.34) {
    const { v, nx, ny, st } = o,
      seen = new Uint8Array(nx * ny),
      L = [];
    for (let i = 0; i < nx * ny; i++) {
      if (seen[i] || !(v[i] * sg > th)) continue;
      const q = [i];
      seen[i] = 1;
      let n = 0,
        sx = 0,
        sy = 0,
        w = 0,
        m = 0,
        x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9;
      while (q.length) {
        const k = q.pop(),
          a = k % nx,
          b = (k / nx) | 0,
          x = o.gx + a * st,
          y = G.ground(x) + b * st,
          u = v[k] * sg;
        n++;
        sx += x * u;
        sy += y * u;
        w += u;
        m = Math.max(m, u);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        for (const [c, d] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const e = a + c,
            f = b + d;
          if (e < 0 || f < 0 || e >= nx || f >= ny) continue;
          const z = f * nx + e;
          if (!seen[z] && v[z] * sg > th) {
            seen[z] = 1;
            q.push(z);
          }
        }
      }
      if (n > 5) L.push({ x: sx / w, y: sy / w, v: m, n, a: (x1 - x0) / 2, b: (y1 - y0) / 2 });
    }
    return L.sort((a, b) => b.v * Math.sqrt(b.n) - a.v * Math.sqrt(a.n));
  },
  mean(G, o, x, y, a, b) {
    let s = 0,
      n = 0;
    for (let i = 0; i < o.nx; i++) {
      const X = o.gx + i * o.st;
      if (Math.abs(X - x) > a) continue;
      for (let j = 0; j < o.ny; j++) {
        const v = o.v[j * o.nx + i];
        if (v === v && Math.abs(G.ground(X) + j * o.st - y) < b) {
          s += v;
          n++;
        }
      }
    }
    return n ? s / n : 0;
  },
  /* короткие яркие дуги на звуке: чьи-то тела, но чьи, звук не говорит */
  arcs(o) {
    const L = [];
    for (const l of o.lines) {
      const p = l.p,
        w = p[p.length - 1][0] - p[0][0];
      if (l.s < 0.38 || w > 620 || w < 26) continue;
      const m = p[p.length >> 1],
        e = (p[0][1] + p[p.length - 1][1]) / 2,
        edge = p[0][0] < o.a + 14 || p[p.length - 1][0] > o.b - 14;
      if (edge && w > 260) continue;
      L.push({
        x: (p[0][0] + p[p.length - 1][0]) / 2,
        y: m[1],
        a: w / 2 + 6,
        h: e - m[1],
        s: l.s,
        t: Math.atan2(p[p.length - 1][1] - p[0][1], w),
      });
    }
    return L.filter((q) => q.h > 6 || q.s > 0.7);
  },
};
/* что из купленных снимков лежит на пути трубы. Правды здесь нет: снимок ошибся, и предупреждение ошибётся */
const seenCache = new WeakMap();
export const planWarnings = (G, r) => {
  const E = r.pts[r.pts.length - 1],
    K = seenCache,
    out = [];
  for (const o of G.readings) {
    if (o.id !== 'cur' && o.id !== 'snd') continue;
    let L = K.get(o);
    if (!L) {
      const box = (t, b, ea, eb) => ({ t, x: b.x, y: b.y, a: b.a + ea, b: b.b + eb });
      L =
        o.id === 'cur'
          ? [
              ...READ.blobs(G, o, 1, 0.36).map((b) => box('water', b, 4, 4)),
              ...READ.blobs(G, o, -1, 0.4).map((b) => box('dry', b, 2, 2)),
            ]
          : READ.arcs(o)
              .filter((a) => a.s > 0.6 && a.a < 170)
              .map((a) => ({ t: 'hard', x: a.x, y: a.y + 20, a: a.a + 6, b: 30 }));
      K.set(o, L);
    }
    for (const b of L) {
      if (((E[0] - b.x) / (b.a + 34)) ** 2 + ((E[1] - b.y) / (b.b + 40)) ** 2 < 1) continue;
      let s = 0,
        a = null;
      for (let i = 1; i < r.pts.length; i++) {
        const p = r.pts[i];
        s += Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]);
        const e = ((p[0] - b.x) / b.a) ** 2 + ((p[1] - b.y) / b.b) ** 2 < 1;
        if (e && !a)
          a = { s0: s, x: p[0], y: p[1], d: Math.round((p[1] - G.ground(p[0])) / 10) * 10, t: b.t };
        if (e) a.s1 = s;
      }
      if (a) out.push(a);
    }
  }
  out.sort((p, q) => p.s0 - q.s0);
  return out.filter((a, i) => !i || a.s0 > out[i - 1].s0 + 45);
};
export const WARNING_TEXT = { water: 'вода?', dry: 'камень или пустота?', hard: 'что-то твёрдое?' };
