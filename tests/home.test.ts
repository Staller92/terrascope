/* карточка породы говорит, бывает ли в этом слое руда из задания. Это учебник, и он обязан совпадать с тем, как руда лежит на самом деле */
import { expect, test } from 'vitest';
import { ORES } from '../src/content/ores';
import { ROCKS } from '../src/content/rocks';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { OreId } from '../src/core/types';
import { HOME } from '../src/skins/words';

const ores = Object.keys(ORES) as OreId[];
test('у каждой руды сказано, в каком слое её искать, и слои названы существующие', () => {
  for (const m of ores) {
    const h = HOME[m];
    expect(!!h.any !== !!h.in, m).toBe(true);
    for (const k of Object.keys(h.in ?? {})) expect(ROCKS[+k], `${m}: слой ${k}`).toBeTruthy();
  }
});
test('руда лежит в том слое, который называет карточка', () => {
  for (const m of ores) {
    const home = HOME[m].in;
    if (!home) continue;
    for (let seed = 1; seed <= 60; seed++) {
      const w = createSession({ seed, mineral: m, cfg: cloneConfig() })._cheat(),
        t = w.target;
      expect(Object.keys(home), `${m}, карта ${seed}`).toContain(String(w.rock(t.x, t.y)));
    }
  }
});
test('слой без руды карточка руде не приписывает', () => {
  /* в глине и суглинке не лежит ни одна руда со своим слоем */
  for (const m of ores) for (const k of [0, 1]) expect(HOME[m].in?.[k], m).toBeUndefined();
});
