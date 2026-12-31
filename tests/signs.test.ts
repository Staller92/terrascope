/* приметы на земле: что знает робот, то видит и игрок */
import { existsSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ORES } from '../src/content/ores';
import { createSession } from '../src/core/session';
import { listenTo } from '../src/signal/signal';
import { CINE } from '../src/skins/cine';
import { signAt, SIGNS } from '../src/view/signs';

test('у каждой приметы есть картинка и слова', () => {
  for (const k of Object.values(ORES).map((o) => o.sign)) {
    expect(SIGNS).toContain(k);
    expect(CINE.sign[k].length).toBeLessThan(80);
    const f = `public/sign/${k}.webp`;
    expect(existsSync(f)).toBe(true);
    expect(statSync(f).size).toBeLessThan(80_000);
  }
});
test('примету находят пальцем на земле, а не под ней и не рядом', () => {
  let seen = 0;
  for (let seed = 1; seed < 40; seed++) {
    const s = listenTo(createSession({ seed, mineral: 'iron' }));
    for (const q of s.signs) {
      expect(signAt(s, q.x, -10)).toBe(q.k);
      expect(signAt(s, q.x, 200)).toBeNull();
      seen++;
    }
  }
  expect(seen).toBeGreaterThan(15);
});
