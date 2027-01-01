import { expect, test } from 'vitest';
import type { Reading } from '../src/core/types';
import { say } from '../src/ui/profile';

test('подпись под курсором берёт ту съёмку, что достала глубже', () => {
  const nx = 40,
    ny = 40,
    st = 10;
  const shot = (gx: number, floor: (i: number) => number, hot: number) => {
    const v = new Float32Array(nx * ny).fill(NaN);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < floor(i); j++) v[j * nx + i] = j > 25 ? hot : 0.02;
    return { id: 'ip', gx, nx, ny, st, v } as unknown as Reading;
  };
  const deep = shot(0, () => 38, 1),
    shallow = shot(0, () => 15, 0);
  expect(say([deep, shallow], 'ip', 200)).toMatch(/^заряд/);
  expect(say([shallow], 'ip', 200)).toBe('до 300 м нет заряда');
});
