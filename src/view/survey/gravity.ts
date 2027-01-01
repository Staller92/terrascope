/* гравика: прибор переставляют с точки на точку. Стрелки вниз длиннее там, где земля тянет сильнее */
import * as THREE from 'three/webgpu';
import { attribute, mix, uniform, vec3 } from 'three/tsl';
import { ORDER, ramp, time, type Node } from '../art';
import {
  add,
  clamp01,
  ease,
  glow,
  pop,
  sizeOf,
  spread,
  sprite,
  toneOf,
  type Survey,
  valueAt,
} from './kit';

const STOPS = 9;

export const gravity: Survey = (s, o) => {
  const group = new THREE.Group(),
    a = Math.max(30, o.x - o.half),
    b = Math.min(s.W - 30, o.x + o.half),
    xs = spread(a, b, STOPS),
    top = Math.max(0.16, ...o.pts.map((p: number[]) => Math.abs(p[1]))),
    pull = xs.map((x) => valueAt(o.pts, x) / top);
  const tool = sprite('gravimeter', sizeOf('grav'));
  /* по столбу стрелок на точку: длина и направление из кривой */
  const p: number[] = [],
    local: number[] = [],
    force: number[] = [],
    order: number[] = [],
    idx: number[] = [];
  xs.forEach((x, i) => {
    const g = s.ground(x);
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      p.push(x + u * 26, -g - 8 - v * 560, 0);
      local.push(u * 26, v * 560);
      force.push(pull[i]);
      order.push(i);
    }
    idx.push(4 * i, 4 * i + 2, 4 * i + 1, 4 * i + 1, 4 * i + 2, 4 * i + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('local', new THREE.Float32BufferAttribute(local, 2));
  g.setAttribute('force', new THREE.Float32BufferAttribute(force, 1));
  g.setAttribute('order', new THREE.Float32BufferAttribute(order, 1));
  g.setIndex(idx);
  const at: Node = uniform(-1),
    alive: Node = uniform(1),
    q: Node = attribute('local', 'vec2'),
    f: Node = attribute('force', 'float'),
    i: Node = attribute('order', 'float'),
    size = f.abs(),
    since = at.sub(i),
    grown = ramp(0, 0.8, since),
    long = size.mul(470).add(60).mul(grown),
    /* тяжёлое тянет вниз, лёгкое отпускает вверх */
    way = f.sign(),
    run = q.y.add(q.x.abs().mul(0.75).mul(way)).div(44).sub(time.mul(1.7).mul(way)),
    arrow = ramp(0.2, 0.08, run.fract().sub(0.5).abs()),
    side = ramp(26, 20, q.x.abs()),
    fade = ramp(1, 0.55, q.y.div(long.max(1)));
  const color = mix(toneOf('grav').mul(0.5).add(0.5), toneOf('grav'), ramp(-0.05, 0.05, f)),
    power = arrow
      .mul(side)
      .mul(fade)
      .mul(size.mul(0.62).add(0.1))
      .mul(ramp(-0.05, 0.1, since))
      .mul(alive);
  group.add(add(g, glow(color, power), ORDER.well + 2), tool.mesh);
  const where = (t: number) => {
    const u = clamp01(t / 0.9) * STOPS,
      k = Math.min(STOPS - 1, Math.floor(u)),
      hop = k ? ease(clamp01((u - k) / 0.42)) : 1;
    return k ? xs[k - 1] + (xs[k] - xs[k - 1]) * hop : xs[0];
  };
  return {
    group,
    seconds: 4.2,
    where,
    step(t) {
      const u = clamp01(t / 0.9) * STOPS,
        k = Math.min(STOPS - 1, Math.floor(u)),
        part = u - k,
        x = where(t),
        jump = k && part < 0.42 ? Math.sin((part / 0.42) * Math.PI) * 60 : 0,
        still = clamp01((part - 0.42) / 0.58);
      tool.put(x, s.ground(x) - jump);
      /* грузик внутри: чем сильнее тянет, тем заметнее прибор присел */
      const sag =
        part >= 0.42 ? Math.sin(still * 22) * (1 - still) * 0.1 * (0.3 + Math.abs(pull[k])) : 0;
      tool.mesh.scale.set(1 - sag * 0.6, (t < 0.04 ? pop(t / 0.04) : 1) + sag, 1);
      tool.alpha.value = clamp01((1 - t) / 0.06);
      at.value = u - 0.42;
      alive.value = clamp01((1 - t) / 0.1);
    },
  };
};
