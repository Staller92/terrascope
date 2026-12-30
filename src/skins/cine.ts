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
  hint: {
    ip: 'Облако там, где земля держит заряд: руда с сульфидами или графит. Вода не держит',
    cur: 'Голубое проводит ток, рыжее не проводит. Чем глубже, тем размытее',
    snd: 'Светлые линии: границы пород и эхо от чего-то твёрдого',
  },
  icon: ICON,
  sound: SOUNDS,
};
