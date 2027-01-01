/* пейзаж слоями. Чем дальше слой, тем медленнее он едет при прокрутке: отсюда глубина */
import * as THREE from 'three/webgpu';
import { mix, positionWorld, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { buildBirds } from './birds';
import { keep, material, noise, ORDER, picture, time, type Node, ramp } from './art';

const WIDE = 4000;
/* файл, метры ниже и выше линии земли (как в art/blender/valley.py), доля движения, порядок */
const LAYERS = [
  { id: 'sky', low: 0, high: 520, move: 0.03, order: ORDER.sky },
  { id: 'clouds', low: 0, high: 520, move: 0.06, order: ORDER.sky + 1 },
  { id: 'far', low: -20, high: 440, move: 0.12, order: ORDER.far },
  { id: 'mid', low: -40, high: 260, move: 0.45, order: ORDER.mid },
  { id: 'near', low: -30, high: 190, move: 1, order: ORDER.near },
  { id: 'edge', low: -16, high: 24, move: 1, order: ORDER.grass },
] as const;
const art = new Map<string, THREE.Texture>();
export const loadLand = async () => {
  await Promise.all(
    LAYERS.map(async (l) =>
      art.set(l.id, await picture(`land/${l.id}`, l.id === 'clouds' ? 'x' : 'none')),
    ),
  );
};

/* полоса на всю карту. Ближние слои повторяют рельеф участка */
const strip = (low: number, high: number, ground: (x: number) => number, n: number) => {
  const g = new THREE.PlaneGeometry(WIDE, high - low, n, 1),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (high + low) / 2 - ground(p.getX(i)));
  return g;
};

/* живой туман: полосы плывут с разной скоростью */
const FOGS = [
  { id: 'fog-far', low: 60, high: 210, move: 0.3, order: ORDER.far + 1, speed: 9, power: 0.55 },
  { id: 'fog-mid', low: 18, high: 110, move: 0.7, order: ORDER.mid + 1, speed: 15, power: 0.34 },
];
const middle: Node = uniform(0);
/* солнце стоит за левым краем экрана: слева всё теплее */
const warm = (): Node => ramp(0.15, -1.32, positionWorld.x.sub(middle).div(1300));

/* тени облаков идут по лесу и лугу: земля не стоит на месте, даже когда игрок думает */
const passing = (): Node => {
  const p = positionWorld.xy.mul(vec2(1, 2.6)).sub(vec2(time.mul(26), 0));
  return ramp(0.36, 0.66, noise(1900, p).r.mul(0.75).add(noise(620, p).b.mul(0.25)))
    .mul(0.46)
    .add(0.68);
};
/* верхушки качает ветром, корни стоят */
const wind = (): Node =>
  time
    .mul(1.7)
    .add(positionWorld.x.mul(0.021))
    .sin()
    .add(time.mul(2.9).add(positionWorld.x.mul(0.057)).sin().mul(0.45))
    .mul(0.00032)
    .mul(ramp(0.12, 0.8, uv().y));

const layerSkin = (id: string) => {
  const map = art.get(id)!,
    leafy = id === 'near' || id === 'mid',
    at = vec2(leafy ? uv().x.add(wind()) : uv().x, uv().y.oneMinus());
  if (id === 'clouds') {
    const t: Node = texture(map, vec2(at.x.mul(WIDE / 5000).add(time.mul(0.0009)), at.y));
    return material(t.rgb.mul(mix(vec3(1), vec3(1.12, 0.84, 0.56), warm())), t.a);
  }
  const t: Node = texture(map, at);
  /* мелкая рябь прячет полосы на плавном небе */
  return id === 'sky'
    ? material(t.rgb.add(noise(37).a.sub(0.5).mul(0.012)))
    : material(leafy || id === 'edge' ? t.rgb.mul(passing()) : t.rgb, t.a);
};
const fogSkin = (f: (typeof FOGS)[number]) => {
  const p = positionWorld.xy.mul(vec2(1, 3.4)).sub(vec2(time.mul(f.speed), 0)),
    slow = noise(1500, p).r.mul(0.6),
    fine = noise(520, p.add(vec2(time.mul(4), 90))).g.mul(0.4),
    band = ramp(0, 0.35, uv().y).mul(ramp(1, 0.4, uv().y));
  return material(
    mix(vec3(0.6, 0.67, 0.76), vec3(1, 0.74, 0.46), warm()),
    ramp(0.42, 0.78, slow.add(fine)).mul(band).mul(f.power),
  );
};
const skins = new Map<string, THREE.Material>();
const skin = (id: string, make: () => THREE.Material) => {
  if (!skins.has(id)) skins.set(id, keep(make()));
  return skins.get(id)!;
};

export const buildLand = (ground: (x: number) => number, width: number) => {
  const group = new THREE.Group(),
    slow: { mesh: THREE.Object3D; move: number }[] = [];
  let lowest = -1e9;
  for (let x = 0; x <= width; x += 20) lowest = Math.max(lowest, ground(x));
  const flat = () => lowest,
    /* ближние слои стоят посередине участка: берём высоту под каждой точкой, за краем карты она та же */
    under = (x: number) => ground(Math.min(width, Math.max(0, x + width / 2)));
  const add = (
    l: { id: string; low: number; high: number; move: number; order: number },
    m: THREE.Material,
  ) => {
    const near = l.move === 1,
      mesh = new THREE.Mesh(strip(l.low, l.high, near ? under : flat, near ? 400 : 1), m);
    mesh.renderOrder = l.order;
    slow.push({ mesh, move: l.move });
    group.add(mesh);
  };
  for (const l of LAYERS)
    add(
      l,
      skin(l.id, () => layerSkin(l.id)),
    );
  for (const f of FOGS)
    add(
      f,
      skin(f.id, () => fogSkin(f)),
    );
  const birds = buildBirds(width, -lowest);
  group.add(birds.mesh);
  /* lean: куда смотрит прицел. Дали чуть сдвигаются навстречу, и плоская картинка становится глубокой */
  const follow = (center: number, lean = 0) => {
    middle.value = center;
    for (const { mesh, move } of slow)
      mesh.position.x = width / 2 + (center - width / 2 - lean) * (1 - move);
    birds.fly();
  };
  follow(width / 2);
  return { group, follow };
};
