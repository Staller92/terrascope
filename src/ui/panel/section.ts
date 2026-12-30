/* общий разрез: место по горизонтали, глубина вниз.
   ERT закрашивает фон от фиолетового (проводит) до жёлтого (не проводит), IP ложится сверху жаром,
   сейсмика белыми линиями, разломы пунктиром там, где их пересекла сейсмика */
import { DEPTHS, units } from '../../content/depths';
import { METRE } from '../../content/scale';
import type { Reading } from '../../core/types';

export const DEPTH = units(DEPTHS.map);
const FINE = 4;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
type Stop = [number, string];
/* красный только у IP: иначе две картинки спорят */
export const ERT: Stop[] = [
  [-0.75, '#ffe54a'],
  [-0.45, '#b9e04a'],
  [-0.22, '#3fbf6a'],
  [-0.06, '#13809a'],
  [0.08, '#1454a8'],
  [0.3, '#2a35c4'],
  [0.55, '#6a2bd6'],
  [0.85, '#b03df0'],
];
export const IP: Stop[] = [
  [0.1, '#ff9a2e'],
  [0.35, '#ff6a24'],
  [0.65, '#ff2f1a'],
];
const color = (stops: Stop[], v: number) => {
  const i = stops.findIndex(([q]) => q > v);
  if (i === 0) return rgb(stops[0][1]);
  if (i < 0) return rgb(stops[stops.length - 1][1]);
  const [a, from] = stops[i - 1],
    [b, to] = stops[i],
    t = (v - a) / (b - a),
    p = rgb(from),
    q = rgb(to);
  return p.map((c, k) => c + (q[k] - c) * t);
};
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
  return { v: w ? sum / w : NaN, w };
};
const baked = new WeakMap<Reading, HTMLCanvasElement>();
const bake = (o: Reading) => {
  const c = document.createElement('canvas'),
    w = (c.width = (o.nx - 1) * FINE),
    h = (c.height = (o.ny - 1) * FINE),
    cx = c.getContext('2d')!,
    im = cx.createImageData(w, h);
  const half = ((o.nx - 1) * o.st) / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const { v, w: seen } = between(o, x / FINE, y / FINE);
      if (v !== v) continue;
      /* к краю съёмки картинка тает: там прибор уже почти не слышит */
      const side = Math.abs((x / FINE) * o.st - half),
        reach = 40 + (half - side) * 2.4 - (y / FINE) * o.st,
        soft = seen * Math.min(1, Math.max(0, reach / 90));
      let a: number, p: number[];
      if (o.id === 'cur') {
        p = color(ERT, v);
        a = 0.62 + 0.38 * Math.min(1, Math.abs(v) / 0.4);
      } else {
        const k = Math.min(1, Math.max(0, (v - 0.09) / 0.42)),
          line = [0.2, 0.34, 0.48].some((q) => Math.abs(v - q) < 0.008);
        p = line ? [255, 214, 150] : color(IP, v);
        a = line ? 0.95 : k ** 0.8 * 0.9;
      }
      im.data.set([...p, 255 * a * soft], (y * w + x) * 4);
    }
  cx.putImageData(im, 0, 0);
  return c;
};

export interface Frame {
  X: (x: number) => number;
  top: number;
  bottom: number;
  part: (o: Reading) => number;
  power: number;
}
const depthOf = (f: Frame) => (d: number) => f.top + (d / DEPTH) * (f.bottom - f.top);

export const drawHeat = (cx: CanvasRenderingContext2D, o: Reading, f: Frame) => {
  const Y = depthOf(f),
    part = f.part(o),
    left = f.X(o.gx),
    wide = f.X(o.gx + (o.nx - 1) * o.st) - left,
    tall = Y((o.ny - 1) * o.st) - f.top;
  if (!baked.has(o)) baked.set(o, bake(o));
  /* ERT проявляется сверху вниз вместе с током, IP разгорается после его выключения */
  const front = o.id === 'ip' || part >= 1 ? 1 : Math.max(0, (part - 0.2) / 0.74),
    shown = o.id !== 'ip' || part >= 1 ? 1 : Math.min(1, Math.max(0, (part - 0.57) / 0.25));
  cx.save();
  cx.beginPath();
  cx.rect(left, f.top, wide, tall * front);
  cx.clip();
  cx.globalAlpha = f.power * shown;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(baked.get(o)!, left, f.top, wide, tall);
  if (front > 0 && front < 1) {
    cx.fillStyle = '#c9fff4';
    cx.fillRect(left, f.top + tall * front - 1.5, wide, 1.5);
  }
  cx.restore();
};

