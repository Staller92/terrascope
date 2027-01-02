/* руды, вода, пустоты и разломы. Рисуются только из reveal(): до конца задачи их здесь нет.
   Край совпадает с правилами: неровность не больше 5 % */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, positionWorld, texture, vec2, vec3 } from 'three/tsl';
import type { Body, World } from '../core/types';
import { edge, keep, material, noise, opened, ORDER, picture, time, type Node, ramp } from './art';
import { ribbon } from './ribbon';

const SOLID = ['copper', 'iron', 'gold', 'oil', 'diamond', 'uranium', 'graphite', 'thor', 'hard'];
/* во сколько раз кварцевая жила шире самого золота */
const VEIN = 2.7;
const art = new Map<string, THREE.Texture>();
export const loadBodies = async () => {
  const cave = await picture('rock/basalt', 'both');
  art.set('cave', cave);
  /* руда не дошла: в развязке будет тёмный камень вместо неё, но игра дойдёт до конца */
  await Promise.all(
    SOLID.map(async (id) =>
      art.set(id, await picture(`ore/${id}`, 'both').catch(() => art.get(id) ?? cave)),
    ),
  );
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
    halo: Node = ramp(1.2, 1, r).mul(0.5);
  if (type === 'water') {
    /* как в утверждённом образце: бирюзовая линза с гладью, под ней мокрые потёки. Воздуха над водой почти нет */
    const level = d.y.add(half.mul(0.62)).add(time.mul(0.8).add(p.x.div(17)).sin().mul(0.4)),
      deep = level.div(half.mul(1.5)).clamp(0, 1),
      flow = ramp(0.52, 0.74, noise(70, p.mul(vec2(1, 4)).add(vec2(time.mul(3), 0))).r);
    const water = mix(vec3(0.06, 0.4, 0.46), vec3(0.004, 0.05, 0.085), deep.pow(0.55))
      .mul(wall(1.7).mul(0.7).add(0.72))
      .add(vec3(0.03, 0.09, 0.1).mul(flow).mul(deep.oneMinus()));
    const shine = ramp(2.4, 0.4, level.sub(1).abs()).mul(edge(level));
    color = mix(wall(1.6).mul(0.1), water, edge(level)).add(vec3(0.45, 0.78, 0.8).mul(shine));
    /* потёки: тёмные мокрые полосы разной длины, к краям линзы реже */
    const run = noise(21, vec2(p.x, p.y.mul(0.05))).g,
      reach = noise(60, vec2(p.x, 7)).r.mul(3).add(1.1),
      wet = ramp(0.42, 0.62, run)
        .mul(reach.sub(d.y.div(half).sub(0.4)).div(reach.mul(0.65)).clamp(0, 1))
        .mul(edge(d.y))
        .mul(ramp(0.95, 0.6, d.x.div(shape.z).abs()));
    outside = vec3(0.012, 0.035, 0.045);
    halo = ramp(1.5, 1, r).mul(0.5).max(wet.mul(0.6));
  } else if (type === 'void') {
    const low = ramp(-0.5, 1, d.y.div(half)),
      rim = ramp(0.86, 0.99, rise).mul(low).mul(0.22);
    color = wall(1.8)
      .mul(low.mul(0.42).add(0.05))
      .mul(ramp(1.02, 0.7, dip));
    color = color.add(vec3(0.95, 0.72, 0.48).mul(rim));
  } else {
    /* базальт одинаковый везде: и в основании, и плитой среди пластов. Мельче и темнее, чтобы плита читалась */
    const raw = (
        type === 'hard'
          ? wall(2.1).mul(0.62)
          : (
              texture(
                art.get(type) ?? art.get('hard')!,
                p.mul(vec2(1, -1)).div(vec2(256, 128)),
              ) as Node
            ).rgb
      ) as Node,
      tint = type === 'hard' ? vec3(0.86, 0.92, 1.08) : vec3(1, 1, 1);
    const ore: Node = raw.mul(tint);
    const sun = ramp(0.78, 1.02, dip.mul(-1).add(rise).add(0.85)).mul(ramp(0.6, 1, r));
    color = ore.mul(mix(float(0.62), float(1.12), ramp(1, 0.6, r))).add(
      ore
        .mul(vec3(1, 0.85, 0.62))
        .mul(sun)
        .mul(0.8),
    );
    /* найденная руда дышит светом */
    const pulse = time.mul(1.6).sin().mul(0.1).add(0.5);
    color = color.mul(aim.mul(pulse).add(1));
    /* вокруг тела порода пропитана тем же цветом */
    const stain = ramp(1.5, 1, r.add(noise(44).b.sub(0.5).mul(0.9)));
    outside = mix(outside, ore.mul(0.55), stain.mul(0.8));
    halo = halo.max(stain.mul(0.62));
    if (type === 'gold') {
      /* жила тоньше трубы, поэтому видно всю: золото лежит в полосе молочного кварца вдоль трещины */
      const q = vec2(d.dot(shape.xy), d.dot(vec2(shape.y.negate(), shape.x))),
        vein = q
          .div(vec2(shape.z.mul(1.18), half.mul(VEIN)))
          .length()
          .add(noise(40).g.sub(0.5).mul(0.55)),
        milk = ramp(1, 0.72, vein),
        streak = ramp(0.6, 0.72, noise(26, p.mul(vec2(1, 1.7))).b);
      const quartz = mix(vec3(0.62, 0.56, 0.47), vec3(0.92, 0.88, 0.8), noise(34).r).mul(
        wall(3).dot(vec3(0.6)).add(0.62),
      );
      outside = mix(outside, mix(quartz, vec3(1, 0.62, 0.14), streak.mul(0.85)), milk);
      halo = halo.max(milk.mul(0.96));
    }
  }
  return material(mix(outside, color, inside), mix(halo, float(1), inside).mul(opened()));
};
const skins = new Map<string, THREE.Material>();
const skin = (type: string) => {
  if (!skins.has(type)) skins.set(type, keep(makeSkin(type)));
  return skins.get(type)!;
};

