/* ═══ ПРОХОДКА ═══ трубы, бур, камера. Исход уже решён правилами, здесь только зрелище */
T.bore = (h, onEnd) => {
  const V = T.view, G = V.G, S = T.snd, P = h.pts, L = h.s, calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let s = 0, t = 0, done = 0, joint = 0, last = -1, v = 0, hold = 0, DT = .016;
  const ev = h.end !== 'miss' ? (h.hit !== null && h.hit !== undefined ? h.hit : L) : h.near ? h.near.s : null, base = T.clamp(L / 4.2, 85, 230), at = q => { const e = V.cut(P, Math.max(0, q - 4), q + .01), b = e[e.length - 1] || P[0], a = e[0] || P[0]; return [b[0], b[1], Math.atan2(b[0] - a[0], b[1] - a[1])]; }, home = { ...V.cam }, zoom = T.clamp(V.W < 700 ? 2 : 2.3, 1, 4);
  const mat = q => { for (const c of h.core) if (q <= c.s1) return c.c; return 5; }, CH = { 0: ['#8a6b4e', '#6b4f39'], 1: ['#a34c39', '#7d3527'], 2: ['#e0b878', '#b98f55'], 3: ['#9b979b', '#6d686c'], 4: ['#d8c8a8', '#a99878'], 5: ['#5d5b66', '#3f3e47'], hard: ['#ffdf9a', '#ff9a4a', '#8a78a8'], water: ['#6fc4ff', '#2f86c8'], void: ['#555'], iron: ['#ff7a52', '#c9402a', '#ffd0a0'], copper: ['#6fe8b8', '#d98a4a', '#2fa884'], gold: ['#ffe27a', '#ffc22e', '#fff6cf'], oil: ['#1a1418', '#3a2c33', '#5a4650'], diamond: ['#d8fbff', '#8fe6ff', '#ffffff'], uranium: ['#e6f25a', '#a9b82e', '#3c4038'], graphite: ['#9aa4b0', '#3a4048'], thor: ['#d79a90', '#a4655c'] };
  /* лента керна внизу: что бур уже прошёл */
  const NC = { 0: '#7a6350', 1: '#94483a', 2: '#cba268', 3: '#857f84', 4: '#bda98a', 5: '#5a5864', iron: '#d2553a', copper: '#4fbf94', gold: '#ffcf4a', oil: '#2a2028', diamond: '#9fe8ff', uranium: '#d9e84a', graphite: '#39404a', thor: '#c98b80', hard: '#7b659a', water: '#3f9fe0', void: '#08080b' }, nm = c => typeof c === 'number' ? T.ROCK[c].n : (T.ORE[c] || T.BAD[c]).n;
  const A = { h, get s() { return s; }, skip: 0,
    tick(dt) {
      t += dt; DT = dt; if (t < .55) { aim(.6); return; } if (hold > 0) { hold -= dt; return; }
      let k = 1; if (ev !== null && s < ev + 30) { const d = ev - s; if (d < 95) k = T.lerp(.2, 1, T.clamp(d / 95, 0, 1)); if (d < 0) k = h.end === 'hit' ? .3 : .5; } if (mat(s) === 5) k *= .85; v = base * k * (A.skip ? 3.2 : 1) * (calm ? 2.5 : 1); const o = s; s = Math.min(L, s + v * dt); const [x, y, a] = at(s); aim(k); V.lightUp(x, y, 34);
      S.drill(T.clamp(s / 800, 0, 1), k < .5); if (k < .6 && Math.floor(t * (3 - k * 2)) !== last) { last = Math.floor(t * (3 - k * 2)); S.beat(1 - k); }
      if (Math.floor(s / 27) > joint) { joint = Math.floor(s / 27); S.clank(); }
      const m = mat(s); if (!calm) V.emit(x - Math.sin(a) * 6, y - Math.cos(a) * 6, Math.random() < .6 ? 1 : 2, CH[m], { v: 34, l: .7, r: 1.6 / V.s() * 1.5, g: 50, a: -Math.PI / 2 - a, w: 2.4 }); V.shake = calm ? 0 : (m === 'hard' ? 7 : 1.1);
      if (o < h.hit && s >= h.hit) { V.flash = .8; V.shake = calm ? 0 : 16; hold = .1; S.hit(); if (V.tw) V.wipe = { x, y, r: 6, slow: 1 }; V.emit(x, y, 90, CH[m], { v: 170, l: 1.4, r: 3 / V.s(), g: 150 }); T.game.struck(h); }
      if (s >= L - .01 && !done) { done = 1; S.stop(); if (h.end === 'hard') { S.broke(); V.shake = calm ? 0 : 20; V.emit(x, y, 70, ['#ffd98a', '#ff8a3c', '#c9ced6'], { v: 200, l: 1.1, r: 2.6 / V.s() }); } else if (h.end === 'water') { S.broke(); V.emit(x, y, 90, CH.water, { v: 150, l: 1.5, r: 3 / V.s(), g: 40 }); } else if (h.end === 'void') { S.broke(); V.emit(x, y, 30, ['#8a8f96', '#5a5f66'], { v: 90, l: 1.2, r: 3 / V.s(), g: 320 }); } else if (h.end === 'miss') S.miss(); setTimeout(() => onEnd(home), h.end === 'hit' ? 1300 : 900); }
    },
    top(cx) {
      const m = V.W < 700 ? 12 : 28, hh = V.H < 480 ? 22 : 34, y0 = V.H - hh - (V.H < 480 ? 24 : 32), w = V.W - 2 * m, k = w / h.len; cx.fillStyle = 'rgba(8,12,18,.86)'; cx.fillRect(0, y0 - 14, V.W, V.H - y0 + 14); cx.fillStyle = '#161e29'; cx.fillRect(m, y0, w, hh); cx.font = V.F(12.5, 600); cx.textAlign = 'center'; cx.textBaseline = 'middle';
      for (const c of h.core) { if (c.s0 >= s) break; const a = m + c.s0 * k, b = m + Math.min(s, c.s1) * k; cx.fillStyle = NC[c.c]; cx.fillRect(a, y0, Math.max(1, b - a), hh); cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillRect(a, y0, 1, hh); const t = nm(c.c); if (b - a > cx.measureText(t).width + 14) { const dark = [2, 4, 'gold', 'diamond', 'uranium', 'copper'].includes(c.c); cx.fillStyle = dark ? '#1c140a' : '#fff'; cx.fillText(t, (a + b) / 2, y0 + hh / 2 + 1); } }
      if (h.near && s > h.near.s) { const X = m + h.near.s * k; cx.strokeStyle = '#ffd257'; cx.lineWidth = 2.5; cx.strokeRect(X - 9, y0 - 3, 18, hh + 6); } cx.fillStyle = '#fff'; cx.fillRect(m + s * k - 1, y0 - 6, 2.5, hh + 12); cx.textBaseline = 'alphabetic'; cx.font = V.F(12, 500); cx.fillStyle = 'rgba(214,222,228,.8)'; for (let q = 0; q <= h.len; q += h.len > 420 ? 200 : 100) { cx.textAlign = q ? 'center' : 'left'; cx.fillText(q + ' м', m + q * k, V.H - 9); }
    },
    draw(cx) {
      const Q = V.cut(P, 0, Math.max(.5, s)), z = V.s() / V.s0, w = T.clamp(8 * z / 2, 6, 12), [x, y, a] = at(Math.max(4, s)), [x0, y0] = P[0]; V.rig(x0, 1);
      cx.lineCap = 'butt'; cx.lineJoin = 'round'; V.line(V.cut(P, s, h.len), 'rgba(255,205,100,.35)', 2); V.line(Q, 'rgba(4,7,11,.95)', w + 5); V.line(Q, '#5b636d', w); V.line(Q, '#aab4bf', w * .5); V.line(Q, 'rgba(255,255,255,.55)', w * .16);
      for (let q = 27 - ((s + 1e-6) % 27), n = 0; q < s && n < 60; q += 27, n++) { const [jx, jy, ja] = at(s - (s % 27) - n * 27 < 0 ? 0 : s - (s % 27) - n * 27); const X = V.X(jx), Y = V.Y(jy); if (Y < -20) break; if (Y > V.H + 20) continue; cx.save(); cx.translate(X, Y); cx.rotate(-ja); cx.fillStyle = '#2b3139'; cx.fillRect(-w * .72, -3.6, w * 1.44, 7.2); cx.fillStyle = '#8d97a2'; cx.fillRect(-w * .72, -3.6, w * 1.44, 2.2); cx.restore(); }
      const X = V.X(x), Y = V.Y(y), g = cx.createRadialGradient(X, Y, 2, X, Y, 90); g.addColorStop(0, 'rgba(255,200,110,.42)'); g.addColorStop(1, 'rgba(255,170,70,0)'); cx.globalCompositeOperation = 'lighter'; cx.fillStyle = g; cx.fillRect(X - 90, Y - 90, 180, 180); cx.globalCompositeOperation = 'source-over';
      const b = T.img.bit, bh = w * 7.2, bw = bh * .415; cx.save(); cx.translate(X, Y); cx.rotate(-a); if (b && b.naturalWidth) { const fl = Math.sin(t * 34) > 0 ? 1 : -1; cx.scale(done ? 1 : fl, 1); cx.drawImage(b, -bw / 2, -bh * .93, bw, bh); } cx.restore();
      /* наверху уходит в землю очередная труба */
      const u = (s % 27) / 27, RY = V.Y(y0); if (RY > -40) { const hh = 118 * V.s(); cx.fillStyle = '#c4ccd4'; cx.fillRect(V.X(x0) - 2.5, RY - hh * (1 - u) * .8, 5, hh * (1 - u) * .8); }
      if (!done) V.tag(X + 34, Y - 6, `${Math.round(y - G.ground(x))} м`, '#fff', 'left', 15);
      if (h.end === 'hit' && s >= h.hit) { const r = 20 + ((t * 60) % 60); cx.strokeStyle = `rgba(255,220,120,${1 - r / 80})`; cx.lineWidth = 3; cx.beginPath(); cx.arc(X, Y, r, 0, 7); cx.stroke(); }
    }
  };
  const aim = k => { const [x, y] = at(s), c = V.cam, e = calm ? 1 : 1 - Math.exp(-DT * 5.4), zt = k < .5 ? zoom * 1.35 : zoom; c.z += (zt - c.z) * e * .8; c.x += (x - c.x) * e; c.y += (y + 40 - c.y) * e; V.fit(); };
  V.anim = A; V.plan = null; return A;
};
