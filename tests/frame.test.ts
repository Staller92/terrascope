import { expect, test } from 'vitest';
import { keepInside, viewOf } from '../src/view/frame';

test('окно нулевой высоты не ломает камеру', () => {
  expect(viewOf(4000, 920, 150, 693, 0)).toBeNull();
  expect(viewOf(4000, 920, 0, 0, 0)).toBeNull();
  expect(keepInside(NaN, 4000, 1500)).toBe(2000);
});
test('кнопки выше маленького окна: кадр остаётся настоящим', () => {
  const v = viewOf(4000, 920, 290, 300, 120)!;
  expect(v.tall).toBeGreaterThan(0);
  expect(v.wide).toBeGreaterThan(0);
});
test('камера не выезжает за карту', () => {
  for (const [w, h] of [
    [390, 844],
    [693, 738],
    [1440, 900],
    [3440, 1440],
    [4000, 500],
  ]) {
    const v = viewOf(4000, 920, 100, w, h)!;
    for (const x of [-1e6, 0, 2000, 1e6]) {
      const c = keepInside(x, 4000, v.wide);
      expect(c - v.wide / 2).toBeGreaterThanOrEqual(-0.001);
      expect(c + v.wide / 2).toBeLessThanOrEqual(4000.001);
    }
  }
});