const buildBody = (b: Body, target: boolean) => {
  const thick = b.b * (b.type === 'gold' ? VEIN : b.type === 'water' ? 4.4 : 1.7);
  const c = Math.cos(b.t),
    s = Math.sin(b.t),
    w = Math.hypot(1.7 * b.a * c, thick * s),
    h = Math.hypot(1.7 * b.a * s, thick * c),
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
  /* найденная руда поверх долота: труба входит в неё, а не закрывает */
  m.renderOrder = target ? ORDER.well + 5 : ORDER.body;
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
  /* не проволока, а зона дробления: щебень разной ширины, а сама трещина тонкая и местами закрыта */
  const m = off.add(noise(150).b.sub(0.5).mul(26)).abs(),
    wide = noise(210).r.mul(9).add(5),
    zone: Node = wide
      .sub(m.add(noise(22).g.sub(0.5).mul(9)))
      .div(6)
      .add(0.5)
      .clamp(0, 1),
    /* сама трещина чёрная и то шире, то уже, как в образце */
    seam: Node = noise(95)
      .b.mul(6.5)
      .sub(0.4)
      .sub(off.add(noise(120).b.sub(0.5).mul(22)).add(noise(34).r.sub(0.5).mul(7)).abs())
      .div(1.6)
      .clamp(0, 1),
    shade = ramp(24, 6, m).mul(0.4);
  const q = positionWorld.xy,
    chips = (texture(art.get('cave')!, q.mul(vec2(1, -1)).div(vec2(420, 210))) as Node).rgb,
    rubble = chips.mul(vec3(1.25, 0.98, 0.74));
  const fade = truth ? opened() : ramp(130, 45, along);
  const mesh = new THREE.Mesh(
    geometry,
    material(
      mix(mix(vec3(0.012, 0.009, 0.008), rubble, zone), vec3(0.006), seam),
      zone.mul(0.78).max(shade).max(seam).mul(fade),
    ),
  );
  mesh.renderOrder = truth ? ORDER.body - 1 : ORDER.rock + 7;
  return mesh;
};
