/* общее для сцен: техника, полоса под землёй, винты, пыль.
   Сцена знает только показание прибора: больше ей ничего не дают */
import * as THREE from 'three/webgpu';
import { attribute, positionWorld, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import type { Reading, Session, ToolId } from '../../core/types';
import { skin } from '../../skins/skin';
import { keep, material, noise, ORDER, picture, ramp, time, type Node } from '../art';

/* одна сцена: живёт, пока прибор работает. p идёт от 0 до 1 */
export interface Act {
  group: THREE.Group;
  seconds: number;
  step: (p: number) => void;
  /* за кем следит камера на узком экране */
  where: (p: number) => number;
  /* как далеко ушла волна, единицы карты. Есть только у сейсмики */
  front?: (p: number) => number;
}
export type Survey = (s: Session, o: Reading) => Act;

export type Gear = string;
/* размер техники один и у наведения, и в работе */
export const sizeOf = (id: ToolId) => skin().aim[id]?.size ?? 1;
const art = new Map<string, THREE.Texture>();
/* у техники с винтами в картинке несколько снимков в ряд, винт на них повёрнут по-разному */
export const gearTexel = (id: Gear, map: THREE.Texture): Node => {
  const n = skin().frame[id][4] ?? 1,
    at = time.mul(26).mod(n).floor();
  return texture(map, vec2(n > 1 ? uv().x.add(at).div(n) : uv().x, uv().y.oneMinus()));
};
const skins = new Map<string, { m: THREE.Material; alpha: Node }>();
export const loadGear = async () => {
  await Promise.all(
    Object.keys(skin().frame).map(async (id) => art.set(id, await picture(`gear/${id}`))),
  );
};
const dye = (id: Gear) => {
  if (!skins.has(id)) {
    const alpha: Node = uniform(1),
      t = gearTexel(id, art.get(id)!);
    skins.set(id, { m: keep(material(t.rgb, t.a.mul(alpha))), alpha });
  }
  return skins.get(id)!;
};
export const gearPlane = (id: Gear, size: number) => {
  const [w, high, low, cx] = skin().frame[id];
  return new THREE.PlaneGeometry(w * size, (high + low) * size).translate(
    cx * size,
    ((high - low) / 2) * size,
    0,
  );
};
export const sprite = (id: Gear, size = 1, order = ORDER.rig) => {
  const { m, alpha } = dye(id),
    mesh = new THREE.Mesh(gearPlane(id, size), m);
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
  const { m, alpha } = dye(id),
    mesh = new THREE.InstancedMesh(gearPlane(id, size), m, xs.length),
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

/* кабель по траве: от одной вещи к другой, между ними провисает */
export const cable = (s: Session, a: number, b: number, n: number, color: string) => {
  const p: number[] = [],
    q: number[] = [],
    idx: number[] = [],
    N = n * 10;
  for (let i = 0; i <= N; i++) {
    const x = a + ((b - a) * i) / N,
      y = 7 - 6 * Math.sin(((i % 10) / 10) * Math.PI) ** 0.7 - s.ground(x);
    p.push(x, y + 1.5, 0, x, y - 1.5, 0);
    q.push(1, 0);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  }
  const g = new THREE.BufferGeometry(),
    alpha: Node = uniform(1),
    v: Node = attribute('v', 'float'),
    c = new THREE.Color(color);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('v', new THREE.Float32BufferAttribute(q, 1));
  g.setIndex(idx);
  return {
    mesh: add(g, material(vec3(c.r, c.g, c.b).mul(v.mul(0.9).add(0.25)), alpha), ORDER.rig + 1),
    alpha,
  };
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

/* цвет прибора из облика: у сцены, кнопки и дорожки он один */
export const toneOf = (id: ToolId): Node => {
  const c = new THREE.Color(skin().tone[id]);
  return vec3(c.r, c.g, c.b);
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
