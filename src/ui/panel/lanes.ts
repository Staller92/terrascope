/* узкие дорожки: пробы почвы кружками, радиометрия полосой жара, магнитка и гравика кривыми */
import type { Reading, ToolId } from '../../core/types';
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
    if (!first || to < 24 || row < 6) continue;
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

/* меньше этого размаха кривая не растягивается: шум не должен выглядеть находкой */
const LEAST: Partial<Record<ToolId, number>> = { mag: 90, grav: 0.16 };
export const scaleOf = (all: Reading[]) =>
  all.reduce(
    (m, o) => Math.max(m, ...o.pts.map((p: number[]) => Math.abs(p[1]))),
    LEAST[all[0].id] ?? 1,
  );
/* ноль стоит так, чтобы кривой хватало места и вверх, и вниз */
export const zeroOf = (all: Reading[], scale: number, f: Strip) => {
  const low = Math.min(0, ...all.flatMap((o) => o.pts.map((p: number[]) => p[1]))) / scale,
    share = 1 / (1 + Math.max(0.16, -low));
  return { y: f.top + 3 + (f.height - 6) * share, unit: (f.height - 6) * share };
};
/* сколько это в самом большом кружке: без числа кружки разных съёмок не сравнить */
export const topOf = (all: Reading[]) =>
  Math.max(...all.flatMap((o) => o.pts.map((p: number[]) => p[1])));
export const drawCurve = (
  cx: CanvasRenderingContext2D,
  o: Reading,
  f: Strip,
  scale: number,
  zero: { y: number; unit: number },
  /* где уже закрашено соседней съёмкой: второй раз не красим, иначе видно шов */
  full: [number, number][] = [],
) => {
  const part = f.part(o),
    p = (o.pts as number[][]).slice(0, Math.max(2, Math.ceil(o.pts.length * part))),
    Y = (v: number) => zero.y - (v / scale) * zero.unit;
  const run = () => {
    cx.beginPath();
    p.forEach((q, i) => (i ? cx.lineTo(f.X(q[0]), Y(q[1])) : cx.moveTo(f.X(q[0]), Y(q[1]))));
  };
  const left = f.X(p[0][0]),
    right = f.X(p[p.length - 1][0]),
    usual = ORDINARY[o.id as 'mag' | 'grav'],
    high = Math.max(f.top, Y(usual)),
    low = Math.min(f.top + f.height, Y(-usual));
  cx.save();
  cx.beginPath();
  let at = left;
  for (const [a, b] of [...full].sort((q, w) => q[0] - w[0])) {
    if (a > at) cx.rect(at, f.top, Math.min(a, right) - at, f.height);
    at = Math.max(at, b);
  }
  if (at < right) cx.rect(at, f.top, right - at, f.height);
  cx.clip();
  full.push([left, right]);
  /* серая полоса: так гуляет пустая порода */
  cx.fillStyle = 'rgba(255,244,228,.1)';
  cx.fillRect(left, high, right - left, low - high);
  const area = () => {
    run();
    cx.lineTo(right, zero.y);
    cx.lineTo(left, zero.y);
    cx.closePath();
  };
  cx.fillStyle = f.tone + '22';
  area();
  cx.fill();
  /* цветом горит только то, что из полосы вышло */
  cx.save();
  cx.beginPath();
  cx.rect(left, f.top, right - left, high - f.top);
  cx.rect(left, low, right - left, f.top + f.height - low);
  cx.clip();
  cx.fillStyle = f.tone + '92';
  area();
  cx.fill();
  cx.restore();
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
    cx.arc(f.X(x), Y(v), 4, 0, 7);
    cx.fill();
  }
};
