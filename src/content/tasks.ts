/* ═══ КОНТРАКТЫ ═══ сезон: шесть контрактов, по одному на ископаемое, от простого к трудному.
   Заказчик даёт денег по глубине цели: до гранита бурить дороже, чем до дна песчаника.
   После сезона идёт свободная разведка: сложность растёт вместе с серией находок */

import type { Config, OreId } from '../core/types';

export interface Contract {
  m: OreId;
  budget: number;
  c: Partial<Config['map']>;
}
export const levelForStreak = (n: number): Partial<Config['map']> => ({
  size: Math.max(0.8, 1.25 - n * 0.06),
  guardMin: n < 1 ? 0 : 1,
  guardMax: n < 2 ? 1 : n < 6 ? 2 : 3,
  decoys: n < 2 ? 1 : n < 5 ? 2 : 3,
  strays: 2 + Math.min(4, n >> 1),
  falseSigns: n < 2 ? 0 : 1,
});
/* бюджеты проверены роботами на 100 картах каждый: memory/DECISIONS.md, 1 января 2027 */
export const BUDGET: Record<OreId, number> = {
  iron: 6000,
  copper: 6000,
  oil: 5000,
  gold: 6000,
  uranium: 4000,
  diamond: 5000,
};
const EASY = { guardMin: 0, guardMax: 0, decoys: 0, strays: 0, falseSigns: 0 };
export const SEASON: Contract[] = [
  { m: 'iron', budget: BUDGET.iron, c: { ...EASY, size: 1.35 } },
  { m: 'copper', budget: BUDGET.copper, c: { ...EASY, size: 1.35, decoys: 1 } },
  {
    m: 'oil',
    budget: BUDGET.oil,
    c: { ...EASY, size: 1.25, guardMin: 1, guardMax: 1, decoys: 1, strays: 1 },
  },
  {
    m: 'gold',
    budget: BUDGET.gold,
    c: { size: 1.2, guardMin: 0, guardMax: 1, decoys: 1, strays: 1, falseSigns: 1 },
  },
  { m: 'uranium', budget: BUDGET.uranium, c: levelForStreak(1) },
  { m: 'diamond', budget: BUDGET.diamond, c: levelForStreak(2) },
];
/* прежнее имя первых задач: им пользуются проверки */
export const FIRST_TASKS = SEASON;
/* свободная разведка: ископаемые идут по кругу, участок тем труднее, чем длиннее серия находок */
export const contractAt = (stage: number, streak: number): Contract => {
  if (stage < SEASON.length) return SEASON[stage];
  const m = SEASON[stage % SEASON.length].m;
  return { m, budget: BUDGET[m], c: levelForStreak(2 + streak) };
};
