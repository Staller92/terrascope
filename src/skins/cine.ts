/* основной облик: кино-реализм, выбран автором. Моды накладываются поверх */
import { DEPTHS, units, upTo } from '../content/depths';
import { ICON } from '../ui/icons';
import { sting } from '../ui/drillsound';
import { SOUNDS } from '../ui/sound';
import { TRACES } from '../view/marks';
import { chargeability, resistivity } from '../view/survey/electric';
import { gamma } from '../view/survey/gamma';
import { gravity } from '../view/survey/gravity';
import { magnet } from '../view/survey/magnet';
import { seismic } from '../view/survey/seismic';
import { soil } from '../view/survey/soil';
import type { Skin } from './skin';

export const CINE: Skin = {
  art: {},
  /* как снято в art/blender/gear.py */
  frame: {
    drone: [140, 96, 4, 0],
    heli: [204, 84, 4, 0],
    truck: [190, 88, 6, 0],
    gravimeter: [64, 82, 6, 0],
    auger: [84, 116, 6, 24],
    station: [104, 48, 6, 8],
    peg: [14, 32, 20, 0],
    geophone: [18, 22, 12, 0],
  },
  scene: {
    mag: magnet,
    grav: gravity,
    cur: resistivity,
    ip: chargeability,
    snd: seismic,
    soil,
    rad: gamma,
  },
  trace: TRACES,
  /* четыре типа наведения с картинки автора. Техника ждёт там, откуда начнёт работу */
  aim: {
    mag: { kind: 'corridor', gear: 'drone', size: 1.7, from: 0, lift: 96, count: 11, reach: 220 },
    rad: { kind: 'corridor', gear: 'heli', size: 1.5, from: 0, lift: 62, count: 11, reach: 120 },
    grav: { kind: 'points', gear: 'gravimeter', size: 1.9, from: 0, lift: 0, count: 9, reach: 260 },
    soil: {
      kind: 'points',
      gear: 'auger',
      size: 1.5,
      from: 0,
      lift: 0,
      count: 0,
      step: 36,
      reach: 90,
    },
    cur: {
      kind: 'field',
      gear: 'station',
      size: 1.7,
      from: 0.5,
      lift: 0,
      count: 17,
      reach: units(DEPTHS.cur[1]),
    },
    ip: {
      kind: 'field',
      gear: 'station',
      size: 1.7,
      from: 0.5,
      lift: 0,
      count: 17,
      reach: units(DEPTHS.ip[1]),
    },
    snd: {
      kind: 'wave',
      gear: 'truck',
      size: 1.5,
      from: 0.5,
      lift: 0,
      count: 13,
      reach: units(DEPTHS.snd[1]),
    },
  },
  /* один цвет на прибор: он же у кнопки, у дорожки и у сцены. Взяты с картинки автора */
  tone: {
    mag: '#c45bff',
    grav: '#4fb2ff',
    cur: '#3fe0c0',
    ip: '#ff7a3a',
    snd: '#f1f6fb',
    soil: '#6cf052',
    rad: '#ffd23a',
    log: '#a9c7ff',
  },
  name: {},
  /* чему прибор верит и чего не скажет */
  hint: {
    mag: 'Вверх: под кривой что-то магнитное. Мелкое рядом и крупное глубоко похожи',
    grav: 'Вверх: порода плотнее соседей, вниз: легче. Глубину точно не скажет',
    soil: 'Следы руды в почве. Подскажет, что искать, но не как глубоко',
    rad: 'Уран, торий и калий у самой поверхности',
    cur: `${upTo('cur')}. Фиолетовое проводит ток, жёлтое нет. Вода и руда бывают похожи`,
    ip: `${upTo('ip')}. Горячее держит заряд: сульфиды и графит. Вода не держит`,
    snd: 'Линии это границы пород и эхо от твёрдого. Мельче 250 м не слышит',
  },
  word: {
    where: 'Где искать',
    what: 'Что искать',
    deep: 'На какой глубине',
    check: 'Проверить',
    drill: 'Бурить',
    next: 'Новый участок',
  },
  icon: ICON,
  sound: SOUNDS,
  spark: {
    iron: '#ff8a5c',
    copper: '#5cf0b4',
    oil: '#ffb64a',
    diamond: '#bfe8ff',
    gold: '#ffd54a',
    uranium: '#c8ff4a',
  },
  sting,
};
