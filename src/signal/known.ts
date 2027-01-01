/* ═══ ЧТО ИЗВЕСТНО О СЛОЯХ ═══ слово автора: слои земли видны сразу. Но видна карта района, а не точный разрез:
   глубже 250 м линии ровные и приблизительные, куполов и сдвигов на них нет.
   Уточняют их сейсмика (во всю глубину, шириной со съёмку) и бур (вокруг себя). Экран и робот знают одно и то же.
   Слой лежит там, где его услышали: линии на графике и порода на экране говорят об одной глубине */
import { DEPTHS, units } from '../content/depths';
import { bookMap, FOLD } from '../core/region';
import { layerOf } from '../core/tools';
import type { Bore, Hole, Reading, Session } from '../core/types';

export interface Known {
  nx: number;
  ny: number;
  /* высота сетки: от поверхности вниз, единицы карты */
  deep: number;
  /* 0 не видно, 1 видно. Строка за строкой сверху вниз */
  cell: Float32Array;
  /* растёт с каждым новым знанием: по нему видно, что пора перерисовать */
  turn: number;
  at: (x: number, y: number) => number;
  /* верх каждого из шести слоёв под точкой x: где смотрели, там измеренный, где нет, там по учебнику */
  column: (x: number) => number[];
}
const NX = 256,
  NY = 96;
/* край съёмки проявляется не сразу: у крайних геофонов эхо слабое, и чем глубже, тем уже слышно */
const FEATHER = 105,
  TAPER = 30,
  LAMP = 130,
  /* с этой доли клетка уже проглядывает на экране, и слой обязан лежать на месте */
  SEEN = 0.03,
  /* шаг поправок к карте района и как широко действует встреча бура со слоем */
  STEP = 8,
  BUMP = 260,
  /* обрыв линии короче этого сшиваем напрямую. Если слой не слышен дальше, он гнётся вместе с нижним */
  TEAR = 90,
  FAR = 200,
  GAP = 6,
  /* на сколько вокруг измеренного геолог продолжает слой по догадке */
  GUESS = 420;
const soft = (t: number) => {
  const q = Math.min(1, Math.max(0, t));
  return q * q * (3 - 2 * q);
};
export const EYE = units(DEPTHS.eye);

