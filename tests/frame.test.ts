import { expect, test } from 'vitest';
import { keepInside, SKY, viewOf, zoomAt } from '../src/view/frame';

const W = 4000,
  D = 920;
test('окно нулевой высоты не ломает камеру', () => {
  expect(viewOf(W, D, 150, 693, 0)).toBeNull();
  expect(viewOf(W, D, 0, 0, 0)).toBeNull();
  const v = viewOf(W, D, 100, 700, 700)!;
  expect(keepInside({ x: NaN, top: NaN, z: NaN }, W, D, v, 0.8)).toEqual({
    x: 2000,
    top: SKY,
    z: 1,
  });
});
test('кнопки выше маленького окна: кадр остаётся настоящим', () => {
  const v = viewOf(W, D, 290, 300, 120)!;
  expect(v.tall).toBeGreaterThan(0);
  expect(v.wide).toBeGreaterThan(0);
});
test('камера не выезжает за карту ни вбок, ни вниз, на любом приближении', () => {
  for (const [w, h] of [
    [390, 844],
    [693, 738],
    [1440, 900],
    [3440, 1440],
    [4000, 500],
  ])
    for (const z of [0.2, 1, 2.5, 9]) {
      const foot = 250,
        v = viewOf(W, D, foot, w, h)!,
        clear = 1 - Math.min(0.6, foot / h);
      for (const x of [-1e6, 0, 2000, 1e6])
        for (const top of [-1e6, 0, 1e6]) {
          const e = keepInside({ x, top, z }, W, D, v, clear);
          expect(e.x - v.wide / e.z / 2).toBeGreaterThanOrEqual(-0.001);
          expect(e.x + v.wide / e.z / 2).toBeLessThanOrEqual(W + 0.001);
          expect(e.top).toBeLessThanOrEqual(SKY);
          if (e.z > 1 && v.wide < W)
            expect(e.top - (v.tall * clear) / e.z).toBeGreaterThanOrEqual(-D - 0.001);
        }
    }
});
test('приближение держит точку под пальцем', () => {
  const v = viewOf(W, D, 200, 1440, 900)!,
    e = { x: 1800, top: 300, z: 1.4 },
    n = zoomAt(e, v, 1.5, 0.3, 0.6);
  const at = (q: typeof e) => [q.x + (0.3 - 0.5) * (v.wide / q.z), q.top - 0.6 * (v.tall / q.z)];
  expect(at(n)[0]).toBeCloseTo(at(e)[0]);
  expect(at(n)[1]).toBeCloseTo(at(e)[1]);
});
