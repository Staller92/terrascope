/* слово автора: глубокие слои скрыты до сейсмики. Экран и роботы узнают их из одной сетки */
import { expect, test } from 'vitest';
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
        expect(s.regional(1, x)).toBe(raw.regional(1, x));
  }
});

test('сейсмика проявляет глубину там, где слушала, и нигде больше', () => {
  for (const n of seeds) {
    const { s, raw } = pair(n);
    s.measure('snd', 1200, 0);
    for (const k of [3, 4, 5]) expect(s.regional(k, 1200)).toBe(raw.regional(k, 1200));
    expect(s.known!.at(1200, s.ground(1200) + 700)).toBe(1);
    expect(s.known!.at(2400, s.ground(2400) + 300)).toBe(0);
  }
  /* остальные приборы глубину слоёв не открывают */
  for (const id of ['mag', 'grav', 'soil', 'rad', 'cur', 'ip'] as const) {
    const { s } = pair(3);
    s.measure(id, 1200, 0);
    expect(s.known!.turn).toBe(0);
  }
});

test('бур узнаёт породу вокруг себя, но не всю карту', () => {
  const { s, raw } = pair(5),
    g = s.ground(1200);
  s.drill({ x0: 1200, end: { x: 1200, y: g + 420 } });
  const y = s.holes[0].pts.at(-1)![1];
  expect(s.known!.at(1200, y)).toBeGreaterThan(0.9);
  expect(s.known!.at(1200 + 400, y)).toBe(0);
  for (const k of [2, 3])
    if (raw.regional(k, 1200) < y) expect(s.regional(k, 1200)).toBe(raw.regional(k, 1200));
});

test('слои не перепутаны: каждый следующий глубже', () => {
  for (const n of seeds) {
    const { s } = pair(n);
    s.measure('snd', 900, 0);
    for (let x = 0; x <= s.W; x += 60)
      for (let k = 1; k <= 5; k++) expect(s.regional(k, x)).toBeGreaterThan(s.regional(k - 1, x));
  }
});
