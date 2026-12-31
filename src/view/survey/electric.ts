/* ERT и IP: ряд электродов, от прибора в землю уходит ток.
   ERT: дуги опускаются всё глубже, и картинка проявляется за ними.
   IP: землю заряжают, ток выключают, а заряженные зёрна ещё светятся */
import * as THREE from 'three/webgpu';
import { float, mix, positionWorld, uniform, vec2, vec3 } from 'three/tsl';
import type { Reading, Session } from '../../core/types';
import { noise, ORDER, ramp, time, type Node } from '../art';
import {
  add,
  cable,
  clamp01,
  down,
  glow,
  pop,
  row,
  sizeOf,
  slab,
  spread,
  sprite,
  toneOf,
  type Act,
  type Survey,
} from './kit';

const PEGS = 17;
const rig = (s: Session, o: Reading, tone: Node, seconds: number, charge: boolean): Act => {
  const group = new THREE.Group(),
    a = Math.max(20, o.x - o.half),
    b = Math.min(s.W - 20, o.x + o.half),
    deep = (o.ny - 1) * o.st,
    pegs = row('peg', spread(a, b, PEGS), s, 1.8),
    box = sprite('station', sizeOf(o.id)),
    wire = cable(s, a, b, PEGS - 1, '#d9651a');
  const front: Node = uniform(0),
    power: Node = uniform(0),
    flash: Node = uniform(0),
    center: Node = uniform(o.x),
    half: Node = uniform(o.half),
    d = down(),
    x = positionWorld.x.sub(center);
  let light: Node = float(0);
  const shake = noise(70, positionWorld.xy.add(vec2(time.mul(210), time.mul(140)))).r.sub(0.5);
  for (let i = 1; i <= 5; i++) {
    /* дуга от электрода к электроду: чем шире пара, тем глубже идёт ток */
    const w = half.mul(i / 5.2),
      h = (deep * i) / 5.6,
      e = vec2(x.div(w), d.div(h)),
      off = e.length().sub(1).abs().mul(w.min(h)).add(shake.mul(16)).abs(),
      run = d
        .div(h)
        .atan(x.div(w))
        .div(Math.PI)
        .mul(2.5)
        .add(time.mul(1.9))
        .add(i * 0.37)
        .fract();
    const wire = ramp(5, 0.6, off).add(ramp(46, 0, off).mul(0.22));
    light = light.add(wire.mul(run.pow(3).mul(1.7).add(0.28)).mul(ramp(h - 150, h - 20, front)));
  }
  /* сама граница, до которой дошёл прибор */
  const reach = ramp(0, 60, half.sub(x.abs()).mul(2.4).add(40).sub(d)),
    edge = ramp(60, 0, d.sub(front).abs()).mul(0.24).mul(reach);
  const body = light.add(charge ? ramp(deep, 0, d).mul(flash).mul(0.4).mul(reach) : edge);
  group.add(
    add(
      slab(s, a - 40, b + 40, deep),
      glow(mix(tone, vec3(1), light.mul(0.28).clamp(0, 0.7)), body.mul(power)),
      ORDER.well + 2,
    ),
    wire.mesh,
    box.mesh,
    pegs.mesh,
  );
  return {
    group,
    seconds,
    where: () => o.x,
    step(p) {
      /* электроды входят в землю по очереди от середины, прибор встаёт рядом */
      const plant = clamp01(p / 0.2),
        away = clamp01((1 - p) / 0.06),
        live = (p - 0.2) / 0.74;
      pegs.set((i) => {
        const t = clamp01(plant * 2.2 - (Math.abs(i - (PEGS - 1) / 2) / ((PEGS - 1) / 2)) * 1.2);
        return { lift: (1 - Math.min(1, t * 1.4)) * 70, grow: t > 0 ? pop(t) : 0.001 };
      });
      pegs.alpha.value = away;
      wire.alpha.value = clamp01((plant - 0.7) / 0.3) * away;
      box.alpha.value = clamp01(p / 0.06) * away;
      box.put(o.x + (b - a) / PEGS / 2, s.ground(o.x) - 1);
      front.value = charge ? deep : deep * clamp01(live);
      if (charge) {
        /* два толчка тока, потом тишина */
        const on = live > 0 && live < 0.5 ? Math.sin(clamp01(live / 0.5) * Math.PI) : 0;
        power.value = on * 0.9;
        flash.value = on * (0.7 + 0.3 * Math.sin(time.value * 40));
      } else power.value = (live > 0 ? Math.min(1, live * 8) : 0) * away * 0.85;
    },
  };
};
export const resistivity: Survey = (s, o) => rig(s, o, toneOf('cur'), 4.2, false);
export const chargeability: Survey = (s, o) => rig(s, o, toneOf('ip'), 3.8, true);
