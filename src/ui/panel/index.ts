/* панель показаний: дорожки одна под другой, у всех одна ось с землёй и одна вертикаль */
import type { Reading, ToolId } from '../../core/types';
import { METRE } from '../../content/scale';
import { skin } from '../../skins/skin';
import { pick } from '../profile';
import { drawCurve, drawGamma, drawSamples, scaleOf, zeroOf, type Strip } from './lanes';
import type { Lane } from './layout';
import { DEPTH, drawDepths, drawEchoes, drawHeat } from './section';
import { drawWells } from './wells';

const FONT = '500 11.5px system-ui, sans-serif';
export interface PanelState {
  readings: Reading[];
  lanes: Lane[];
  part: (o: Reading) => number;
  hidden: Set<ToolId>;
  active: ToolId | null;
  faults: { x: number; k: number }[];
  left: number;
  span: number;
  width: number;
  /* место под курсором и глубина, если курсор под землёй. aim: игрок целится буром */
  cursor: { x: number; depth: number | null } | null;
  aim: boolean;
  /* скважины: керн по стволу говорит правду. plan: куда собираемся */
  wells: { pts: number[][]; core: { c: number | string; s0: number; s1: number }[] }[];
  plan: number[][] | null;
  ground: (x: number) => number;
}

export const createPanel = (canvas: HTMLCanvasElement) => {
  const cx = canvas.getContext('2d')!,
    frame = canvas.parentElement!;
  let last = '';
  return (g: PanelState) => {
    const box = canvas.getBoundingClientRect(),
      W = box.width,
      H = box.height,
      dpr = Math.min(2, devicePixelRatio);
    if (W < 40 || H < 20) return;
    /* ничего не изменилось: не перерисовываем */
    const key = [
      W,
      H,
      dpr,
      g.left.toFixed(1),
      g.span.toFixed(1),
      g.active,
      g.aim,
      g.cursor?.x,
      g.cursor?.depth,
      [...g.hidden],
      g.readings.map(g.part),
      g.lanes.map((l) => l.top),
      g.wells.map((w) => w.pts.length),
      g.plan?.length,
      g.plan?.at(-1),
      g.plan?.[g.plan.length >> 1],
    ].join();
    if (key === last) return;
    last = key;
    /* легенда строками или в ряд: числа из layout, вид в hud.css */
    const rows = g.lanes.find((l) => l.id === 'section')?.legend;
    frame.classList.toggle('stack', !!rows?.stack);
    if (rows) {
      frame.style.setProperty('--row', `${rows.row}px`);
      frame.style.setProperty('--up', `${rows.up}px`);
    }
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);
    cx.font = FONT;
    const X = (x: number) => ((x - g.left) / g.span) * W,
      of = (id: ToolId) => (g.hidden.has(id) ? [] : g.readings.filter((o) => o.id === id)),
      step = [100, 200, 400, 800].find((q) => (q / g.span) * W > 78) ?? 800,
      marks: number[] = [];
    for (let x = 0; x <= g.width; x += step) if (X(x) > -20 && X(x) < W + 20) marks.push(x);

    for (const l of g.lanes) {
      const strip = (id: ToolId): Strip => ({
        X,
        W,
        top: l.top,
        height: l.height,
        part: g.part,
        tone: skin().tone[id],
      });
      if (l.id === 'axis') {
        cx.textAlign = 'center';
        cx.fillStyle = 'rgba(255,240,220,.7)';
        for (const x of marks)
          if (X(x) > 24 && X(x) < W - 34)
            cx.fillText(`${String((x * METRE) / 1000).replace('.', ',')} км`, X(x), l.top + 13);
        continue;
      }
      cx.fillStyle = l.id === 'section' ? '#0b0d14' : '#ffffff08';
      cx.fillRect(0, l.top, W, l.height);
      cx.fillStyle = 'rgba(255,236,210,.07)';
      for (const x of marks) cx.fillRect(X(x), l.top, 1, l.height);
      if (l.id === 'soil') for (const o of of('soil')) drawSamples(cx, o, strip('soil'));
      if (l.id === 'rad') {
        const all = of('rad'),
          end = Math.max(...all.map((o) => o.pts[o.pts.length - 1][0]));
        for (const o of all) drawGamma(cx, o, strip('rad'), o.pts[o.pts.length - 1][0] === end);
      }
      if (l.id === 'mag' || l.id === 'grav') {
        const all = g.readings.filter((o) => o.id === l.id),
          f = strip(l.id),
          scale = scaleOf(all),
          zero = zeroOf(all, scale, f);
        cx.fillStyle = 'rgba(255,240,220,.35)';
        cx.fillRect(0, zero.y, W, 1);
        const full: [number, number][] = [];
        for (const o of of(l.id)) drawCurve(cx, o, f, scale, zero, full);
        cx.font = FONT;
        cx.textAlign = 'right';
        cx.fillStyle = 'rgba(255,240,220,.7)';
        cx.fillText(
          l.id === 'mag' ? `+${Math.round(scale)}` : `+${scale.toFixed(2).replace('.', ',')}`,
          W - 8,
          l.top + 12,
        );
        if (zero.y - l.top > 27)
          cx.fillText('0', W - 8, Math.min(zero.y - 3, l.top + l.height - 3));
      }
      if (l.id === 'section') {
        const f = (id: ToolId) => ({
          X,
          top: l.top,
          bottom: l.top + l.height,
          part: g.part,
          /* выбранный прибор в полную силу, остальные чуть тише */
          power: g.active && ['cur', 'ip', 'snd'].includes(g.active) && g.active !== id ? 0.72 : 1,
        });
        cx.save();
        cx.beginPath();
        cx.rect(0, l.top, W, l.height);
        cx.clip();
        for (const o of of('cur')) drawHeat(cx, o, f('cur'));
        for (const o of of('ip')) drawHeat(cx, o, f('ip'));
        for (const o of of('snd')) drawEchoes(cx, o, f('snd'), g.faults);
        drawWells(cx, g.wells, g.plan, g.ground, f('cur'));
        cx.restore();
        cx.font = FONT;
        drawDepths(cx, W, f('cur'));
      }
    }
    if (g.cursor) cross(g, X, H);
  };

  function cross(g: PanelState, X: (x: number) => number, H: number) {
    const c = g.cursor!,
      x = X(c.x),
      done = g.readings.filter((o) => g.part(o) >= 1);
    cx.fillStyle = 'rgba(255,255,255,.75)';
    cx.fillRect(x - 0.5, 0, 1, H);
    for (const l of g.lanes) {
      if ((l.id !== 'mag' && l.id !== 'grav') || g.hidden.has(l.id)) continue;
      const q = pick(done, l.id, c.x);
      if (!q) continue;
      const all = g.readings.filter((o) => o.id === l.id),
        scale = scaleOf(all),
        z = zeroOf(all, scale, { top: l.top, height: l.height } as Strip);
      cx.fillStyle = '#fff';
      cx.beginPath();
      cx.arc(x, z.y - (q[1] / scale) * z.unit, 3.5, 0, 7);
      cx.fill();
    }
    /* прицел: та же точка, что под курсором в земле */
    const s = g.lanes.find((l) => l.id === 'section');
    if (!s || c.depth === null || c.depth > DEPTH) return;
    const y = s.top + (c.depth / DEPTH) * s.height,
      r = g.aim ? 9 : 5;
    for (const [w, color] of [
      [4.5, 'rgba(5,8,12,.75)'],
      [1.8, '#fff'],
    ] as [number, string][]) {
      cx.strokeStyle = color;
      cx.lineWidth = w;
      cx.beginPath();
      cx.arc(x, y, r, 0, 7);
      if (g.aim)
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          cx.moveTo(x + a * (r - 4), y + b * (r - 4));
          cx.lineTo(x + a * (r + 5), y + b * (r + 5));
        }
      cx.stroke();
    }
  }
};
/* глубина по месту нажатия в разрезе */
export const depthAt = (lanes: Lane[], y: number) => {
  const s = lanes.find((l) => l.id === 'section');
  return s && y >= s.top && y <= s.top + s.height ? ((y - s.top) / s.height) * DEPTH : null;
};