type Layers = (k: number, x: number) => number;
export const createKnown = (s: Session, exact: Layers, book: Layers) => {
  const deep = s.D + 120,
    dx = s.W / (NX - 1),
    dy = deep / (NY - 1),
    n = Math.ceil(s.W / STEP) + 1;
  /* насколько слой на самом деле выше или ниже карты района: купол, разлом, ошибка прибора */
  const bend = Array.from({ length: 6 }, () => new Float32Array(n));
  const shape = (k: number, x: number) => {
    const u = Math.min(n - 1.001, Math.max(0, x / STEP)),
      i = Math.floor(u);
    return exact(k, x) + bend[k][i] * (1 - u + i) + bend[k][i + 1] * (u - i);
  };
  /* слои целиком: где смотрели, там измеренное, дальше догадка. Считаем раз на каждое новое знание */
  const fit = Array.from({ length: 6 }, () => new Float64Array(n));
  let rev = 0,
    fresh = -1;
  const refit = () => {
    fresh = rev;
    const off = new Float64Array(n),
      know = new Uint8Array(n);
    const sure = Array.from({ length: 6 }, () => new Uint8Array(n));
    for (let q = 1; q < 6; q++) {
      for (let i = 0; i < n; i++) {
        const x = Math.min(s.W, i * STEP),
          y = shape(q, x);
        know[i] = +(exact(q, x) - s.ground(x) <= EYE || k.at(x, y) > SEEN);
        off[i] = y - book(q, x);
      }
      sure[q].set(know);
      /* за краем съёмки слой не обрывается ступенькой: геолог продолжает его, и поправка плавно сходит на нет */
      let near = -1;
      const left = Array.from({ length: n }, (_, i) => (know[i] ? (near = i) : near));
      near = -1;
      for (let i = n - 1; i >= 0; i--) {
        if (know[i]) near = i;
        const x = Math.min(s.W, i * STEP);
        /* между двумя проверенными местами сильнее то, что ближе: у самого края поправка ровно та же */
        let sum = 0,
          all = 0,
          fade = 0;
        for (const j of [left[i], near])
          if (j >= 0 && !know[i]) {
            const w = soft(1 - (Math.abs(i - j) * STEP) / GUESS);
            sum += (off[j] * w) / Math.abs(i - j);
            all += w / Math.abs(i - j);
            fade = Math.max(fade, w);
          }
        fit[q][i] = book(q, x) + (know[i] ? off[i] : all ? (sum / all) * fade : 0);
      }
    }
    /* догадка не спорит с тем, что видели: она всегда между проверенными соседями */
    for (let i = 0; i < n; i++) {
      const g = s.ground(Math.min(s.W, i * STEP));
      fit[0][i] = g;
      for (let q = 1; q < 6; q++)
        if (!sure[q][i]) fit[q][i] = Math.max(fit[q][i], g + EYE, fit[q - 1][i] + GAP);
      for (let q = 4; q > 0; q--)
        if (!sure[q][i]) fit[q][i] = Math.min(fit[q][i], fit[q + 1][i] - GAP);
    }
  };
  const k: Known = {
    nx: NX,
    ny: NY,
    deep,
    cell: new Float32Array(NX * NY),
    turn: 0,
    at(x, y) {
      const d = y - s.ground(x),
        u = Math.min(NX - 1.001, Math.max(0, x / dx)),
        v = Math.min(NY - 1.001, Math.max(0, d / dy)),
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j,
        c = (q: number, r: number) => k.cell[(j + r) * NX + i + q];
      return (c(0, 0) * (1 - a) + c(1, 0) * a) * (1 - b) + (c(0, 1) * (1 - a) + c(1, 1) * a) * b;
    },
    column(x) {
      if (fresh !== rev) refit();
      const u = Math.min(n - 1.001, Math.max(0, x / STEP)),
        i = Math.floor(u);
      return fit.map((l, q) => (q ? l[i] + (l[i + 1] - l[i]) * (u - i) : s.ground(x)));
    },
  };
  const put = (n: number, v: number) => {
    if (v <= k.cell[n] + 1e-3) return false;
    k.cell[n] = v;
    return true;
  };
  /* бур прошёл точку в породе c: слои до c выше неё, следующие ниже */
  const met = (x: number, y: number, c: number) => {
    let moved = false;
    for (let q = 1; q < 6; q++) {
      const off = q <= c ? Math.min(0, y - shape(q, x)) : Math.max(0, y - shape(q, x));
      if (Math.abs(off) < 0.05) continue;
      moved = true;
      const from = Math.max(0, Math.ceil((x - BUMP) / STEP)),
        to = Math.min(n - 1, Math.floor((x + BUMP) / STEP));
      for (let i = from; i <= to; i++) bend[q][i] += off * soft(1 - Math.abs(i * STEP - x) / BUMP);
    }
    return moved;
  };
  return {
    known: k,
    /* сейсмика услышала полосу от a до b */
    seismic(o: Reading) {
      for (let q = 5; q > 0; q--) {
        const heard: [number, number][] = [],
          /* что ждать от слоя, если смотреть на соседа снизу */
          rest = q < 5 ? FOLD[q] / FOLD[q + 1] : 0,
          hint = (i: number) => (q < 5 ? bend[q + 1][i] * rest : 0);
        for (const l of o.lines as { s: number; p: number[][] }[])
          if (layerOf(l) === q) for (const [x, y] of l.p) heard.push([x, y - exact(q, x)]);
        heard.sort((a, b) => a[0] - b[0]);
        let j = -1;
        for (let i = Math.ceil(o.a / STEP); i * STEP <= o.b; i++) {
          const x = i * STEP;
          while (j < heard.length - 1 && heard[j + 1][0] <= x) j++;
          const l = heard[j],
            r = heard[j + 1];
          if (l && (l[0] === x || (r && r[0] - l[0] < TEAR))) {
            const t = r && r[0] > l[0] ? (x - l[0]) / (r[0] - l[0]) : 0;
            bend[q][i] = l[1] + ((r ?? l)[1] - l[1]) * t;
          } else {
            const near = [l, r]
                .filter(Boolean)
                .sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))[0],
              extra = near ? near[1] - hint(Math.round(near[0] / STEP)) : 0;
            bend[q][i] = hint(i) + (near ? extra * soft(1 - Math.abs(near[0] - x) / FAR) : 0);
          }
        }
      }
      let any = false;
      for (let i = 0; i < NX; i++) {
        const x = i * dx,
          side = Math.min(x - o.a + (o.a <= 1 ? 999 : 0), o.b - x + (o.b >= s.W - 1 ? 999 : 0));
        if (side > 0)
          for (let j = 0; j < NY; j++)
            any = put(j * NX + i, soft((side - (TAPER * j) / NY) / FEATHER)) || any;
      }
      rev++;
      if (any) k.turn++;
    },
    /* бур прошёл отрезок: вокруг него порода известна, и слои лежат там, где он их встретил */
    bored(pts: number[][], rock: (i: number) => unknown) {
      let any = false;
      pts.forEach(([px, py], n) => {
        const c = rock(n);
        if (typeof c === 'number') any = met(px, py, c) || any;
        const d = py - s.ground(px),
          i0 = Math.max(0, Math.floor((px - LAMP) / dx)),
          i1 = Math.min(NX - 1, Math.ceil((px + LAMP) / dx)),
          j0 = Math.max(0, Math.floor((d - LAMP) / dy)),
          j1 = Math.min(NY - 1, Math.ceil((d + LAMP) / dy));
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++)
            any =
              put(j * NX + i, soft((1 - Math.hypot(i * dx - px, j * dy - d) / LAMP) * 1.7)) || any;
      });
      if (any) {
        rev++;
        k.turn++;
      }
    },
  };
};

