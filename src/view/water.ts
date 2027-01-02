/* вода в долине живая: водопад падает, река блестит, по озеру идёт рябь. Сам пейзаж под замком и не меняется:
   движение лежит поверх него по маске, снятой с той же картинки (art/blender/water.py) */
import * as THREE from 'three/webgpu';
import { float, mix, positionLocal, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { keep, material, noise, ORDER, picture, ramp, time, type Node } from './art';

/* слой «лес и река» из src/view/land.ts: его размеры, место над землёй и доля движения */
const LAYER = { wide: 4000, low: -40, high: 260, move: 0.45, px: 4096, py: 307 };
/* где на слое вода: прямоугольник в точках картинки */
const AREA = {
  fall: [1046, 78, 1116, 196],
  river: [1900, 88, 2236, 206],
  lake: [2660, 158, 3424, 198],
} as const;
let mask: THREE.Texture;
export const loadWater = async () => {
  mask = await picture('water/mask', 'none', false);
};
const x = (px: number) => (px / LAYER.px - 0.5) * LAYER.wide,
  y = (py: number) => LAYER.high - (py / LAYER.py) * (LAYER.high - LAYER.low);

const skins = new Map<string, THREE.Material>();
const plane = (
  id: string,
  [a, b, c, d]: readonly number[],
  make: (wet: Node, p: Node) => Node,
  glow = true,
) => {
  const g = new THREE.PlaneGeometry(x(c) - x(a), y(b) - y(d)).translate(
      (x(a) + x(c)) / 2,
      (y(b) + y(d)) / 2,
      0,
    ),
    p: Node = (positionLocal as Node).xy,
    at = vec2(
      p.x.div(LAYER.wide).add(0.5),
      float(LAYER.high)
        .sub(p.y)
        .div(LAYER.high - LAYER.low),
    );
  if (!skins.has(id)) {
    const v = make(texture(mask, at), p),
      m = keep(material(v.rgb, v.a));
    if (glow) m.blending = THREE.AdditiveBlending;
    skins.set(id, m);
  }
  const mesh = new THREE.Mesh(g, skins.get(id)!);
  mesh.renderOrder = ORDER.mid + 0.5;
  return mesh;
};
const made = () => [
  /* струи падают: светлые и тёмные пряди, быстрее к низу */
  plane(
    'fall',
    AREA.fall,
    (wet, p) => {
      const t = time.mul(74),
        a = noise(38, vec2(p.x.mul(2.6), p.y.mul(0.55).add(t))).r,
        b = noise(17, vec2(p.x.mul(1.5).add(5), p.y.mul(0.4).add(t.mul(0.8)))).b,
        v = a.mul(0.6).add(b.mul(0.4));
      return vec4(
        mix(vec3(0.3, 0.37, 0.42), vec3(1, 0.98, 0.94), ramp(0.4, 0.62, v)),
        wet.r.mul(ramp(0.08, 0.2, v.sub(0.5).abs()).mul(0.6).add(0.28)),
      );
    },
    false,
  ),
  /* водяная пыль у подножия поднимается и тает */
  plane(
    'mist',
    [1006, 128, 1136, 200],
    (_, p) => {
      const q: Node = uv().sub(vec2(0.5, 0.22)).mul(vec2(2, 1.5)),
        puff = noise(70, p.mul(vec2(1, 1.3)).sub(vec2(time.mul(5), time.mul(13)))).r,
        fine = noise(30, p.sub(vec2(time.mul(-4), time.mul(19)))).g;
      return vec4(
        vec3(1, 0.93, 0.84),
        ramp(0.92, 0.1, q.length())
          .mul(ramp(0.38, 0.78, puff.mul(0.65).add(fine.mul(0.35))))
          .mul(0.5),
      );
    },
    false,
  ),
  /* река: блики бегут по течению к игроку и мерцают */
  plane('river', AREA.river, (wet, p) => {
    const run = noise(34, vec2(p.x.mul(0.5).add(time.mul(5)), p.y.mul(2.3).add(time.mul(3)))).r,
      wink = noise(9, vec2(p.x.mul(0.7).sub(time.mul(2.1)), p.y.mul(1.7).add(time.mul(1.3)))).b,
      spark = ramp(0.56, 0.76, run.mul(0.5).add(wink.mul(0.5)));
    return vec4(vec3(1, 0.88, 0.7), wet.g.mul(spark.mul(0.46).add(ramp(0.5, 0.7, run).mul(0.12))));
  }),
  /* озеро: длинная медленная рябь и редкие искры */
  plane('lake', AREA.lake, (wet, p) => {
    const wave = noise(64, vec2(p.x.mul(0.42).add(time.mul(2.4)), p.y.mul(5))).g,
      wink = noise(13, vec2(p.x.mul(0.6).sub(time.mul(1.4)), p.y.mul(3.2).add(time.mul(0.6)))).b;
    return vec4(
      vec3(0.86, 0.93, 1),
      wet.b.mul(
        ramp(0.38, 0.8, wave)
          .mul(0.17)
          .add(ramp(0.6, 0.72, wink).mul(0.3)),
      ),
    );
  }),
];
export const buildWater = (ground: (x: number) => number, width: number) => {
  const group = new THREE.Group();
  /* слой леса стоит на самой низкой точке участка: так же считает src/view/land.ts */
  let lowest = -1e9;
  for (let q = 0; q <= width; q += 20) lowest = Math.max(lowest, ground(q));
  group.add(...made());
  group.position.y = -lowest;
  return {
    group,
    /* едет вместе со слоем леса */
    follow(center: number, lean = 0) {
      group.position.x = width / 2 + (center - width / 2 - lean) * (1 - LAYER.move);
    },
  };
};
