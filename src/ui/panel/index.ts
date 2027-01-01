/* панель показаний: дорожки одна под другой, у всех одна ось с землёй и одна вертикаль */
import type { Reading, ToolId } from '../../core/types';
import { METRE } from '../../content/scale';
import { skin } from '../../skins/skin';
import { pick } from '../profile';
import { drawCurve, drawGamma, drawSamples, scaleOf, topOf, zeroOf, type Strip } from './lanes';
import { drawContours } from './contour';
import type { Lane } from './layout';
import { DEPTH, drawDepths, drawEchoes, drawHeat } from './section';
import { drawReach, hatchLane, hatchSection } from './unseen';
import { drawWells } from './wells';

const FONT = '500 11.5px system-ui, sans-serif',
  DARK = '#0b0d14';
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
  /* идёт бурение: вертикаль стоит под долотом, видно, как оно подходит к замеченному месту */
  live: boolean;
  /* скважины: керн по стволу говорит правду. plan: куда собираемся */
  wells: { pts: number[][]; core: { c: number | string; s0: number; s1: number }[] }[];
  plan: number[][] | null;
  ground: (x: number) => number;
}

export const createPanel = (canvas: HTMLCanvasElement) => {
  const cx = canvas.getContext('2d')!,
    frame = canvas.parentElement!;
  let last = '';
  /* число у края: с тёмной обводкой, чтобы читалось и поверх кривой */
  const mark = (t: string, x: number, y: number) => {
    cx.textAlign = 'right';
    cx.strokeStyle = 'rgba(13,12,16,.85)';
    cx.lineWidth = 3;
    cx.lineJoin = 'round';
    cx.strokeText(t, x, y);
    cx.fillStyle = 'rgba(255,240,220,.85)';
    cx.fillText(t, x, y);
  };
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
      g.live,
      g.cursor?.x,
      g.cursor?.depth,
      [...g.hidden],
      g.readings.map(g.part),
      g.lanes.map((l) => [l.top, l.height]),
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
      /* в свёрнутой панели кривые лежат в одной полосе: фон у неё один */
      const under = g.lanes.some(
          (q) => q !== l && q.top === l.top && g.lanes.indexOf(q) < g.lanes.indexOf(l),
        ),
        mates = g.lanes.filter((q) => q.top === l.top).map((q) => q.id as string);
      if (!under) {
        cx.fillStyle = l.id === 'section' ? DARK : '#ffffff08';
        cx.fillRect(0, l.top, W, l.height);
        const here = g.readings.filter((o) => mates.includes(o.id));
        if (l.id !== 'section') hatchLane(cx, dpr, here, { X, part: g.part, W, ...l });
      }
      cx.fillStyle = 'rgba(255,236,210,.07)';
      for (const x of marks) cx.fillRect(X(x), l.top, 1, l.height);
      if (l.id === 'soil') {
        const all = of('soil'),
          done = all.filter((o) => g.part(o) >= 1);
        for (const o of all) drawSamples(cx, o, strip('soil'));
        /* число не ложится на пробы: там, где они подходят к краю, его нет */
        const busy = done.some((o) => o.pts.some((p: number[]) => X(p[0]) > W - 70 && X(p[0]) < W));
        if (done.length && l.height >= 14 && !busy)
          mark(`до ×${topOf(done).toFixed(1).replace('.', ',')}`, W - 8, l.top + l.height / 2 + 4);
      }
      if (l.id === 'rad') {
        const all = of('rad'),
          from = Math.min(...all.map((o) => o.pts[0][0]));
        for (const o of all) drawGamma(cx, o, strip('rad'), o.pts[0][0] === from);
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
        if (mates.length > 1) continue;
        /* единицы у шкалы. На узком экране они и так стоят в подписи */
        const unit = W < 700 ? '' : l.id === 'mag' ? ' нТл' : ' мГал';
        mark(
          (l.id === 'mag' ? `+${Math.round(scale)}` : `+${scale.toFixed(2).replace('.', ',')}`) +
            unit,
          W - 8,
          l.top + 12,
        );
        if (zero.y - l.top > 27)
          mark(l.height > 54 ? '0, фон' : '0', W - 8, Math.min(zero.y - 3, l.top + l.height - 3));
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
        const deep = g.readings.filter((o) => ['cur', 'ip', 'snd'].includes(o.id));
        hatchSection(cx, dpr, W, deep, f('cur'), DARK);
        for (const o of of('cur')) drawHeat(cx, o, f('cur'));
        for (const o of of('ip')) drawReach(cx, o, f('ip'), skin().tone.ip);
        for (const o of of('ip')) drawHeat(cx, o, f('ip'));
        for (const o of of('ip')) drawContours(cx, o, f('ip'));
        for (const o of of('snd')) drawEchoes(cx, o, f('snd'), g.faults);
        drawWells(cx, g.wells, g.plan, g.ground, f('cur'));
        cx.restore();
        cx.font = FONT;
        drawDepths(cx, W, f('cur'));
      }
    }
    if (g.cursor) cross(g, X);
  };

  /* вертикаль пересекла разлом, который уже увидела сейсмика: на какой он здесь глубине. Руда это или вода, разлом не знает */
  function fault(g: PanelState, s: Lane, X: (x: number) => number) {
    const c = g.cursor!,
      seen = g.readings.some(
        (o) => o.id === 'snd' && g.part(o) >= 1 && c.x >= o.a && c.x <= o.b && !g.hidden.has('snd'),
      );
    if (!seen) return;
    let last = -99;
    for (const q of g.faults) {
      const d = (c.x - q.x) / q.k;
      if (!(d > 20 && d < DEPTH - 20)) continue;
      const x = X(c.x),
        y = s.top + (d / DEPTH) * s.height;
      cx.save();
      cx.translate(x, y);
      cx.rotate(Math.PI / 4);
      cx.fillStyle = '#0b0d14';
      cx.fillRect(-5, -5, 10, 10);
      cx.fillStyle = '#fff';
      cx.fillRect(-3, -3, 6, 6);
      cx.restore();
      if (Math.abs(y - last) < 15) continue;
      last = y;
      const t = `разлом ${Math.round((d * METRE) / 50) * 50} м`;
      cx.font = FONT;
      const w = cx.measureText(t).width;
      const right = x + 11 + w > canvas.clientWidth - 66 ? x - 11 : x + 11 + w;
      cx.fillStyle = 'rgba(8,10,14,.78)';
      cx.fillRect(right - w - 4, y - 8, w + 8, 16);
      mark(t, right, y + 4);
    }
  }

  function cross(g: PanelState, X: (x: number) => number) {
    const c = g.cursor!,
      x = X(c.x),
      done = g.readings.filter((o) => g.part(o) >= 1);
    cx.fillStyle = g.live ? '#ffc04ad0' : 'rgba(255,255,255,.75)';
    /* строки подписей вертикаль не перечёркивает */
    for (const l of g.lanes)
      if (l.id !== 'axis') cx.fillRect(x - (g.live ? 1 : 0.5), l.top, g.live ? 2 : 1, l.height);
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
    if (s) fault(g, s, X);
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
