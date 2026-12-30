/* руды, вода, пустоты и разломы. Рисуются только из reveal(): до конца задачи их здесь нет.
   Край совпадает с правилами: неровность не больше 5 % */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, positionWorld, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import type { Body, World } from '../core/types';
import { edge, keep, material, noise, opened, ORDER, picture, time, type Node } from './art';
import { ribbon } from './ribbon';

const SOLID = ['copper', 'iron', 'gold', 'oil', 'diamond', 'uranium', 'graphite', 'thor', 'hard'];
const art = new Map<string, THREE.Texture>();
export const loadBodies = async () => {
  await Promise.all([
    ...SOLID.map(async (id) => art.set(id, await picture(`ore/${id}`, 'both'))),
    picture('rock/basalt', 'both').then((t) => art.set('cave', t)),
  ]);
};

/* один материал на вид тела. Размер и наклон приходят с вершинами */
const makeSkin = (type: string) => {
  const p = positionWorld.xy,
    d: Node = attribute('spot', 'vec2'),
    shape: Node = attribute('shape', 'vec4'),
    aim: Node = attribute('aim', 'float'),
    half = shape.w;
  const far = (q: Node): Node =>
    vec2(q.dot(shape.xy), q.dot(vec2(shape.y.negate(), shape.x)))
      .div(shape.zw)
      .length();
  const jag = noise(90).g.sub(0.5).mul(0.14).add(noise(31).r.sub(0.5).mul(0.06));
  const r = far(d).add(jag),
    inside = edge(float(1).sub(r));
  /* солнце слева сверху: у выемки левый верхний край в тени, правый нижний светится */
  const dip = far(d.sub(9)).add(jag),
    rise = far(d.add(7)).add(jag);
  const wall = (scale: number): Node =>
    (texture(art.get('cave')!, p.mul(vec2(1, -1)).div(vec2(1024 / scale, 512 / scale))) as Node)
      .rgb;
  let color: Node,
    outside: Node = vec3(0.01, 0.008, 0.01),
    halo: Node = smoothstep(1.2, 1, r).mul(0.5);
  if (type === 'water') {
    const level = d.y.add(half.mul(0.3)).add(time.mul(0.8).add(p.x.div(17)).sin().mul(0.5)),
      deep = level.div(half.mul(1.5)).clamp(0, 1);
    const glint = smoothstep(
      0.55,
      0.75,
      noise(70, p.mul(vec2(1, 4)).add(vec2(time.mul(3), 0))).r,
    ).mul(deep.oneMinus());
    const water = mix(vec3(0.09, 0.42, 0.52), vec3(0.004, 0.035, 0.09), deep.pow(0.6)).add(
      glint.mul(0.1),
    );
    const shine = smoothstep(2.6, 0.6, level.sub(1).abs()).mul(edge(level));
    color = mix(wall(1.6).mul(0.16), water, edge(level)).add(vec3(0.55, 0.8, 0.85).mul(shine));
    halo = smoothstep(1.55, 1, r).mul(0.62);
  } else if (type === 'void') {
    const low = smoothstep(-0.5, 1, d.y.div(half)),
      rim = smoothstep(0.86, 0.99, rise).mul(low).mul(0.22);
    color = wall(1.8)
      .mul(low.mul(0.42).add(0.05))
      .mul(smoothstep(1.02, 0.7, dip));
    color = color.add(vec3(0.95, 0.72, 0.48).mul(rim));
  } else {
    const ore = (
      texture(art.get(type) ?? art.get('hard')!, p.mul(vec2(1, -1)).div(vec2(256, 128))) as Node
    ).rgb;
    /* выступает из стены: верхний левый край ловит солнце, нижний в тени */
    const sun = smoothstep(0.78, 1.02, dip.mul(-1).add(rise).add(0.85)).mul(smoothstep(0.6, 1, r));
    color = ore.mul(mix(float(0.62), float(1.12), smoothstep(1, 0.6, r))).add(
      ore
        .mul(vec3(1, 0.85, 0.62))
        .mul(sun)
        .mul(0.8),
    );
    /* найденная руда дышит светом */
    const pulse = time.mul(1.6).sin().mul(0.1).add(0.5);
    color = color.mul(aim.mul(pulse).add(1));
    /* вокруг тела порода пропитана тем же цветом */
    const stain = smoothstep(1.5, 1, r.add(noise(44).b.sub(0.5).mul(0.9)));
    outside = mix(outside, ore.mul(0.55), stain.mul(0.8));
    halo = halo.max(stain.mul(0.62));
  }
  return material(mix(outside, color, inside), mix(halo, float(1), inside).mul(opened()));
};
const skins = new Map<string, THREE.Material>();
const skin = (type: string) => {
  if (!skins.has(type)) skins.set(type, keep(makeSkin(type)));
  return skins.get(type)!;
};

const buildBody = (b: Body, target: boolean) => {
  const c = Math.cos(b.t),
    s = Math.sin(b.t),
    w = 1.7 * Math.hypot(b.a * c, b.b * s),
    h = 1.7 * Math.hypot(b.a * s, b.b * c),
    g = new THREE.PlaneGeometry(2 * w, 2 * h),
    n = g.attributes.position.count,
    spot: number[] = [],
    shape: number[] = [];
  for (let i = 0; i < n; i++) {
    spot.push(g.attributes.position.getX(i), -g.attributes.position.getY(i));
    shape.push(c, s, b.a, b.b);
  }
  g.setAttribute('spot', new THREE.Float32BufferAttribute(spot, 2));
  g.setAttribute('shape', new THREE.Float32BufferAttribute(shape, 4));
  g.setAttribute('aim', new THREE.BufferAttribute(new Float32Array(n).fill(+target), 1));
  const m = new THREE.Mesh(g, skin(b.type));
  m.position.set(b.x, -b.y, 0);
  m.renderOrder = ORDER.body + +target;
  return m;
};
export const buildBodies = (world: World) => {
  const group = new THREE.Group();
  for (const b of world.bodies) group.add(buildBody(b, b === world.target));
  return group;
};

/* разлом. У поверхности его видно сразу, на всю глубину только после находки */
export const buildCrack = (
  f: { x: number; k: number },
  ground: number,
  depth: number,
  truth: boolean,
) => {
  const pts: number[][] = [],
    end = truth ? depth + 300 : ground + 130;
  for (let y = ground - 4; y <= end; y += 6) pts.push([f.x + f.k * (y - ground), y]);
  const { geometry } = ribbon(pts, 26),
    off: Node = attribute('off', 'float'),
    along: Node = attribute('along', 'float');
  const m = off.add(noise(120).b.sub(0.5).mul(22)).abs(),
    core = smoothstep(4.2, 2, m),
    rim = smoothstep(17, 7, m.add(noise(26).r.sub(0.5).mul(12)));
  const fade = truth ? opened() : smoothstep(130, 45, along);
  const mesh = new THREE.Mesh(
    geometry,
    material(mix(vec3(0.045, 0.032, 0.026), vec3(0.004), core), rim.mul(0.72).max(core).mul(fade)),
  );
  mesh.renderOrder = truth ? ORDER.body - 1 : ORDER.rock + 7;
  return mesh;
};
