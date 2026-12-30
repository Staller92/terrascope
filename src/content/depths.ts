/* ═══ ГЛУБИНЫ ═══ единственное место, где они записаны. Всё в настоящих метрах от поверхности.
   Отсюда берут числа расчёт прибора, сигнал, наведение, разрез на панели и подсказки. Сверяет tests/depths.test.ts */
import { digits, METRE } from './scale';

export const DEPTHS = {
  /* дно карты */
  map: 2300,
  /* от и до какой глубины прибор слышит */
  cur: [125, 1500],
  ip: [125, 1750],
  snd: [250, 2300],
} as const;
export type Deep = 'cur' | 'ip' | 'snd';
/* метры в единицы карты */
export const units = (m: number) => m / METRE;
/* «До 1 500 м» для подсказки: руками глубину в текст не пишем */
export const upTo = (id: Deep) => `До ${digits(DEPTHS[id][1])} м`;
