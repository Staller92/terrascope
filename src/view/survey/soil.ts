/* геохимия: бурок идёт вдоль линии, берёт пробу и оставляет пузырёк. Чем больше следов, тем он крупнее */
import * as THREE from 'three/webgpu';
import { uniform, uv, vec3 } from 'three/tsl';
import { material, ORDER, ramp, type Node } from '../art';
import { add, clamp01, dust, ease, sizeOf, sprite, type Survey } from './kit';

const SECONDS = 4;
/* когда на какой точке: этим же пользуются пробы, чтобы выскочить вовремя */
export const soilStep = (p: number, n: number) => clamp01((p - 0.04) / 0.88) * n;

export const soil: Survey = (s, o) => {
  const group = new THREE.Group(),
    n = o.pts.length,
    car = sprite('auger', sizeOf('soil')),
    puff = dust(60);
  const depth: Node = uniform(0),
    q = uv(),
    core = add(
      new THREE.PlaneGeometry(9, 74).translate(0, -37, 0),
      material(
        vec3(0.02, 0.012, 0.008),
        ramp(0.5, 0.3, q.x.sub(0.5).abs()).mul(ramp(0, 0.06, depth.sub(q.y.oneMinus()))),
      ),
      ORDER.well,
    );
  group.add(core, car.mesh, puff.mesh);
  const where = (p: number) => {
    const u = soilStep(p, n),
      k = Math.min(n - 1, Math.floor(u)),
      go = k ? ease(clamp01((u - k) / 0.4)) : 1,
      from = o.pts[Math.max(0, k - 1)][0];
    return from + (o.pts[k][0] - from) * go;
  };
  return {
    group,
    seconds: SECONDS,
    where,
    step(p) {
      const u = soilStep(p, n),
        k = Math.min(n - 1, Math.floor(u)),
        part = u - k,
        x = where(p),
        dig = Math.sin(clamp01((part - 0.4) / 0.6) * Math.PI),
        g = s.ground(x);
      car.alpha.value = clamp01(p / 0.04) * clamp01((1 - p) / 0.06);
      car.put(x, g + dig * 1.5, part < 0.4 ? 0.02 * Math.sin(part * 40) : 0);
      core.position.set(x, -g, 0);
      depth.value = dig;
      core.visible = dig > 0.02;
      puff.mesh.position.set(x, -g, 0);
      puff.born.value = part > 0.4 ? clamp01((part - 0.4) * 1.7) : 1;
    },
  };
};
