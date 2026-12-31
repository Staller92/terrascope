/* ═══ ВСЕ ЧИСЛА ИГРЫ ═══ полигон меняет их ползунками, код их только читает */

import { DEPTHS, units } from '../content/depths';
import type { Config } from './types';

export const DEFAULT_CONFIG: Config = {
  map: {
    /* 6 км: весь участок помещается на один экран */
    width: 2400,
    depth: units(DEPTHS.map),
    size: 1,
    guardMin: 1,
    guardMax: 2,
    decoys: 2,
    strays: 4,
    falseSigns: 1,
    traces: 2,
  },
  tool: { noise: 1, price: 1 },
  drill: {
    /* новая вышка дороже ухода вбок: наугад дырявить невыгодно */
    rig: 900,
    meter: 2.4,
    radius: 240,
    lost: 700,
    graze: 6,
    turn: 180,
    window: 300,
    casing: 900,
    flood: 400,
    slab: 6,
    deep: 2600,
  },
  money: { budget: 6000, value: 1 },
};
export const TUNABLES = [
  ['map.size', 'Размер залежей', 0.5, 2, 0.1, '×'],
  ['map.guardMin', 'Препятствий над целью, не меньше', 0, 4, 1, ''],
  ['map.guardMax', 'Препятствий над целью, не больше', 0, 4, 1, ''],
  ['map.decoys', 'Двойников цели', 0, 5, 1, ''],
  ['map.strays', 'Случайных препятствий', 0, 10, 1, ''],
  ['map.falseSigns', 'Ложных примет на земле', 0, 4, 1, ''],
  ['map.traces', 'Пустых следов руды в породе', 0, 6, 1, ''],
  ['tool.noise', 'Помехи приборов', 0, 3, 0.1, '×'],
  ['tool.price', 'Цена приборов', 0.2, 3, 0.1, '×'],
  ['drill.radius', 'Самый крутой изгиб трубы', 80, 600, 20, ' ед'],
  ['drill.meter', 'Метр бурения', 0.5, 8, 0.1, ' $'],
  ['drill.rig', 'Поставить вышку', 0, 2000, 50, ' $'],
  ['drill.lost', 'Сломанный бур', 0, 3000, 100, ' $'],
  ['drill.turn', 'Изгиб скважины по шагам', 80, 400, 10, ' ед'],
  ['drill.window', 'Уйти вбок из скважины', 0, 1000, 50, ' $'],
  ['drill.casing', 'Обсадить воду', 0, 2000, 50, ' $'],
  ['drill.flood', 'Откачать воду', 0, 2000, 50, ' $'],
  ['drill.slab', 'Крепость базальта', 1, 15, 0.5, '×'],
  ['drill.deep', 'На какой глубине метр вдвое дороже', 600, 6000, 100, ' ед'],
  ['money.budget', 'Бюджет', 2000, 15000, 250, ' $'],
  ['money.value', 'Цена находок', 0.3, 3, 0.1, '×'],
];
export const cloneConfig = (c?: Config | null): Config =>
  JSON.parse(JSON.stringify(c || DEFAULT_CONFIG));
export const getParam = (c: Config, k: string): number => {
  const [a, b] = k.split('.');
  return c[a][b];
};
export const setParam = (c: Config, k: string, v: number) => {
  const [a, b] = k.split('.');
  c[a][b] = v;
};
