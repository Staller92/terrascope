/* то, что лежит в стене разреза: следы руд, окаменелости. Общее место в слое и общий свет */
import { float, mix, positionWorld } from 'three/tsl';
import { BASE } from '../content/rocks';
import type { InLayer } from '../core/clues';
import { lamp, night, quiet, ramp, torch, type Node } from './art';

/* где сейчас проходят слои: по учебнику, по сейсмике или уже по правде */
export type Column = (x: number) => number[];
export const seat = (at: Column, q: InLayer) => {
  const c = at(q.x),
    top = c[q.k],
    low = q.k === 5 ? top + BASE : c[q.k + 1],
    a = at(q.x - 50)[q.k],
    b = at(q.x + 50)[q.k];
  return { y: top + (low - top) * q.f, tall: low - top, tilt: -Math.atan2(b - a, 100) };
};
/* днём видно всё, на спуске только то, до чего достаёт лампа. Фонарь прицела подсвечивает мягко */
export const inRock = (c: Node): Node => {
  const p = positionWorld.xy,
    reach = lamp.at.distance(p),
    dusk = mix(float(1), ramp(330, 40, reach).mul(0.8).add(0.17), night),
    beam = torch.power.mul(0.6).div(torch.at.distance(p).div(135).pow(2).add(1)),
    warm = lamp.power.mul(0.34).div(reach.div(58).pow(2).add(1));
  return c.mul(dusk.mul(quiet.mul(-0.26).add(1)).add(beam).add(warm));
};