type Line = { s: number; p: number[][]; tail?: boolean };
const at = (l: Line, x: number) => {
  const p = l.p;
  if (x < p[0][0] || x > p[p.length - 1][0]) return NaN;
  const k = Math.max(
      1,
      p.findIndex((q) => q[0] >= x),
    ),
    t = (x - p[k - 1][0]) / (p[k][0] - p[k - 1][0] || 1);
  return p[k - 1][2] + (p[k][2] - p[k - 1][2]) * t;
};
export const drawEchoes = (
  cx: CanvasRenderingContext2D,
  o: Reading,
  f: Frame,
  faults: { x: number; k: number }[],
) => {
  const Y = depthOf(f),
    part = f.part(o),
    lines = o.lines as Line[];
  cx.save();
  cx.beginPath();
  cx.rect(f.X(o.a), f.top, f.X(o.b) - f.X(o.a), f.bottom - f.top);
  cx.clip();
  if (part < 1) {
    /* линии появляются там, куда уже дошла волна */
    const r = Math.max(1, part * 1480 - 150);
    cx.beginPath();
    cx.ellipse(f.X(o.x), f.top, f.X(o.x + r) - f.X(o.x), Y(r) - f.top, 0, 0, 7);
    cx.clip();
  }
  /* тонкая слоистость между соседними границами: так видно, как лежат пласты */
  const beds = lines.filter(
      (l) => !l.tail && l.s > 0.26 && l.p[l.p.length - 1][0] - l.p[0][0] > 240,
    ),
    step = Math.max(12, (o.b - o.a) / 90);
  cx.strokeStyle = '#eaf4ff';
  cx.lineWidth = 0.7;
  cx.globalAlpha = 0.2 * f.power;
  cx.beginPath();
  let before: number[] = [];
  for (let x = o.a; x <= o.b; x += step) {
    const now = [60, ...beds.map((l) => at(l, x)).filter((d) => d === d), 880].sort(
      (a, b) => a - b,
    );
    if (before.length === now.length)
      for (let i = 1; i < now.length; i++) {
        const n = Math.max(2, Math.round((now[i] - now[i - 1]) / 34));
        for (let k = 1; k < n; k++) {
          const t = k / n;
          cx.moveTo(f.X(x - step), Y(before[i - 1] + (before[i] - before[i - 1]) * t));
          cx.lineTo(f.X(x), Y(now[i - 1] + (now[i] - now[i - 1]) * t));
        }
      }
    before = now;
  }
  cx.stroke();
  cx.lineCap = cx.lineJoin = 'round';
  for (const l of lines) {
    cx.beginPath();
    l.p.forEach((q, i) => (i ? cx.lineTo(f.X(q[0]), Y(q[2])) : cx.moveTo(f.X(q[0]), Y(q[2]))));
    cx.globalAlpha = 0.5 * f.power;
    cx.strokeStyle = '#05080c';
    cx.lineWidth = 2.6 + 2 * l.s;
    if (l.s > 0.3) cx.stroke();
    cx.globalAlpha = Math.min(1, 0.28 + l.s) * f.power;
    cx.strokeStyle = '#ffffff';
    cx.lineWidth = 0.8 + 1.7 * l.s;
    cx.stroke();
  }
  cx.setLineDash([7, 5]);
  cx.globalAlpha = 0.9 * f.power;
  cx.lineWidth = 1.7;
  for (const c of faults) {
    cx.beginPath();
    cx.moveTo(f.X(c.x), f.top);
    cx.lineTo(f.X(c.x + c.k * DEPTH), f.bottom);
    cx.stroke();
  }
  cx.restore();
};

/* глубина справа, чтобы не спорить с названиями слева */
export const drawDepths = (
  cx: CanvasRenderingContext2D,
  W: number,
  f: Pick<Frame, 'top' | 'bottom'>,
) => {
  const Y = (d: number) => f.top + (d / DEPTH) * (f.bottom - f.top);
  cx.textAlign = 'right';
  for (const v of [500, 1000, 1500, 2000]) {
    const d = v / METRE;
    cx.fillStyle = 'rgba(8,10,14,.6)';
    cx.fillRect(W - 62, Y(d) - 8, 49, 16);
    cx.fillStyle = 'rgba(255,244,228,.82)';
    cx.fillText(`${v} м`, W - 16, Y(d) + 4);
    cx.fillRect(W - 10, Y(d), 10, 1);
  }
};