/* порода у каждой точки ствола, по керну */
const cored = (pts: number[][], core: Bore['core']) => {
  let s = 0,
    c = 0;
  return pts.map((p, i) => {
    if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    while (c < core.length - 1 && core[c].s1 < s) c++;
    return core[c]?.c;
  });
};

/* сессия, в которой глубина слоя это знание, а не данность. До сейсмики и бура `regional` отвечает по карте района */
export const hideDepth = (s: Session): Session => {
  const exact = s.regional,
    book = bookMap(s),
    { known, seismic, bored } = createKnown(s, exact, book),
    measure = s.measure,
    spud = s.spud,
    drill = s.drill;
  s.known = known;
  s.book = book;
  s.regional = (k, x) => known.column(x)[k];
  s.measure = (id, x, y) => {
    const o = measure(id, x, y);
    if (o?.id === 'snd') seismic(o);
    return o;
  };
  /* берём точки через шаг, а на смене породы все: там и проходит граница */
  const learn = (pts: number[][], core: Bore['core'], from: number, every: number) => {
    const rock = cored(pts, core),
      at = pts
        .map((_, i) => i)
        .filter(
          (i) =>
            i >= from &&
            (!(i % every) ||
              i === pts.length - 1 ||
              rock[i] !== rock[i - 1] ||
              rock[i] !== rock[i + 1]),
        );
    bored(
      at.map((i) => pts[i]),
      (n) => rock[at[n]],
    );
  };
  const whole = (h: Hole) => {
    learn(h.pts, h.core, 0, 6);
    return h;
  };
  s.drill = (p) => {
    const h = drill(p);
    return h && whole(h);
  };
  s.spud = (p) => {
    const B = spud(p);
    if (!B) return B;
    let last = 0;
    const go = B.go,
      lift = B.lift;
    B.go = (ds) => {
      const e = go(ds);
      if (B.pts.length < last) last = 0;
      if (B.pts.length - last > 3 || e) {
        learn(B.pts, B.core, last, 3);
        last = B.pts.length;
      }
      return e;
    };
    B.lift = () => whole(lift());
    return B;
  };
  return s;
};
