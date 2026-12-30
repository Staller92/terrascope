/* общий график: разрезы ERT, IP и сейсмики, а поверх них кривые, всё на одной оси с картой. Ноль у всех один, это обычный уровень,
   а размах у каждой кривой свой: важно, где она выше соседей, а не сколько в ней единиц */
import type { Reading, ToolId } from '../core/types';
import { skin } from '../skins/skin';
import { CURVES, pick, profile, topElement } from './profile';
import { drawDepths, drawSection, isSection, SECTIONS } from './section';

/* меньше этого размаха кривая не растягивается: шум не должен выглядеть находкой */
const LEAST: Partial<Record<ToolId, number>> = {
  mag: 90,
  grav: 0.16,
  soil: 2,
  rad: 2,
};
const AXIS = 20,
  FONT = '500 11.5px system-ui, sans-serif';

export interface GraphState {
  readings: Reading[];
  part: (o: Reading) => number;
  hidden: Set<ToolId>;
  active: ToolId | null;
  left: number;
  span: number;
  width: number;
  cursor: number | null;
}

export const createGraph = (canvas: HTMLCanvasElement) => {
  const cx = canvas.getContext('2d')!;
  let zero = 0.85;
  return (g: GraphState) => {
    const box = canvas.getBoundingClientRect(),
      W = box.width,
      H = box.height,
      dpr = Math.min(2, devicePixelRatio);
    if (W < 40 || H < 40) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);
    const X = (x: number) => ((x - g.left) / g.span) * W,
      top = 10,
      bottom = H - AXIS,
      all = g.readings.filter((o) => CURVES.includes(o.id)),
      seen = all.filter((o) => !g.hidden.has(o.id));
    const scale = { ...LEAST } as Record<ToolId, number>;
    for (const o of all)
      for (const p of profile(o))
        scale[o.id] = Math.max(scale[o.id], ...(o.id === 'rad' ? p.slice(1) : [Math.abs(p[1])]));
    const share = (id: ToolId, v: number) =>
      Math.sign(v) * Math.min(1, Math.abs(v) / scale[id]) ** 0.85;
    /* вниз от нуля места ровно столько, сколько нужно кривым */
    let below = 0.1;
    for (const o of seen)
      if (o.id !== 'soil' && o.id !== 'rad')
        for (const p of profile(o)) below = Math.max(below, -share(o.id, p[1]));
    zero += (1 / (1 + below) - zero) * 0.16;
    const y0 = top + (bottom - top) * zero,
      unit = (bottom - top) * zero,
      Y = (id: ToolId, v: number) => Math.min(bottom, y0 - unit * share(id, v));

    const maps = g.readings.filter((o) => isSection(o) && !g.hidden.has(o.id));
    for (const id of SECTIONS)
      for (const o of maps) {
        if (o.id !== id) continue;
        /* выбранный прибор в полную силу, остальные тише */
        const calm = g.active && g.active !== id && maps.length + seen.length > 1;
        cx.save();
        drawSection(cx, o, {
          X,
          top,
          bottom,
          part: g.part,
          tone: skin().tone[o.id],
          power: calm ? 0.5 : 1,
        });
        cx.restore();
      }

    /* сетка метров */
    cx.font = FONT;
    cx.textAlign = 'center';
    const step = [100, 250, 500, 1000].find((q) => (q / g.span) * W > 74) ?? 1000;
    for (let x = 0; x <= g.width; x += step) {
      const q = X(x);
      if (q < -20 || q > W + 20) continue;
      cx.fillStyle = 'rgba(255,236,210,.08)';
      cx.fillRect(q, top, 1, bottom - top);
      cx.fillStyle = 'rgba(255,240,220,.62)';
      if (q > 24 && q < W - 30) cx.fillText(`${x} м`, q, H - 6);
    }
    if (maps.length) drawDepths(cx, W, top, bottom);
    if (seen.length) {
      cx.fillStyle = 'rgba(255,240,220,.42)';
      cx.fillRect(0, y0, W, 1);
    }

    cx.lineJoin = cx.lineCap = 'round';
    for (const id of [...CURVES].sort((a, b) => +(a === g.active) - +(b === g.active)))
      for (const o of seen) {
        if (o.id !== id) continue;
        const pts = profile(o),
          part = g.part(o),
          p = pts.slice(0, Math.max(2, Math.ceil(pts.length * part))),
          bright = !g.active || g.active === id ? 1 : 0.62;
        if (p.length < 2) continue;
        const run = (k: number) => {
          cx.beginPath();
          p.forEach((q, i) =>
            i ? cx.lineTo(X(q[0]), Y(id, q[k])) : cx.moveTo(X(q[0]), Y(id, q[k])),
          );
        };
        run(1);
        cx.lineTo(X(p[p.length - 1][0]), y0);
        cx.lineTo(X(p[0][0]), y0);
        cx.closePath();
        const fill = cx.createLinearGradient(0, top, 0, y0);
        fill.addColorStop(0, skin().tone[id] + '55');
        fill.addColorStop(1, skin().tone[id] + '08');
        cx.globalAlpha = bright;
        cx.fillStyle = fill;
        cx.fill();
        /* у радиометрии три кривые: уран сплошная, торий и калий пунктиром */
        const lines: [number, number[], number][] =
          id === 'rad'
            ? [
                [3, [2, 5], 1.8],
                [2, [7, 5], 1.8],
                [1, [], 2.4],
              ]
            : [[1, [], id === g.active ? 3 : 2.3]];
        for (const [k, dash, w] of lines) {
          if (k > 1 && !pts.some((q) => q[k] > 0.6)) continue;
          run(k);
          cx.setLineDash([]);
          cx.strokeStyle = '#14100d';
          cx.lineWidth = w + 2.4;
          cx.stroke();
          cx.setLineDash(dash);
          cx.strokeStyle = skin().tone[id];
          cx.lineWidth = w;
          cx.stroke();
        }
        cx.setLineDash([]);
        /* перо: где прибор сейчас */
        const tip = p[p.length - 1];
        if (part < 1) {
          cx.fillStyle = skin().tone[id];
          cx.beginPath();
          cx.arc(X(tip[0]), Y(id, tip[1]), 4.5, 0, 7);
          cx.fill();
          cx.globalAlpha = 0.25;
          cx.beginPath();
          cx.arc(X(tip[0]), Y(id, tip[1]), 11, 0, 7);
          cx.fill();
          cx.globalAlpha = bright;
        }
        if (id === 'rad' && part >= 1)
          ['уран', 'торий', 'калий'].forEach((name, i) => {
            const best = pts.reduce((a, b) => (b[i + 1] > a[i + 1] ? b : a));
            if (best[i + 1] < 0.7) return;
            cx.fillStyle = skin().tone.rad;
            cx.textAlign = 'left';
            cx.fillText(name, X(best[0]) + 7, Math.max(top + 9, Y(id, best[i + 1]) + 4));
          });
        cx.globalAlpha = 1;
      }

    if (g.cursor === null) return;
    const done = g.readings.filter((o) => g.part(o) >= 1);
    const c = X(g.cursor);
    cx.fillStyle = 'rgba(255,255,255,.7)';
    cx.fillRect(c - 0.5, 0, 1, bottom);
    for (const id of CURVES) {
      if (g.hidden.has(id)) continue;
      const q = pick(done, id, g.cursor);
      if (!q) continue;
      const y = Y(id, q[id === 'rad' ? topElement(q) + 1 : 1]);
      for (const [r, color] of [
        [6, '#14100d'],
        [4, skin().tone[id]],
      ] as [number, string][]) {
        cx.fillStyle = color;
        cx.beginPath();
        cx.arc(c, y, r, 0, 7);
        cx.fill();
      }
    }
  };
};
