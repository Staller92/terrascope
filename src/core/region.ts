/* карта района: как лежат пласты над кровлей гранита. Одна формула и для недр, и для догадки по учебнику */
import { landformOf } from '../content/landforms';
import { interpolate } from './math';
import type { Session } from './types';

/* купол снизу гнёт глубокие слои сильнее, чем верхние */
export const FOLD = [0, 0.15, 0.35, 0.7, 0.9, 1];
/* насколько ниже поверхности лежит верх слоя k, если до гранита B. j: у каждой карты толщины чуть свои */
export const layerOver = (k: number, B: number, j: number[] = [1, 1, 1, 1]) =>
  k === 1
    ? (34 + 0.02 * B) * j[0]
    : k === 2
      ? (66 + 0.07 * B) * j[1]
      : k === 3
        ? (88 + 0.25 * B) * j[2]
        : k === 4
          ? (62 + 0.61 * B) * j[3]
          : B;
/* что скажет геолог, который знает эти места, но под землю ещё не смотрел: у гор гранит близко, к озеру глубже.
   Настоящая глубина этой карты сюда не попадает */
export const bookMap = (s: Pick<Session, 'cfg' | 'flip' | 'W' | 'ground'>) => {
  const form = landformOf(s.cfg),
    mid = form.basement.map(([a, b]) => (a + b) / 2);
  return (k: number, x: number) => {
    const p = Math.min(1, Math.max(0, x / s.W)),
      g = s.ground(x);
    return k ? g + layerOver(k, interpolate(form.basementAt, mid, s.flip ? 1 - p : p)) : g;
  };
};
