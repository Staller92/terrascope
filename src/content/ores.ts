/* что ищем: где обычно лежит (zone доля ленты от гор к озеру), какого размера, чем выдаёт себя */
import type { OreId } from '../core/types';

type Range = [number, number];
export interface Ore {
  n: string;
  what: string;
  a: Range;
  b: Range;
  zone: Range;
  value: number;
  look: string;
  habit: string;
  sign: string;
}
export const ORES: Record<OreId, Ore> = {
  iron: {
    n: 'Железо',
    what: 'железо',
    a: [85, 135],
    b: [30, 44],
    zone: [0.03, 0.5],
    value: 5200,
    look: 'Сильно магнитит и тяжёлое',
    habit: 'лежит в граните, на самом дне, ближе к горам',
    sign: 'rust',
  },
  copper: {
    n: 'Медь',
    what: 'медь',
    a: [58, 95],
    b: [19, 29],
    zone: [0.05, 0.62],
    value: 6400,
    look: 'Проводит ток, держит заряд и тяжёлая',
    habit: 'лежит на граните, самом нижнем слое',
    sign: 'green',
  },
  oil: {
    n: 'Нефть',
    what: 'нефть',
    a: [150, 270],
    b: [15, 24],
    zone: [0.42, 0.97],
    value: 7600,
    look: 'Не проводит ток, на сейсмике плоская яркая черта',
    habit: 'копится под сланцем, где слои выгнуты вверх',
    sign: 'seep',
  },
  diamond: {
    n: 'Алмазы',
    what: 'алмазы',
    a: [160, 250],
    b: [24, 36],
    zone: [0.15, 0.9],
    value: 8200,
    look: 'Магнитят, но легче соседей',
    habit: 'узкий столб почти от поверхности',
    sign: 'pond',
  },
  gold: {
    n: 'Золото',
    what: 'золото',
    a: [50, 80],
    b: [9, 13],
    zone: [0.06, 0.7],
    value: 9000,
    look: 'След в почве и калий у трещины, слабо держит заряд',
    habit: 'сидит в самой трещине',
    sign: 'quartz',
  },
  uranium: {
    n: 'Уран',
    what: 'уран',
    a: [55, 95],
    b: [10, 14],
    zone: [0.3, 0.92],
    value: 8400,
    look: 'Радиометрия видит уран без тория',
    habit: 'тонкая линза у самого дна песчаника',
    sign: 'yellow',
  },
};
