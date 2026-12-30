/* общее для сцен: техника, полоса под землёй, винты, пыль.
   Сцена знает только показание прибора: больше ей ничего не дают */
import * as THREE from 'three/webgpu';
import { attribute, positionWorld, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import type { Reading, Session } from '../../core/types';
import { keep, material, noise, ORDER, picture, ramp, time, type Node } from '../art';

/* одна сцена: живёт, пока прибор работает. p идёт от 0 до 1 */
export interface Act {
  group: THREE.Group;
  seconds: number;
  step: (p: number) => void;
  /* за кем следит камера на узком экране */
  where: (p: number) => number;
}
export type Survey = (s: Session, o: Reading) => Act;

/* кадр из art/blender/gear.py: ширина, выше и ниже земли, сдвиг середины */
const GEAR = {
  drone: [140, 96, 4, 0],
  heli: [204, 84, 4, 0],
  truck: [190, 88, 6, 0],
  gravimeter: [64, 82, 6, 0],
  auger: [84, 116, 6, 24],
  station: [104, 48, 6, 8],
  peg: [14, 32, 20, 0],
  geophone: [18, 22, 12, 0],
} as const;
export type Gear = keyof typeof GEAR;
const art = new Map<string, THREE.Texture>();
const skins = new Map<string, { m: THREE.Material; alpha: Node }>();
export const loadGear = async () => {
  await Promise.all(Object.keys(GEAR).map(async (id) => art.set(id, await picture(`gear/${id}`))));
};
const skin = (id: Gear) => {
  if (!skins.has(id)) {
    const alpha: Node = uniform(1),
      t: Node = texture(art.get(id)!, vec2(uv().x, uv().y.oneMinus()));
    skins.set(id, { m: keep(material(t.rgb, t.a.mul(alpha))), alpha });
  }
  return skins.get(id)!;
};
const plane = (id: Gear, size: number) => {
  const [w, high, low, cx] = GEAR[id];
  return new THREE.PlaneGeometry(w * size, (high + low) * size).translate(
    cx * size,
    ((high - low) / 2) * size,
    0,
  );
};
export const sprite = (id: Gear, size = 1, order = ORDER.rig) => {
  const { m, alpha } = skin(id),
    mesh = new THREE.Mesh(plane(id, size), m);
  mesh.renderOrder = order;
  return {
    mesh,
    alpha,
    put: (x: number, depth: number, tilt = 0) => {
      mesh.position.set(x, -depth, 0);
      mesh.rotation.z = tilt;
    },
  };
};
/* ряд одинаковых вещей вдоль земли. up задаёт, насколько каждая вылезла и подпрыгнула */
export const row = (id: Gear, xs: number[], s: Session, size = 1) => {
  const { m, alpha } = skin(id),
    mesh = new THREE.InstancedMesh(plane(id, size), m, xs.length),
    t = new THREE.Matrix4();
  mesh.renderOrder = ORDER.rig + 1;
  mesh.frustumCulled = false;
  const set = (up: (i: number) => { lift: number; grow: number }) => {
    xs.forEach((x, i) => {
      const { lift, grow } = up(i);
      t.makeScale(grow, grow, 1).setPosition(x, -s.ground(x) + lift, 0);
      mesh.setMatrixAt(i, t);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { mesh, alpha, set };
};

/* кусок земли под прибором: у каждой точки есть глубина от поверхности */
export const slab = (s: Session, a: number, b: number, deep: number) => {
  const p: number[] = [],
    down: number[] = [],
    idx: number[] = [],
    n = Math.max(2, Math.ceil((b - a) / 20));
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n,
      g = s.ground(Math.min(s.W, Math.max(0, x)));
    p.push(x, -g, 0, x, -g - deep, 0);
    down.push(0, deep);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('down', new THREE.Float32BufferAttribute(down, 1));
  g.setIndex(idx);
  return g;
};
export const down = (): Node => attribute('down', 'float');

/* свет прибавляется к картинке, а не закрывает её */
export const glow = (color: Node, power: Node) => {
  const m = material(color, power);
  m.blending = THREE.AdditiveBlending;
  return m;
};
export const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return mesh;
};

/* винт в полёте: дрожащая полоса */
let blades: THREE.Material | undefined;
export const rotor = (r: number) => {
  blades ??= keep(
    (() => {
      const q = uv().sub(0.5).mul(2),
        body = ramp(1, 0.75, vec2(q.x, q.y).length()),
        beat = time.mul(90).add(q.x.mul(5)).sin().mul(0.18).add(0.42);
      return material(vec3(0.82, 0.86, 0.9), body.mul(beat));
    })(),
  );
  return add(new THREE.PlaneGeometry(2 * r, Math.max(4, r * 0.11)), blades, ORDER.rig + 1);
};

/* пыль из-под плиты и бурка: born растёт от 0 до 1 */
export const dust = (r: number) => {
  const born: Node = uniform(1),
    q = uv().sub(vec2(0.5, 0)).mul(vec2(2, 1)),
    d = q.length().div(born.mul(0.75).add(0.25)),
    puff = noise(90, positionWorld.xy.add(vec2(0, time.mul(-26)))).r;
  const mesh = add(
    new THREE.PlaneGeometry(2 * r, r).translate(0, r / 2, 0),
    material(
      vec3(0.62, 0.47, 0.32),
      ramp(1, 0.2, d.add(puff.mul(0.6)))
        .mul(born.oneMinus())
        .mul(0.8),
    ),
    ORDER.rig + 2,
  );
  return { mesh, born };
};

/* значение кривой в точке: ближайший замер */
export const valueAt = (pts: number[][], x: number, k = 1) => {
  let b = pts[0];
  for (const p of pts) if (Math.abs(p[0] - x) < Math.abs(b[0] - x)) b = p;
  return b ? b[k] : 0;
};
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (t: number) => t * t * (3 - 2 * t);
/* выскочил, чуть перелетел, встал */
export const pop = (t: number) => {
  const q = clamp01(t) - 1;
  return 1 + 2.7 * q * q * q + 1.7 * q * q;
};
export const spread = (a: number, b: number, n: number) =>
  Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
