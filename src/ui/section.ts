/* разрезы внутри общего графика: место по горизонтали, глубина вниз, как рисуют геофизики.
   ERT закрашен ступенями, IP лежит поверх точками, сейсмика дорожками. Видно все сразу */
import type { Reading } from '../core/types';

export const DEPTH = 900;
/* порядок рисования: заливка, дорожки, точки */
export const SECTIONS = ['cur', 'snd', 'ip'];
export const isSection = (o: Reading) => SECTIONS.includes(o.id);
const FINE = 4,
  STEPS = 6;
/* от слабого ответа к сильному */
const COLD = ['#1d4a6b', '#1f6c9c', '#2590c4', '#3bb6e2', '#76d9f5', '#c4f5ff'],
  WARM = ['#5f361d', '#8f4820', '#bf5f22', '#e6802d', '#fba74b', '#ffd596'];
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/* значение между клетками съёмки */
const between = (o: Reading, x: number, y: number) => {
  const i = Math.floor(x),
    j = Math.floor(y);
  let sum = 0,
    w = 0;
  for (const [a, b] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    if (i + a >= o.nx || j + b >= o.ny) continue;
    const v = o.v[(j + b) * o.nx + i + a],
      k = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j);
    if (v !== v) continue;
    sum += v * k;
    w += k;
  }
  return w > 0.45 ? sum / w : NaN;
};
const baked = new WeakMap<Reading, HTMLCanvasElement>();
const bake = (o: Reading) => {
  const c = document.createElement('canvas'),
    w = (c.width = (o.nx - 1) * FINE),
    h = (c.height = (o.ny - 1) * FINE),
    cx = c.getContext('2d')!,
    im = cx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = between(o, x / FINE, y / FINE);
      if (v !== v) continue;
      const k = Math.min(STEPS - 1, Math.floor((Math.abs(v) / 0.72) * STEPS)),
        [r, g, b] = rgb((v > 0 ? COLD : WARM)[k]),
        /* обычная порода почти прозрачна, но край съёмки виден: здесь мерили, а там нет */
        a = Math.abs(v) < 0.08 ? 40 : 128 + 22 * k;
      im.data.set([r, g, b, a], (y * w + x) * 4);
    }
  cx.putImageData(im, 0, 0);
  return c;
};

/* сейсмограмма: каждая дорожка это один геофон. Вниз идёт время, то есть глубина,
   вправо дорожка отклоняется там, где вернулось эхо. Границы пород складываются в полосы */
const GAP = 6;
const traces = (cx: CanvasRenderingContext2D, o: Reading, f: Frame) => {
  const Y = (d: number) => f.top + (d / DEPTH) * (f.bottom - f.top),
    from = f.X(o.a),
    to = f.X(o.b),
    n = Math.max(8, Math.floor((to - from) / GAP)),
    part = f.part(o),
    front = part >= 1 ? 1e9 : part * 1480 - 150;
  const lobes = new Path2D(),
    wires = new Path2D();
  for (let i = 0; i <= n; i++) {
    const x = o.a + ((o.b - o.a) * i) / n,
      X = f.X(x),
      hits: [number, number][] = [];
    for (const l of o.lines as { s: number; p: number[][] }[]) {
      const p = l.p,
        k = p.findIndex((q, j) => j && p[j - 1][0] <= x && q[0] >= x);
      if (k < 1) continue;
      const t = (x - p[k - 1][0]) / (p[k][0] - p[k - 1][0] || 1),
        d = p[k - 1][2] + (p[k][2] - p[k - 1][2]) * t;
      if (Math.hypot(x - o.x, d) < front) hits.push([Y(d), l.s]);
    }
    let open = false;
    for (let y = f.top; y <= f.bottom; y++) {
      /* слабый шум есть на каждой дорожке, эхо это короткий всплеск вправо и влево */
      let a = 0.05 * Math.sin(i * 12.9 + y * 1.7) * Math.sin(i * 4.1 + y * 0.6);
      for (const [q, s] of hits) {
        const u = (y - q) / 2.3;
        if (Math.abs(u) < 4) a += s * (1 - u * u) * Math.exp(-u * u * 0.5);
      }
      const w = X + a * GAP * 1.25;
      if (y === f.top) wires.moveTo(w, y);
      else wires.lineTo(w, y);
      if (a > 0.09) {
        if (!open) lobes.moveTo(X, y);
        lobes.lineTo(w, y);
        open = true;
      } else if (open) {
        lobes.lineTo(X, y);
        lobes.closePath();
        open = false;
      }
    }
  }
  cx.strokeStyle = f.tone;
  cx.lineWidth = 0.8;
  cx.globalAlpha = 0.34 * f.power;
  cx.stroke(wires);
  cx.globalAlpha = 0.92 * f.power;
  cx.fillStyle = f.tone;
  cx.fill(lobes);
};

export interface Frame {
  X: (x: number) => number;
  top: number;
  bottom: number;
  part: (o: Reading) => number;
  tone: string;
  power: number;
}
export const drawSection = (cx: CanvasRenderingContext2D, o: Reading, f: Frame) => {
  const Y = (d: number) => f.top + (d / DEPTH) * (f.bottom - f.top),
    part = f.part(o);
  if (o.id === 'snd') {
    cx.save();
    traces(cx, o, f);
    cx.restore();
    return;
  }
  const left = f.X(o.gx),
    wide = f.X(o.gx + (o.nx - 1) * o.st) - left,
    tall = Y((o.ny - 1) * o.st) - f.top;
  cx.save();
  if (o.id === 'cur') {
    /* проявляется сверху вниз вместе с током */
    if (!baked.has(o)) baked.set(o, bake(o));
    const front = part >= 1 ? 1 : Math.max(0, (part - 0.2) / 0.74);
    cx.beginPath();
    cx.rect(left, f.top, wide, tall * front);
    cx.clip();
    cx.globalAlpha = f.power;
    cx.drawImage(baked.get(o)!, left, f.top, wide, tall);
    if (front > 0 && front < 1) {
      cx.fillStyle = f.tone;
      cx.fillRect(left, f.top + tall * front - 1.5, wide, 1.5);
    }
  } else {
    /* точки одного шага на экране: крупнее там, где земля дольше держит заряд */
    const shown = part >= 1 ? 1 : Math.min(1, Math.max(0, (part - 0.57) / 0.2)),
      gap = 7.5;
    cx.fillStyle = f.tone;
    cx.globalAlpha = 0.9 * shown * f.power;
    cx.beginPath();
    for (let y = f.top + gap / 2, r = 0; y < f.top + tall; y += gap, r++)
      for (let x = left + (r % 2 ? gap : gap / 2); x < left + wide; x += gap) {
        const v = between(o, ((x - left) / wide) * (o.nx - 1), ((y - f.top) / tall) * (o.ny - 1));
        if (!(v > 0.1)) continue;
        const q = Math.min(3.5, 0.5 + 5 * (v - 0.1));
        cx.moveTo(x + q, y);
        cx.arc(x, y, q, 0, 7);
      }
    cx.fill();
  }
  cx.restore();
};
/* глубина справа, чтобы не спорить с кривыми */
export const drawDepths = (
  cx: CanvasRenderingContext2D,
  W: number,
  top: number,
  bottom: number,
) => {
  cx.textAlign = 'right';
  for (const d of [200, 400, 600, 800]) {
    const y = top + (d / DEPTH) * (bottom - top);
    cx.fillStyle = 'rgba(255,240,220,.62)';
    cx.fillText(`${d} м`, W - 16, y + 4);
    cx.fillRect(W - 10, y, 10, 1);
  }
};
