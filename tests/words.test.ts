/* кривая отвечает словами: много это или ничего. Место и имя руды не называет */
import { expect, test } from 'vitest';
import { ORES } from '../src/content/ores';
import { METRE } from '../src/content/scale';
import { createSession } from '../src/core/session';
import type { OreId } from '../src/core/types';
import { listenTo } from '../src/signal/signal';
import { say } from '../src/ui/profile';

const over = (mineral: OreId, seed: number, id: 'mag' | 'grav' | 'snd', far = false) => {
  const s = listenTo(createSession({ seed, mineral })),
    t = s._cheat().target,
    x = far ? (t.x + s.W / 2) % s.W : t.x;
  return { o: s.measure(id, x, 0)!, x, s };
};
test('над железом магнитка говорит «выше фона», вдали обычно «фон»', () => {
  let near = 0,
    calm = 0;
  for (let n = 1; n <= 30; n++) {
    const a = over('iron', n, 'mag'),
      b = over('iron', n, 'mag', true);
    near += +/выше фона/.test(say([a.o], 'mag', a.x));
    calm += +/обычный фон|чуть/.test(say([b.o], 'mag', b.x));
  }
  expect(near).toBeGreaterThan(26);
  expect(calm).toBeGreaterThan(24);
});
test('слова короткие и руду не называют', () => {
  for (const m of Object.keys(ORES) as OreId[])
    for (let n = 1; n <= 10; n++)
      for (const id of ['mag', 'grav'] as const) {
        const a = over(m, n, id),
          t = say([a.o], id, a.x);
        expect(t.length).toBeLessThan(38);
        expect(t.toLowerCase()).not.toMatch(/желез|мед|нефт|алмаз|золот|уран|руд/);
      }
});
test('самое громкое эхо сейсмики всегда названо', () => {
  for (let n = 1; n <= 30; n++) {
    const { o, x } = over('copper', n, 'snd'),
      at = (l: any) =>
        l.p.reduce((a: number[], b: number[]) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)),
      loud = o.lines
        .filter((l: any) => x >= l.p[0][0] && x <= l.p[l.p.length - 1][0])
        .sort((a: any, b: any) => b.s - a.s)[0],
      d = Math.round((at(loud)[2] * METRE) / 100) * 100;
    expect(say([o], 'snd', x).replace(/\s/g, '')).toContain(String(d));
  }
});
