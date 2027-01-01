/* где ещё не мерили: косая штриховка. Без неё пустое место путают с ответом «всё обычно» */
import type { Reading } from '../../core/types';
import { depthOf, type Frame } from './section';

const STEP = 9;
let made: { dpr: number; fill: CanvasPattern | null } | null = null;
const hatch = (cx: CanvasRenderingContext2D, dpr: number) => {
  if (made?.dpr === dpr) return made.fill;
  const c = document.createElement('canvas'),
    n = (c.width = c.height = Math.round(STEP * dpr)),
    q = c.getContext('2d')!;
  q.strokeStyle = 'rgba(255,240,220,.13)';
  q.lineWidth = dpr;
  q.beginPath();
  for (const d of [-n, 0, n]) {
    q.moveTo(d - 1, n + 1);
    q.lineTo(d + n + 1, -1);
  }
  q.stroke();
  const fill = cx.createPattern(c, 'repeat');
  fill?.setTransform(new DOMMatrix().scale(n ? STEP / n : 1));
  made = { dpr, fill };
  return fill;
};
const paint = (
  cx: CanvasRenderingContext2D,
  dpr: number,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  if (w < 1) return;
  cx.fillStyle = hatch(cx, dpr) ?? 'transparent';
  cx.fillRect(x, y, w, h);
};

/* узкая дорожка: штрихуем промежутки между съёмками */
export const hatchLane = (
  cx: CanvasRenderingContext2D,
  dpr: number,
  all: Reading[],
  f: Pick<Frame, 'X' | 'part'> & { W: number; top: number; height: number },
) => {
  const known = all
    .map((o) => {
      const n = Math.max(1, Math.ceil(o.pts.length * f.part(o)));
      return [f.X(o.pts[0][0]) - 4, f.X(o.pts[n - 1][0]) + 4];
    })
    .sort((a, b) => a[0] - b[0]);
  let at = 0;
  for (const [a, b] of known) {
    paint(cx, dpr, at, f.top, Math.min(a, f.W) - at, f.height);
    at = Math.max(at, b);
  }
  paint(cx, dpr, at, f.top, f.W - at, f.height);
};

/* воронка, которой слышат ERT и IP: чем глубже, тем уже */
const funnel = (cx: CanvasRenderingContext2D, o: Reading, f: Frame, part: number) => {
  const Y = depthOf(f),
    half = ((o.nx - 1) * o.st) / 2,
    mid = o.gx + half,
    deep = (o.ny - 1) * o.st * Math.min(1, part),
    low = Math.max(0, half - Math.max(0, (deep - 40) / 2.4));
  cx.moveTo(f.X(mid - half), f.top);
  cx.lineTo(f.X(mid + half), f.top);
  cx.lineTo(f.X(mid + low), Y(deep));
  cx.lineTo(f.X(mid - low), Y(deep));
  cx.closePath();
};
/* IP молчит там, где заряда нет. Контур показывает: здесь слушали, и ответ «нет» тоже куплен */
export const drawReach = (cx: CanvasRenderingContext2D, o: Reading, f: Frame, tone: string) => {
  if (f.part(o) < 1) return;
  cx.save();
  cx.beginPath();
  funnel(cx, o, f, 1);
  cx.globalAlpha = 0.07 * f.power;
  cx.fillStyle = tone;
  cx.fill();
  cx.globalAlpha = 0.42 * f.power;
  cx.strokeStyle = tone;
  cx.lineWidth = 1;
  cx.stroke();
  cx.restore();
};

/* разрез: штриховка везде, а там, где прибор слышал, чистый фон. Форма у каждого своя:
   ERT и IP слышат воронкой, сейсмика прямоугольником */
export const hatchSection = (
  cx: CanvasRenderingContext2D,
  dpr: number,
  W: number,
  all: Reading[],
  f: Frame,
  ground: string,
) => {
  paint(cx, dpr, 0, f.top, W, f.bottom - f.top);
  const Y = depthOf(f);
  cx.fillStyle = ground;
  for (const o of all) {
    const part = f.part(o);
    if (part <= 0) continue;
    cx.save();
    cx.beginPath();
    if (o.id === 'snd') {
      cx.rect(f.X(o.a), f.top, f.X(o.b) - f.X(o.a), f.bottom - f.top);
      if (part < 1) {
        const r = Math.max(1, part * 1480 - 150);
        cx.clip();
        cx.beginPath();
        cx.ellipse(f.X(o.x), f.top, f.X(o.x + r) - f.X(o.x), Y(r) - f.top, 0, 0, 7);
      }
    } else {
      funnel(cx, o, f, part);
    }
    cx.fill();
    cx.restore();
  }
};
