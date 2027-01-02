/* полевые колышки: где мерили, там на концах съёмки остались вешки с лентой цвета прибора. Это след работы геолога,
   а не ответ: под землёй после съёмки по-прежнему не остаётся ничего, слово автора */
import * as THREE from 'three/webgpu';
import { attribute, mix, uv, vec3 } from 'three/tsl';
import type { Reading, Session } from '../core/types';
import { skin } from '../skins/skin';
import { keep, material, ORDER, ramp, time, type Node } from './art';

const TALL = 54,
  WIDE = 40,
  TAPE = TALL - 9;
let made: THREE.Material | undefined;
/* рейка и ленточка на ветру */
const look = () => {
  const p: Node = uv(),
    tone: Node = attribute('tone', 'vec3'),
    lag: Node = attribute('lag', 'float'),
    x = p.x.mul(WIDE).sub(5),
    y = p.y.mul(TALL),
    stick = ramp(1.9, 1.4, x.abs()).mul(ramp(TALL, TALL - 1, y)),
    /* чем дальше от рейки, тем сильнее лента полощется и провисает */
    far = x.div(28).clamp(0, 1),
    beat = time.mul(5.2).add(lag).sub(far.mul(4.6)),
    mid = y.sub(TAPE).sub(beat.sin().mul(far).mul(3.2)).add(far.mul(far).mul(5)).abs(),
    tape = ramp(5.2, 4.6, mid)
      .mul(ramp(0.4, 1, x))
      .mul(ramp(29, 28, x.add(mid.mul(0.8))));
  return material(
    mix(
      vec3(0.86, 0.72, 0.5).mul(ramp(2, -1.8, x).mul(0.7).add(0.3)),
      tone.mul(beat.cos().mul(far).mul(0.24).add(0.88)),
      tape,
    ),
    stick.max(tape),
  );
};
export const buildPegs = (s: Session, o: Reading) => {
  const g = new THREE.PlaneGeometry(WIDE, TALL).translate(WIDE / 2 - 5, TALL / 2, 0),
    c = new THREE.Color(skin().tone[o.id]),
    group = new THREE.Group(),
    at = o.half > 60 ? [o.x - o.half, o.x + o.half] : [o.x];
  at.forEach((x, i) => {
    if (x < 8 || x > s.W - 8) return;
    const q = g.clone();
    q.setAttribute(
      'tone',
      new THREE.Float32BufferAttribute(
        [0, 1, 2, 3].flatMap(() => [c.r, c.g, c.b]),
        3,
      ),
    );
    q.setAttribute(
      'lag',
      new THREE.Float32BufferAttribute(
        [0, 1, 2, 3].map(() => o.x * 0.7 + i * 2.1),
        1,
      ),
    );
    const m = new THREE.Mesh(q, (made ??= keep(look())));
    m.position.set(x, -s.ground(x) - 3, 0);
    m.renderOrder = ORDER.rig - 3;
    group.add(m);
  });
  return group;
};
