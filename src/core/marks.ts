/* ═══ ПРИМЕТЫ НЕДР ═══ что на земле выдаёт воду, пустоту и базальт под ней: родник, просадка, чёрные валуны.
   Как и следы руды, примета честная, но не ответ. Над телом она бывает не всегда и сдвинута вбок, глубины не говорит,
   а такая же встречается и на пустом месте. О руде она молчит: это про помехи буру и про двойников.
   У примет свой поток случайных чисел: прежние карты от них не меняются */
import { bodyTop } from './geometry';
import { hash01, lerp } from './math';
import type { HazardId, World } from './types';

export const MARKS: Partial<Record<HazardId, string>> = {
  water: 'spring',
  void: 'sink',
  hard: 'boulder',
};
/* шанс приметы над мелким телом и над глубоким, глубина «глубокого», сдвиг вбок */
const NEAR = 0.7,
  FAR = 0.35,
  DEEP = 800,
  SHIFT = 110,
  /* сколько раз пробуем поставить пустую примету, с каким шансом самое большее и на каждое настоящее тело,
     и как далеко она от настоящего тела такого рода */
  TRIES = 2,
  EMPTY = 0.6,
  RARE = 0.1,
  CLEAR = 330,
  /* ближе этого две приметы не ставим: сольются в кучу */
  APART = 170;
export interface Mark {
  x: number;
  k: string;
}
export const marksOf = (w: World): Mark[] => {
  let n = 0;
  const seed = (w.seed ?? 1) * 6151 + 29,
    r = () => hash01(seed, n++),
    out: Mark[] = [],
    free = (x: number) =>
      x > 60 &&
      x < w.W - 60 &&
      [...(w.signs as Mark[]), ...out].every((q) => Math.abs(q.x - x) > APART);
  for (const b of w.bodies) {
    const k = MARKS[b.type as HazardId],
      x = b.x + (r() * 2 - 1) * SHIFT,
      luck = r();
    if (!k) continue;
    const deep = Math.min(1, (bodyTop(b) - w.ground(b.x)) / DEEP);
    if (luck < lerp(NEAR, FAR, deep) && free(x)) out.push({ x, k });
  }
  /* пустые приметы: родник бывает и без воды под ногами, валуны мог принести ледник */
  /* чем меньше на участке воды, пустот и базальта, тем реже пустые: совсем без них путать не с чем */
  const real = w.bodies.filter((b) => MARKS[b.type as HazardId]).length;
  for (let i = 0; i < TRIES; i++) {
    const x = 80 + r() * (w.W - 160),
      pick = r(),
      luck = r(),
      kinds = Object.entries(MARKS).filter(([type]) =>
        w.bodies.every((b) => b.type !== type || Math.abs(b.x - x) > CLEAR),
      );
    if (luck < Math.min(EMPTY, real * RARE) && kinds.length && free(x))
      out.push({ x, k: kinds[Math.floor(pick * kinds.length) % kinds.length][1] });
  }
  return out.sort((a, b) => a.x - b.x);
};
