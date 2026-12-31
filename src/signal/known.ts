/* ═══ ЧТО УЖЕ ВИДНО ПОД ЗЕМЛЁЙ ═══ слово автора: глубокие слои скрыты до сейсмики.
   Одна сетка на всех: по ней и экран снимает дымку, и робот узнаёт глубину слоя.
   Проявляют землю сейсмика (во всю глубину, шириной со съёмку) и бур (вокруг себя) */
import { DEPTHS, units } from '../content/depths';
import { bookMap } from '../core/region';
import type { Reading, Session } from '../core/types';

export interface Known {
  nx: number;
  ny: number;
  /* высота сетки: от поверхности вниз, единицы карты */
  deep: number;
  /* 0 не видно, 1 видно. Строка за строкой сверху вниз */
  cell: Float32Array;
  /* растёт с каждой новой открытой клеткой: по нему видно, что пора перерисовать */
  turn: number;
  at: (x: number, y: number) => number;
}
const NX = 256,
  NY = 96;
/* край съёмки проявляется не сразу: у крайних геофонов эхо слабое, и чем глубже, тем уже слышно */
const FEATHER = 120,
  TAPER = 90,
  LAMP = 130;
const soft = (t: number) => {
  const q = Math.min(1, Math.max(0, t));
  return q * q * (3 - 2 * q);
};
export const EYE = units(DEPTHS.eye);

export const createKnown = (s: Session) => {
  const deep = s.D + 120,
    dx = s.W / (NX - 1),
    dy = deep / (NY - 1);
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
  };
  const put = (n: number, v: number) => {
    if (v <= k.cell[n] + 1e-3) return false;
    k.cell[n] = v;
    return true;
  };
  return {
    known: k,
    /* сейсмика услышала полосу от a до b */
    seismic(o: Reading) {
      let any = false;
      for (let i = 0; i < NX; i++) {
        const x = i * dx,
          side = Math.min(x - o.a + (o.a <= 1 ? 999 : 0), o.b - x + (o.b >= s.W - 1 ? 999 : 0));
        if (side > 0)
          for (let j = 0; j < NY; j++)
            any = put(j * NX + i, soft((side - (TAPER * j) / NY) / FEATHER)) || any;
      }
      if (any) k.turn++;
    },
    /* бур прошёл отрезок: вокруг него порода известна */
    bored(pts: number[][]) {
      let any = false;
      for (const [px, py] of pts) {
        const d = py - s.ground(px),
          i0 = Math.max(0, Math.floor((px - LAMP) / dx)),
          i1 = Math.min(NX - 1, Math.ceil((px + LAMP) / dx)),
          j0 = Math.max(0, Math.floor((d - LAMP) / dy)),
          j1 = Math.min(NY - 1, Math.ceil((d + LAMP) / dy));
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++)
            any =
              put(j * NX + i, soft((1 - Math.hypot(i * dx - px, j * dy - d) / LAMP) * 1.7)) || any;
      }
      if (any) k.turn++;
    },
  };
};

/* сессия, в которой глубина слоя это знание, а не данность. До сейсмики и бура `regional` отвечает по учебнику */
export const hideDepth = (s: Session): Session => {
  const exact = s.regional,
    book = bookMap(s),
    { known, seismic, bored } = createKnown(s),
    measure = s.measure,
    spud = s.spud,
    drill = s.drill;
  s.known = known;
  s.book = book;
  s.regional = (k, x) => {
    const y = exact(k, x);
    if (k < 1 || y - s.ground(x) <= EYE || known.at(x, y) > 0.5) return y;
    /* слой, которого не видно, точно лежит глубже того, что видно */
    return Math.max(book(k, x), s.ground(x) + EYE + 6 * k);
  };
  s.measure = (id, x, y) => {
    const o = measure(id, x, y);
    if (o?.id === 'snd') seismic(o);
    return o;
  };
  s.drill = (p) => {
    const h = drill(p);
    if (h) bored(h.pts.filter((_, i) => !(i % 6)));
    return h;
  };
  s.spud = (p) => {
    const B = spud(p);
    if (!B) return B;
    let last = 0;
    const go = B.go,
      lift = B.lift,
      learn = () => {
        if (B.pts.length < last) last = 0;
        if (B.pts.length - last < 4) return;
        bored(B.pts.slice(last).filter((_, i, l) => !(i % 5) || i === l.length - 1));
        last = B.pts.length;
      };
    B.go = (ds) => {
      const e = go(ds);
      learn();
      return e;
    };
    B.lift = () => {
      const h = lift();
      bored(h.pts.filter((_, i) => !(i % 5)));
      return h;
    };
    return B;
  };
  return s;
};
