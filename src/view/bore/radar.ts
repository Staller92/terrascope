/* радар долота: волна бежит вперёд конусом и подсвечивает эхо там, откуда оно вернулось.
   Что это за порода, картинка не говорит: ярче значит твёрже */
import * as THREE from 'three/webgpu';
import { float, positionLocal, uniform } from 'three/tsl';
import type { Bore } from '../../core/types';
import { SENSE } from '../../content/sense';
import { keep, material, ORDER, ramp, type Node } from '../art';
import type { createMotes } from './motes';

const LAP = 1.25;
export const createRadar = (sparks: ReturnType<typeof createMotes>) => {
  const turn: Node = uniform(0),
    wave: Node = uniform(0),
    show: Node = uniform(0),
    R = SENSE.range,
    p = positionLocal.xy,
    d = p.length(),
    /* угол от направления бурения */
    side = p.x.mul(turn.cos()).add(p.y.mul(turn.sin())),
    fore = p.x.mul(turn.sin()).sub(p.y.mul(turn.cos())),
    ang = side.atan(fore).abs(),
    cone = ramp(SENSE.cone, SENSE.cone * 0.55, ang),
    front = d.sub(wave.mul(R)),
    line = front
      .div(1.5)
      .abs()
      .negate()
      .exp()
      .add(
        ramp(-46, 0, front)
          .mul(ramp(1, 0, front))
          .mul(0.16),
      ),
    rings = float(0)
      .add(
        d
          .sub(R / 3)
          .abs()
          .negate()
          .exp(),
      )
      .add(
        d
          .sub((2 * R) / 3)
          .abs()
          .negate()
          .exp(),
      )
      .add(d.sub(R).abs().negate().exp())
      .mul(0.18);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1 * R, 2.1 * R),
    keep(
      material(
        new THREE.Color('#ffd9a0') as unknown as Node,
        line.mul(wave.oneMinus().mul(0.8).add(0.1)).add(rings).mul(cone).mul(show),
      ),
    ),
  );
  (mesh.material as any).colorNode = uniform(new THREE.Color('#ffdca6'));
  (mesh.material as THREE.Material).blending = THREE.AdditiveBlending;
  mesh.renderOrder = ORDER.field + 2;
  mesh.frustumCulled = false;
  let lap = LAP,
    on = 0;
  const amber = new THREE.Color('#ffb648'),
    white = new THREE.Color('#fff4dc');
  return {
    mesh,
    set: (v: number) => (on = v),
    /* бросить волну сразу, не дожидаясь круга */
    ping: () => (lap = LAP),
    frame(dt: number, B: Bore | null) {
      show.value += ((B ? on : 0) - show.value) * Math.min(1, dt * 5);
      mesh.visible = show.value > 0.01;
      if (!B) return;
      mesh.position.set(B.tip.x, -B.tip.y, 0);
      turn.value = B.tip.t;
      lap += dt;
      if (lap >= LAP) {
        lap = 0;
        if (on)
          for (const q of B.radar()) {
            const far = Math.hypot(q.x - B.tip.x, q.y - B.tip.y) / R;
            sparks.add({
              x: q.x,
              y: q.y,
              delay: far * LAP * 0.8,
              max: 2.1,
              size: 4 + 4.5 * q.v,
              color: amber.clone().lerp(white, q.v ** 2),
              power: 0.35 + 0.8 * q.v,
            });
          }
      }
      wave.value = Math.min(1, lap / (LAP * 0.8));
    },
  };
};
