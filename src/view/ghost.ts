/* до заказа видно, какой участок возьмёт прибор: полоса по земле и тень вглубь */
import * as THREE from 'three/webgpu';
import { attribute, positionWorld, uniform, vec3 } from 'three/tsl';
import type { Session } from '../core/types';
import { keep, material, ORDER, ramp, type Node } from './art';

const DEEP = 780;
export const createGhost = () => {
  const x: Node = uniform(0),
    half: Node = uniform(1),
    under: Node = uniform(0),
    on: Node = uniform(0),
    tone: Node = uniform(new THREE.Color());
  const down: Node = attribute('down', 'float'),
    side = positionWorld.x.sub(x).abs(),
    inside = ramp(0, 3, half.sub(side));
  const line = ramp(7, 5, down.sub(3).abs()),
    wall = ramp(4, 1, half.sub(side).abs())
      .mul(ramp(DEEP, 0, down))
      .mul(0.42),
    body = ramp(420, 0, down).mul(0.08).add(wall).mul(under);
  const m = keep(
    material(
      vec3(tone).add(line.mul(0.25)),
      line
        .max(body)
        .mul(ramp(0, 1, down))
        .mul(inside)
        .mul(on),
    ),
  );
  return {
    build(s: Session) {
      const p: number[] = [],
        d: number[] = [],
        idx: number[] = [];
      for (let i = 0; i <= s.W / 20; i++) {
        const q = i * 20,
          g = s.ground(q);
        p.push(q, -g, 0, q, -g - DEEP, 0);
        d.push(0, DEEP);
        if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('down', new THREE.Float32BufferAttribute(d, 1));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = ORDER.field - 1;
      on.value = 0;
      return mesh;
    },
    aim(v: { x: number; half: number; under: boolean; tone: string } | null) {
      on.value = v ? 1 : 0;
      if (!v) return;
      x.value = v.x;
      half.value = v.half;
      under.value = v.under ? 1 : 0;
      tone.value.set(v.tone);
    },
  };
};
