/* ═══ СЛЕДЫ В ПОРОДЕ ═══ слово автора: слои видны сразу, а в них признаки, где могут быть минералы, и окаменелости.
   След честный, но не ответ: над рудой он бывает не всегда и сдвинут вбок, а такие же пустые следы лежат там,
   где руды нет. Какой из них настоящий, не знает ни экран, ни робот */
import { CELL, CHANCE, RELICS } from '../content/relics';
import { ORES } from '../content/ores';
import { BASE } from '../content/rocks';
import { hash01, lerp } from './math';
import type { OreId, RelicId, World } from './types';

/* место привязано к слою, а не к метрам: уточнила сейсмика слой, и всё, что в нём лежит, переехало вместе с ним.
   k слой, f доля его толщины сверху вниз */
export interface InLayer {
  x: number;
  k: number;
  f: number;
}
export interface Trace extends InLayer {
  /* чем окрашена порода: те же слова, что у примет на земле */
  sign: string;
  /* полуширина пятна */
  r: number;
}
export interface Fossil extends InLayer {
  id: RelicId;
}

/* находка в клетке, если есть: где лежит и что это */
export const relicIn = (seed: number, x: number) => {
  const c = Math.floor(x / CELL),
    h = (k: number) => hash01(seed * 131 + 77, c * 8 + k);
  if (h(0) > CHANCE) return null;
  const k = Math.min(5, Math.floor(h(1) * 6)),
    f = 0.2 + 0.6 * h(2),
    all = (Object.keys(RELICS) as RelicId[]).filter((id) => RELICS[id].k.includes(k)),
    sum = all.reduce((a, id) => a + RELICS[id].rare, 0);
  let r = h(3) * sum;
  for (const id of all) if ((r -= RELICS[id].rare) <= 0) return { id, k, f, c };
  return null;
};
export const depthIn = (w: Pick<World, 'layer'>, q: InLayer) => {
  const top = w.layer(q.k, q.x);
  return lerp(top, q.k === 5 ? top + BASE : w.layer(q.k + 1, q.x), q.f);
};
/* все окаменелости участка: их видно в разрезе, и бур может пройти через них нарочно */
export const fossilsOf = (seed: number, W: number): Fossil[] => {
  const o: Fossil[] = [];
  for (let c = 0; c * CELL < W; c++) {
    const x = Math.min(W - 20, (c + 0.5) * CELL),
      r = relicIn(seed, x);
    if (r) o.push({ id: r.id, x, k: r.k, f: r.f });
  }
  return o;
};

/* растворы поднимаются от руды вверх: пятно ищем слоем или двумя выше */
const SHIFT = 210,
  TRUE = 0.72;
export const tracesOf = (w: World): Trace[] => {
  let n = 0;
  const seed = (w.seed ?? 1) * 7919 + 13,
    r = () => hash01(seed, n++),
    R = (a: number, b: number) => a + (b - a) * r(),
    t = w.target,
    own = ORES[w.mineral],
    /* у всех следов этой руды слой выбирается одинаково: по глубине настоящий от пустого не отличить */
    home = w.rock(t.x, t.y - Math.hypot(t.a * t.sn, t.b * t.cs) + 4) as number,
    layer = () => Math.min(4, Math.max(1, home - (r() < 0.6 ? 1 : 2))),
    out: Trace[] = [],
    put = (x: number, k: number, sign: string) => {
      if (x < 70 || x > w.W - 70 || out.some((q) => Math.abs(q.x - x) < 130 && q.k === k))
        return false;
      out.push({ x, k, f: R(0.28, 0.72), sign, r: R(46, 78) });
      return true;
    };
  if (r() < TRUE) put(t.x + R(-SHIFT, SHIFT), layer(), own.sign);
  const spot = (zone: readonly number[]) => w.X(R(zone[0] - 0.08, zone[1] + 0.08)) as number;
  for (let i = 0; i < w.cfg.map.traces; i++)
    for (let q = 0; q < 12; q++) {
      const x = spot(own.zone);
      if (Math.abs(x - t.x) > 340 && put(x, layer(), own.sign)) break;
    }
  /* чужие минералы: красиво и учит отличать своё от чужого */
  const others = (Object.keys(ORES) as OreId[]).filter((id) => id !== w.mineral);
  for (let i = 0; i < 2; i++) {
    const o = ORES[others.splice(Math.floor(r() * others.length), 1)[0]];
    for (let q = 0; q < 8; q++) if (put(spot(o.zone), 1 + Math.floor(r() * 4), o.sign)) break;
  }
  return out.sort((a, b) => a.x - b.x);
};
