/* узкие дорожки: пробы почвы кружками, радиометрия полосой жара, магнитка и гравика кривыми */
import type { Reading } from '../../core/types';
import { ORDINARY } from '../profile';

export interface Strip {
  X: (x: number) => number;
  W: number;
  top: number;
  height: number;
  part: (o: Reading) => number;
  tone: string;
}
export const drawSamples = (cx: CanvasRenderingContext2D, o: Reading, f: Strip) => {
  const y = f.top + f.height / 2,
    n = Math.ceil(o.pts.length * f.part(o));
  o.pts.slice(0, n).forEach(([x, v]: number[]) => {
    const k = Math.min(1, Math.max(0, (v - 1) / 4)),
      r = 2 + (f.height / 2 - 3) * k ** 0.7;
    cx.globalAlpha = 0.22 * k;
    cx.fillStyle = f.tone;
    cx.beginPath();
    cx.arc(f.X(x), y, r * 1.8, 0, 7);
    cx.fill();
    cx.globalAlpha = 0.45 + 0.55 * k;
    cx.beginPath();
    cx.arc(f.X(x), y, r, 0, 7);
    cx.fill();
  });
  cx.globalAlpha = 1;
};

const HEAT = ['#15304e', '#1c6f7d', '#3fae5a', '#d9d63c', '#f28b26', '#e8321c'];
const heat = (v: number) => HEAT[Math.min(5, Math.max(0, Math.floor(((v - 0.8) / 2.6) * 6)))];
export const ELEMENT = ['U', 'Th', 'K'];
/* U уран, Th торий, K калий. Буквы стоят слева и не уезжают вместе с картой */
export const drawGamma = (cx: CanvasRenderingContext2D, o: Reading, f: Strip, first: boolean) => {
  const pts = o.pts as number[][],
    row = f.height / 3,
    n = Math.max(2, Math.ceil(pts.length * f.part(o))),
    from = f.X(pts[0][0]),
    to = f.X(pts[n - 1][0]);
  for (let e = 0; e < 3; e++) {
    const g = cx.createLinearGradient(f.X(pts[0][0]), 0, f.X(pts[pts.length - 1][0]), 0);
    pts.forEach((p, i) => g.addColorStop(i / (pts.length - 1), heat(p[e + 1])));
    cx.fillStyle = g;
    cx.fillRect(from, f.top + e * row, to - from, row - 1);
    if (!first || to < 24 || row < 9) continue;
    cx.textAlign = 'right';
    const size = Math.min(11, row + 1);
    cx.font = `600 ${size}px system-ui, sans-serif`;
    const x = Math.max(18, from - 5),
      y = f.top + (e + 0.5) * row + size * 0.34;
    cx.fillStyle = 'rgba(255,244,228,.9)';
    cx.strokeStyle = '#0b0d14';
    cx.lineWidth = 3;
    cx.strokeText(ELEMENT[e], x, y);
    cx.fillText(ELEMENT[e], x, y);
  }
};

/* ── кривые: магнитка и гравика лежат в одной полосе ──
   Единицы у них разные, поэтому общая мера другая: «как гуляет пустая порода». Серая полоса у обеих одна и та же,
   всё, что вышло за неё, уже необычно. Дальше каждая растягивается до своего самого сильного места */
const BAND = 0.24,
  /* размах меньше этого не растягиваем: шум не должен выглядеть находкой */
  LEAST = 3;
type CurveId = 'mag' | 'grav';
export interface Curves {
  Y: (id: CurveId, v: number) => number;
  zero: number;
  /* верх и низ серой полосы */
  band: [number, number];
}
export const curvesOf = (all: Reading[], f: { top: number; height: number }): Curves => {
  const most = (id: CurveId) =>
      all.reduce(
        (m, o) => (o.id === id ? Math.max(m, ...o.pts.map((p: number[]) => Math.abs(p[1]))) : m),
        ORDINARY[id] * LEAST,
      ),
    top = { mag: most('mag'), grav: most('grav') },
    part = (id: CurveId, v: number) => {
      const a = Math.abs(v),
        u = ORDINARY[id];
      return (
        Math.sign(v) * (a <= u ? (a / u) * BAND : BAND + ((1 - BAND) * (a - u)) / (top[id] - u))
      );
    },
    /* ноль стоит так, чтобы кривым хватало места и вверх, и вниз */
    low = Math.max(
      BAND + 0.06,
      ...all.flatMap((o) => o.pts.map((p: number[]) => -part(o.id as CurveId, p[1]))),
    ),
    unit = (f.height - 8) / (1 + low),
    zero = f.top + 4 + unit;
  return {
    Y: (id, v) => zero - part(id, v) * unit,
    zero,
    band: [zero - BAND * unit, zero + BAND * unit],
  };
};
export const drawCurve = (
  cx: CanvasRenderingContext2D,
  o: Reading,
  f: Strip,
  c: Curves,
  /* где уже закрашено соседней съёмкой: второй раз не красим, иначе видно шов */
  full: [number, number][] = [],
) => {
  const id = o.id as CurveId,
    part = f.part(o),
    p = (o.pts as number[][]).slice(0, Math.max(2, Math.ceil(o.pts.length * part))),
    left = f.X(p[0][0]),
    right = f.X(p[p.length - 1][0]),
    run = () => {
      cx.beginPath();
      p.forEach((q, i) =>
        i ? cx.lineTo(f.X(q[0]), c.Y(id, q[1])) : cx.moveTo(f.X(q[0]), c.Y(id, q[1])),
      );
    };
  cx.save();
  cx.beginPath();
  /* цветом горит только то, что вышло из серой полосы, и только там, где ещё не закрашено */
  const [high, low] = c.band,
    hot = (from: number, to: number) => {
      cx.rect(from, f.top, to - from, high - f.top);
      cx.rect(from, low, to - from, f.top + f.height - low);
    };
  let at = left;
  for (const [a, b] of [...full].sort((q, w) => q[0] - w[0])) {
    if (a > at) hot(at, Math.min(a, right));
    at = Math.max(at, b);
  }
  if (at < right) hot(at, right);
  cx.clip();
  full.push([left, right]);
  run();
  cx.lineTo(right, c.zero);
  cx.lineTo(left, c.zero);
  cx.closePath();
  cx.fillStyle = f.tone + '66';
  cx.fill();
  cx.restore();
  run();
  cx.lineJoin = 'round';
  cx.strokeStyle = f.tone;
  cx.lineWidth = 2;
  cx.stroke();
  if (part < 1) {
    const [x, v] = p[p.length - 1];
    cx.fillStyle = f.tone;
    cx.beginPath();
    cx.arc(f.X(x), c.Y(id, v), 4, 0, 7);
    cx.fill();
  }
};
/* серая полоса под кривыми: так гуляет пустая порода. Только там, где мерили, и одна на обе кривые */
export const drawUsual = (
  cx: CanvasRenderingContext2D,
  all: Reading[],
  f: Pick<Strip, 'X' | 'part'>,
  c: Curves,
) => {
  const known = all
    .map((o) => {
      const n = Math.max(1, Math.ceil(o.pts.length * f.part(o)));
      return [f.X(o.pts[0][0]), f.X(o.pts[n - 1][0])];
    })
    .sort((a, b) => a[0] - b[0]);
  cx.fillStyle = 'rgba(255,244,228,.1)';
  let at = -Infinity;
  for (const [a, b] of known) {
    const from = Math.max(a, at);
    if (b > from) cx.fillRect(from, c.band[0], b - from, c.band[1] - c.band[0]);
    at = Math.max(at, b);
  }
};
