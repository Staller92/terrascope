/* ═══ СИГНАЛ ═══ правило автора: съёмка показывает измеренный сигнал, а не место руды.
   Стоит между правилами и всеми, кто смотрит: и экран, и робот получают одно и то же.
   ERT и IP расплываются тем сильнее, чем глубже, и до дна не достают. Сейсмика не обводит тело, а даёт одно эхо с хвостами */
import { DEPTHS, units } from '../content/depths';
import { noise2d } from '../core/math';
import type { Reading, Session, ToolId } from '../core/types';
import { hideDepth } from './known';

/* на какой глубине прибор вообще слышит, в единицах карты. Метры лежат в src/content/depths.ts.
   Порядок автора: ERT мельче всех, IP чуть глубже, сейсмика до дна.
   Его 500 и 600 м роботы проверили: медь на такой карте приборами не находится вовсе */
const span = ([a, b]: readonly [number, number]): [number, number] => [units(a), units(b)];
export const REACH: Partial<Record<ToolId, [number, number]>> = {
  cur: span(DEPTHS.cur),
  ip: span(DEPTHS.ip),
  snd: span(DEPTHS.snd),
};

/* насколько расплывается точка на глубине d, единицы карты */
export const BLUR = {
  cur: (d: number) => ({ x: 28 + 0.14 * d, y: 14 + 0.085 * d }),
  ip: (d: number) => ({ x: 36 + 0.175 * d, y: 18 + 0.1 * d }),
};

const smear = (o: Reading, id: 'cur' | 'ip', seed: number): Reading => {
  const { nx, ny, st } = o,
    v = o.v as Float32Array,
    side = new Float32Array(v.length).fill(NaN),
    out = new Float32Array(v.length).fill(NaN);
  /* сперва вдоль, потом вглубь. Пустые клетки за краем съёмки в счёт не идут */
  for (let j = 0; j < ny; j++) {
    const s = BLUR[id](j * st).x / st,
      r = Math.ceil(s * 2.6);
    for (let i = 0; i < nx; i++) {
      if (v[j * nx + i] !== v[j * nx + i]) continue;
      let sum = 0,
        w = 0;
      for (let k = Math.max(0, i - r); k <= Math.min(nx - 1, i + r); k++) {
        const q = v[j * nx + k];
        if (q !== q) continue;
        const g = Math.exp(-((k - i) ** 2) / (2 * s * s));
        sum += q * g;
        w += g;
      }
      side[j * nx + i] = sum / w;
    }
  }
  let before = 0,
    after = 0;
  for (let j = 0; j < ny; j++) {
    const s = BLUR[id](j * st).y / st,
      r = Math.ceil(s * 2.6);
    for (let i = 0; i < nx; i++) {
      if (v[j * nx + i] !== v[j * nx + i]) continue;
      let sum = 0,
        w = 0;
      for (let k = Math.max(0, j - r); k <= Math.min(ny - 1, j + r); k++) {
        const q = side[k * nx + i];
        if (q !== q) continue;
        const g = Math.exp(-((k - j) ** 2) / (2 * s * s));
        sum += q * g;
        w += g;
      }
      const q = sum / w;
      out[j * nx + i] = q;
      before = Math.max(before, Math.abs(v[j * nx + i]));
      after = Math.max(after, Math.abs(q));
    }
  }
  /* прибор усиливает слабый ответ, но не до прежней силы: тонкое тело остаётся бледным */
  const gain = after ? Math.min(2.2, (before / after) ** 0.72) : 1;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const n = j * nx + i;
      if (out[n] !== out[n]) continue;
      /* широкая рябь, чтобы у пятна не было чистого края */
      const wave =
        0.05 * noise2d(seed + (id === 'ip' ? 71 : 37), (o.gx + i * st) / 120, (j * st) / 90);
      out[n] = Math.min(1, Math.max(id === 'ip' ? 0 : -1, out[n] * gain + wave));
    }
  return { ...o, v: out };
};

