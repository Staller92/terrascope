/* ═══ ПРИБОРЫ ═══ каждый честно откликается на вещество и расстояние. Добавить прибор: ещё одна запись и функция */

import type { ToolId } from '../core/types';
import { DEPTHS, units } from './depths';

export interface Tool {
  n: string;
  s?: string;
  price: number;
  /* полуширина съёмки и глубина, обе в единицах карты: одна единица 2,5 м */
  half: number;
  deep?: number;
  hint: string;
}
export const TOOLS: Record<ToolId, Tool> = {
  mag: { n: 'Магнитка', price: 100, half: 520, hint: 'Кривая вверх: под ней магнитная порода' },
  grav: { n: 'Гравика', price: 150, half: 460, hint: 'Вверх: порода тяжелее соседей, вниз: легче' },
  cur: {
    n: 'ERT',
    price: 500,
    half: 330,
    deep: units(DEPTHS.cur[1]),
    hint: 'Голубое проводит ток, рыжее не проводит',
  },
  ip: {
    n: 'IP',
    price: 500,
    half: 300,
    deep: units(DEPTHS.ip[1]),
    hint: 'Точки там, где порода держит заряд: руда с сульфидами или графит. Вода не держит',
  },
  snd: {
    n: 'Сейсмика',
    price: 800,
    half: 400,
    hint: 'Светлые линии: границы пород и твёрдые тела',
  },
  soil: {
    n: 'Геохимия',
    price: 100,
    half: 180,
    hint: 'Следы руды в почве. Глубокая руда следов не даёт',
  },
  rad: {
    n: 'Радиометрия',
    s: 'Гамма',
    price: 100,
    half: 420,
    hint: 'Уран, торий и калий у поверхности',
  },
  log: {
    n: 'Каротаж',
    price: 100,
    half: 0,
    hint: 'Показывает, как далеко от скважины похожее тело, но не с какой стороны',
  },
};
