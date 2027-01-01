/* слово автора: слои видны сразу, но это карта района. Точное место слоя дают сейсмика и бур, экран и роботы знают одно и то же */
import { expect, test } from 'vitest';
import { layerOf } from '../src/core/tools';
import { createSession } from '../src/core/session';
import { listenTo } from '../src/signal/signal';
import { units } from '../src/content/depths';
import { EYE } from '../src/signal/known';

const pair = (seed: number) => ({
  s: listenTo(createSession({ seed, mineral: 'copper' })),
  raw: createSession({ seed, mineral: 'copper' }),
});
const off = (seed: number, at: number, see: (s: ReturnType<typeof pair>['s']) => void) => {
  const { s, raw } = pair(seed);
  see(s);
  return Math.abs(s.regional(5, at) - raw.regional(5, at));
};
const seeds = Array.from({ length: 20 }, (_, i) => i + 1);

test('до сейсмики глубину гранита знает только учебник', () => {
  const miss = seeds.flatMap((n) => [500, 1200, 1900, 2600].map((x) => off(n, x, () => {}))),
    mean = miss.reduce((a, b) => a + b) / miss.length;
  /* в среднем мимо больше чем на 40 м */
  expect(mean).toBeGreaterThan(units(40));
  /* учебник ошибается, но не врёт: граница где-то рядом */
  expect(Math.max(...miss)).toBeLessThan(260);
});

test('верхние слои видно сразу: по склонам и оврагам', () => {
  for (const n of seeds) {
    const { s, raw } = pair(n);
    for (let x = 0; x <= s.W; x += 100)
      if (raw.regional(1, x) - s.ground(x) <= EYE)
        /* линия хранится через каждые 20 м, между ними прямая */
        expect(Math.abs(s.regional(1, x) - raw.regional(1, x))).toBeLessThan(0.5);
  }
});

test('сейсмика проявляет глубину там, где слушала, и нигде больше', () => {
  let same = 0;
  for (const n of seeds) {
    const { s } = pair(n),
      o = s.measure('snd', 1200, 0)!;
    /* порода лежит ровно на линии графика */
    for (const l of o.lines) {
      const k = layerOf(l);
      if (!k) continue;
      for (const [x, y] of l.p)
        if (Math.abs(x - 1200) < 200) {
          expect(Math.abs(s.regional(k, x) - y)).toBeLessThan(6);
          same++;
        }
    }
    expect(s.known!.at(1200, s.ground(1200) + 700)).toBe(1);
    expect(s.known!.at(2400, s.ground(2400) + 300)).toBe(0);
  }
  expect(same).toBeGreaterThan(2000);
  /* остальные приборы глубину слоёв не открывают */
  for (const id of ['mag', 'grav', 'soil', 'rad', 'cur', 'ip'] as const) {
    const { s } = pair(3);
    s.measure(id, 1200, 0);
    expect(s.known!.turn).toBe(0);
  }
});

test('бур узнаёт породу вокруг себя, но не всю карту', () => {
  let met = 0,
    news = 0;
  for (const n of seeds) {
    const { s } = pair(n),
      g = s.ground(1200);
    /* на чётных картах до бура была сейсмика: клетки уже открыты, но сдвиг слоя экран всё равно замечает */
    if (n % 2 === 0) s.measure('snd', 1200, 0);
    const before = s.known!.turn;
    s.drill({ x0: 1200, end: { x: 1200, y: g + 420 } });
    if (s.known!.turn > before) news++;
    const h = s.holes[0],
      y = h.pts.at(-1)![1];
    expect(s.known!.at(1200, y)).toBeGreaterThan(0.9);
    expect(s.known!.at(1200 + 480, y)).toBe(0);
    /* граница на экране там же, где порода сменилась в керне */
    h.core.forEach((c, i) => {
      const up = h.core[i - 1]?.c;
      if (typeof c.c !== 'number' || c.c !== (up as number) + 1) return;
      expect(Math.abs(s.regional(c.c, 1200) - (g + c.s0))).toBeLessThan(units(20));
      met++;
    });
  }
  expect(met).toBeGreaterThan(30);
  expect(news).toBeGreaterThan(12);
});

test('слои не перепутаны: каждый следующий глубже', () => {
  for (const n of seeds) {
    const { s } = pair(n);
    s.measure('snd', 900, 0);
    for (let x = 0; x <= s.W; x += 60)
      for (let k = 1; k <= 5; k++) expect(s.regional(k, x)).toBeGreaterThan(s.regional(k - 1, x));
  }
});

test('за краем съёмки слой сходит к карте района плавно, без ступеньки', () => {
  for (const n of seeds) {
    const { s } = pair(n);
    const o = s.measure('snd', 1200, 0)!;
    for (let k = 1; k <= 5; k++) {
      let last = s.regional(k, o.b + 10);
      for (let x = o.b + 18; x < s.W; x += 8) {
        const y = s.regional(k, x);
        /* обрыв был бы в 40–60 единиц, сам наклон слоя с поправкой не больше 10 */
        expect(Math.abs(y - last)).toBeLessThan(12);
        last = y;
      }
    }
  }
});