type Line = { s: number; p: number[][]; tail?: boolean };
/* линии границ остаются. У короткой дуги от тела остаётся одна, самая яркая сторона,
   а от её концов вниз уходят слабые хвосты: так отвечает любой край под землёй */
const echo = (o: Reading, ground: (x: number) => number): Reading => {
  const lines: Line[] = o.lines,
    span = (l: Line) => [l.p[0][0], l.p[l.p.length - 1][0]],
    wide = (l: Line) => span(l)[1] - span(l)[0];
  const arcs = lines.filter(
      (l) => l.s >= 0.2 && wide(l) <= 620 && !l.p.some((p, i) => i && p[0] - l.p[i - 1][0] > 60),
    ),
    drop = new Set<Line>(),
    tails: Line[] = [];
  /* две стороны одного тела сходятся концами и вбок, и по глубине. У соседних пластов глубина разная */
  const joined = (a: Line, b: Line) =>
    [0, -1].every((k) => {
      const [x, y] = a.p.at(k)!,
        [u, v] = b.p.at(k)!;
      return Math.abs(x - u) < 34 && Math.abs(y - v) < 60;
    });
  for (const a of arcs)
    for (const b of arcs)
      if (a !== b && !drop.has(a) && !drop.has(b) && joined(a, b)) drop.add(a.s >= b.s ? b : a);
  for (const l of arcs) {
    const twin = arcs.some((q) => q !== l && drop.has(q) && joined(q, l));
    if (drop.has(l) || !twin) continue;
    for (const end of [0, l.p.length - 1]) {
      const [x0, y0] = l.p[end],
        way = end ? 1 : -1,
        d = Math.max(60, y0 - ground(x0)),
        p: number[][] = [];
      for (let q = 0; q <= Math.min(210, d * 0.55); q += 10) {
        const x = x0 + way * q;
        if (x <= o.a || x >= o.b) break;
        p.push([x, y0 + Math.hypot(d, q) - d]);
      }
      if (p.length > 3) tails.push({ s: l.s * 0.34, p: end ? p : p.reverse(), tail: true });
    }
  }
  return { ...o, lines: [...lines.filter((l) => !drop.has(l)), ...tails] };
};

/* глубже и мельче своего предела прибор молчит, у самого предела ответ слабеет */
const within = (o: Reading): Reading => {
  const [from, to] = REACH[o.id]!,
    v = (o.v as Float32Array).map((q, i) => {
      const d = Math.floor(i / o.nx) * o.st;
      if (d < from || d > to) return NaN;
      return q * Math.min(1, (d - from) / 40 + 0.3, (to - d) / 90 + 0.25);
    });
  return { ...o, v };
};
/* третьим числом у точки идёт глубина от поверхности: графику рельеф знать не нужно */
const deeper = (o: Reading, ground: (x: number) => number): Reading => {
  const from = REACH.snd![0],
    lines: Line[] = [];
  for (const l of o.lines as Line[]) {
    let p: number[][] = [];
    const flush = () => {
      if (p.length > 3) lines.push({ ...l, p });
      p = [];
    };
    for (const [x, y] of l.p) {
      const d = y - ground(x);
      if (d >= from) p.push([x, y, d]);
      else flush();
    }
    flush();
  }
  return { ...o, lines };
};

export const toSignal = (o: Reading, s: Pick<Session, 'seed' | 'ground'>): Reading => {
  if (o.id === 'cur' || o.id === 'ip') return within(smear(o, o.id, s.seed));
  if (o.id === 'snd') return deeper(echo(o, s.ground), s.ground);
  return o;
};

/* сессия, которая отдаёт только сигнал. Подменяем и список снимков: другого пути к точным числам нет */
export const listenTo = (s: Session): Session => {
  const measure = s.measure;
  s.measure = (id: ToolId, x: number, y?: number) => {
    const o = measure(id, x, y);
    if (!o) return null;
    const q = toSignal(o, s);
    s.readings[s.readings.length - 1] = q;
    return q;
  };
  return hideDepth(s);
};
