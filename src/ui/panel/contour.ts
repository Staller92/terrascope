/* заряд IP линиями, как высоты на карте: под ними видно цветное поле ERT, и две картинки не спорят */
import type { Reading } from '../../core/types';
import { depthOf, type Frame } from './section';

/* с какого ответа рисуем линию, её цвет и толщина: чем сильнее заряд, тем ярче */
const LEVELS: [number, string, number][] = [
  [0.18, '#ffa94d', 1.2],
  [0.3, '#ff7a2e', 1.7],
  [0.44, '#ff4a26', 2.4],
];
type Cut = [number, number, number, number];
/* к краю съёмки прибор почти не слышит: линия там бледнее. Три ступени бледности на уровень */
const FADE = [0.35, 0.7, 1];
const ready = new WeakMap<Reading, Cut[][][]>();

/* соседние клетки чуть сглаживаем: дрожь прибора не должна рвать линии */
const smooth = (o: Reading) => {
  const out = new Float32Array(o.nx * o.ny).fill(NaN);
  for (let j = 0; j < o.ny; j++)
    for (let i = 0; i < o.nx; i++) {
      if (o.v[j * o.nx + i] !== o.v[j * o.nx + i]) continue;
      let sum = 0,
        w = 0;
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          const v = i + a < 0 || i + a >= o.nx ? NaN : o.v[(j + b) * o.nx + i + a];
          if (v !== v || v === undefined) continue;
          const k = Math.exp(-(a * a + b * b) / 2.4);
          sum += v * k;
          w += k;
        }
      out[j * o.nx + i] = sum / w;
    }
  return out;
};
/* где линия уровня пересекает клетки съёмки */
const trace = (o: Reading): Cut[][][] => {
  const half = ((o.nx - 1) * o.st) / 2,
    grid = smooth(o);
  return LEVELS.map(([level]) => {
    const out: Cut[][] = FADE.map(() => []);
    for (let j = 0; j < o.ny - 1; j++)
      for (let i = 0; i < o.nx - 1; i++) {
        const v = [
          grid[j * o.nx + i],
          grid[j * o.nx + i + 1],
          grid[(j + 1) * o.nx + i + 1],
          grid[(j + 1) * o.nx + i],
        ];
        if (v.some((q) => q !== q)) continue;
        const cut = (a: number, b: number) => (level - v[a]) / (v[b] - v[a]),
          on = (a: number, b: number) => v[a] < level !== v[b] < level,
          p: [number, number][] = [];
        if (on(0, 1)) p.push([i + cut(0, 1), j]);
        if (on(1, 2)) p.push([i + 1, j + cut(1, 2)]);
        if (on(3, 2)) p.push([i + cut(3, 2), j + 1]);
        if (on(0, 3)) p.push([i, j + cut(0, 3)]);
        const reach = 40 + (half - Math.abs(i * o.st - half)) * 2.4 - j * o.st,
          soft = Math.min(1, Math.max(0, reach / 90));
        if (soft < 0.12) continue;
        for (let q = 0; q + 1 < p.length; q += 2)
          out[Math.min(2, Math.floor(soft * 3))].push([...p[q], ...p[q + 1]]);
      }
    return out;
  });
};

export const drawContours = (cx: CanvasRenderingContext2D, o: Reading, f: Frame) => {
  if (!ready.has(o)) ready.set(o, trace(o));
  const Y = depthOf(f),
    part = f.part(o),
    /* линии разгораются после того, как выключили ток */
    shown = part >= 1 ? 1 : Math.min(1, Math.max(0, (part - 0.57) / 0.25));
  cx.save();
  cx.lineCap = 'round';
  LEVELS.forEach(([, color, width], n) =>
    FADE.forEach((fade, k) => {
      const cuts = ready.get(o)![n][k];
      if (!cuts.length) return;
      cx.beginPath();
      for (const [a, b, c, d] of cuts) {
        cx.moveTo(f.X(o.gx + a * o.st), Y(b * o.st));
        cx.lineTo(f.X(o.gx + c * o.st), Y(d * o.st));
      }
      cx.globalAlpha = 0.55 * fade * shown * f.power;
      cx.strokeStyle = '#05080c';
      cx.lineWidth = width + 1.8;
      cx.stroke();
      cx.globalAlpha = fade * shown * f.power;
      cx.strokeStyle = color;
      cx.lineWidth = width;
      cx.stroke();
    }),
  );
  cx.restore();
};
