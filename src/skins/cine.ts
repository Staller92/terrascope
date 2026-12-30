/* основной облик: кино-реализм, выбран автором. Моды накладываются поверх */
import { ICON } from '../ui/icons';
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
  /* один цвет на прибор: он же у кнопки, у кривой и у слоя */
  tone: {
    mag: '#ff7a5c',
    grav: '#b79dff',
    cur: '#4fdcff',
    ip: '#ff7be0',
    snd: '#f1f6fb',
    soil: '#8ff08a',
    rad: '#ffe96b',
    log: '#a9c7ff',
  },
  name: {},
  /* чему прибор верит и чего не скажет */
  hint: {
    mag: 'Вверх: под кривой что-то магнитное. Мелкое рядом и крупное глубоко похожи',
    grav: 'Вверх: порода плотнее соседей, вниз: легче. Глубину точно не скажет',
    soil: 'Следы руды в почве. Подскажет, что искать, но не как глубоко',
    rad: 'Уран, торий и калий у самой поверхности',
    cur: 'Разрез до 600 м. Голубое проводит ток, рыжее нет. Вода и руда бывают похожи',
    ip: 'Разрез до 700 м. Заряд держат сульфиды и графит, вода не держит',
    snd: 'Полосы это границы пород и эхо от твёрдого. Мельче 100 м не слышит',
  },
  word: { where: 'Где искать', what: 'Что искать', deep: 'На какой глубине', check: 'Проверить' },
  icon: ICON,
  sound: SOUNDS,
};
