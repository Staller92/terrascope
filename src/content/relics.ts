/* находки по пути: чья эпоха, та и порода. k пласты, v премия, rare насколько редка */
import type { RelicId } from '../core/types';

export interface Relic {
  n: string;
  k: number[];
  v: number;
  rare: number;
  story: string;
}
export const RELICS: Record<RelicId, Relic> = {
  tusk: {
    n: 'Бивень мамонта',
    k: [0, 1],
    v: 250,
    rare: 1,
    story: 'Лежал в суглинке с ледникового периода',
  },
  tooth: {
    n: 'Зуб мегалодона',
    k: [1, 2],
    v: 300,
    rare: 1,
    story: 'Здесь было тёплое море и огромная акула',
  },
  trilobite: {
    n: 'Трилобит',
    k: [3],
    v: 200,
    rare: 1,
    story: 'Полз по дну за триста миллионов лет до динозавров',
  },
  ammonite: {
    n: 'Аммонит',
    k: [2, 4],
    v: 200,
    rare: 1,
    story: 'Раковина стала камнем вместе с дном моря',
  },
  geode: {
    n: 'Жеода с аметистом',
    k: [4, 5],
    v: 350,
    rare: 0.7,
    story: 'Пустой камень снаружи, фиолетовый внутри',
  },
  meteorite: {
    n: 'Метеорит',
    k: [0, 1, 2, 3, 4],
    v: 800,
    rare: 0.16,
    story: 'Железо не отсюда',
  },
};
/* что лежит в этой клетке карты. Одно зерно всегда даёт одни и те же находки */
export const CELL = 70;
export const CHANCE = 0.3;
