/* ═══ ЗАДАЧИ ═══ первые четыре проще и с подсказкой, все приборы открыты сразу. Дальше сложность растёт вместе с серией */

import type { Config, OreId } from '../core/types';

export const FIRST_TASKS: { m: OreId; c: Partial<Config['map']> }[] = [
  { m: 'iron', c: { size: 1.35, guardMin: 0, guardMax: 0, decoys: 0, strays: 0, falseSigns: 0 } },
  { m: 'copper', c: { size: 1.35, guardMin: 0, guardMax: 0, decoys: 1, strays: 0, falseSigns: 0 } },
  { m: 'oil', c: { size: 1.25, guardMin: 1, guardMax: 1, decoys: 1, strays: 1, falseSigns: 0 } },
  { m: 'gold', c: { size: 1.2, guardMin: 0, guardMax: 1, decoys: 1, strays: 1, falseSigns: 1 } },
];
export const levelForStreak = (n: number): Partial<Config['map']> => ({
  size: Math.max(0.8, 1.25 - n * 0.06),
  guardMin: n < 1 ? 0 : 1,
  guardMax: n < 2 ? 1 : n < 6 ? 2 : 3,
  decoys: n < 2 ? 1 : n < 5 ? 2 : 3,
  strays: 2 + Math.min(4, n >> 1),
  falseSigns: n < 2 ? 0 : 1,
});
