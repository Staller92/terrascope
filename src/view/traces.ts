/* следы руд в породе: ржавчина, малахит, чёрные поры, гранат, кварц, жёлтая корка.
   Рисунок считается кодом, у каждого вида свой. Настоящий след и пустой выглядят одинаково */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, mx_worley_noise_vec2, positionWorld, vec2, vec3 } from 'three/tsl';
import type { Trace } from '../core/clues';
import { keep, material, noise, ORDER, ramp, time, type Node } from './art';
import { inRock, seat, type Column } from './inrock';

const p = positionWorld.xy;
/* вдоль слоя всё вытянуто: так ложатся растворы */
const flat = (k: number): Node => p.mul(vec2(1 / k, 1));
/* шум повторяется через столько метров, сколько написано: берём шире пятна, иначе видна клетка */
/* сеть трещин, заполненных минералом: ломаная, где толще, где тоньше, местами обрывается */
const veins = (size: number, thick: number): Node => {
  const q = p
      .add(
        noise(size * 4.6)
          .rg.sub(0.5)
          .mul(size * 0.7),
      )
      .add(
        noise(size * 1.4)
          .ba.sub(0.5)
          .mul(size * 0.16),
      )
      .div(vec2(size * 1.7, size)),
    f: Node = mx_worley_noise_vec2(q, 1 as unknown as Node),
    wide = noise(size * 5.2, p.add(31))
      .b.sub(0.36)
      .mul(thick * 3.2)
      .max(0);
  return float(1)
    .sub(f.y.sub(f.x).div(wide.add(0.004)))
    .clamp(0, 1);
};
/* зёрна: каждое в своей клетке, размер у всех разный */
const grains = (size: number, big: number): { dot: Node; pick: Node; lit: Node } => {
  const f: Node = mx_worley_noise_vec2(p.div(size), 0.95 as unknown as Node),
    pick = noise(size * 9, p.add(77)).g,
    r = pick.mul(1.5).add(0.1).mul(big);
  return {
    dot: float(1).sub(f.x.div(r)).mul(3).clamp(0, 1),
    lit: float(1)
      .sub(f.x.div(r.mul(0.6)))
      .clamp(0, 1),
    pick,
  };
};
/* редкие искры, вспыхивают по очереди */
const spark = (pick: Node): Node => ramp(0.8, 1, time.mul(0.9).add(pick.mul(43)).sin());
/* шероховатость самой породы: пятно пропитывает её, а не лежит сверху */
const grit = noise(46).r.mul(0.5).add(noise(118).g.mul(0.5)),
  /* пропитка: полосами вдоль слоя */
  soak = noise(330, flat(2.4))
    .r.mul(0.55)
    .add(noise(140, flat(3)).g.mul(0.45));

type Paint = () => { color: Node; cover: Node };
export const PAINTS: Record<string, Paint> = {
  /* ржавые потёки: пропитанные полосы и капли вниз */
  rust: () => {
    const drip = noise(62, vec2(p.x, p.y.mul(0.16))).g,
      wet = ramp(0.36, 0.58, soak.add(drip.sub(0.5).mul(0.3)));
    return {
      color: mix(
        vec3(0.075, 0.014, 0.005),
        vec3(0.4, 0.085, 0.012),
        grit.mul(1.5).sub(0.3).add(drip.mul(0.25)).clamp(0, 1),
      ),
      cover: wet.mul(ramp(0.28, 0.56, grit).mul(0.7).add(0.3)).mul(0.94),
    };
  },
  /* малахит: зелень в трещинах и вокруг них */
  green: () => {
    const v = veins(40, 0.2),
      stain = ramp(0.44, 0.66, soak).mul(ramp(0.34, 0.6, grit));
    return {
      color: mix(vec3(0.008, 0.075, 0.05), vec3(0.03, 0.27, 0.17), v.mul(0.6).add(grit.mul(0.55))),
      cover: v.mul(0.92).max(stain.mul(0.78)),
    };
  },
  /* поры, залитые чёрным */
  seep: () => {
    const g = grains(6, 0.4),
      wet = ramp(0.34, 0.56, soak);
    return {
      color: mix(vec3(0.07, 0.036, 0.016), vec3(0.008, 0.006, 0.007), g.dot),
      cover: g.dot.mul(0.85).max(wet.mul(grit.mul(0.8).add(0.35)).mul(0.86)),
    };
  },
  /* красный гранат и зелёный оливин россыпью */
  pond: () => {
    const g = grains(10, 0.3),
      green = ramp(0.6, 0.63, noise(170, p.add(19)).b);
    return {
      color: mix(vec3(0.13, 0.003, 0.009), vec3(0.045, 0.07, 0.012), green)
        .mul(g.lit.mul(1.9).add(0.5))
        .add(vec3(1, 0.7, 0.62).mul(g.lit.pow(5)).mul(spark(g.pick).mul(0.7).add(0.03))),
      cover: g.dot.mul(ramp(0.3, 0.36, g.pick)),
    };
  },
  /* белые жилы, в них редкая золотая блёстка */
  quartz: () => {
    const v = veins(52, 0.2),
      g = grains(7, 0.3),
      gold = g.dot.mul(ramp(0.54, 0.58, g.pick)).mul(ramp(0.3, 0.8, v));
    return {
      color: mix(
        vec3(0.74, 0.71, 0.66).mul(grit.mul(0.8).add(0.52)),
        vec3(0.86, 0.5, 0.08),
        gold,
      ).add(vec3(1, 0.8, 0.4).mul(gold).mul(spark(g.pick)).mul(0.9)),
      cover: v.mul(1.5).clamp(0, 0.97),
    };
  },
  /* жёлтая корка */
  yellow: () => {
    const crust = ramp(0.42, 0.6, soak).mul(ramp(0.3, 0.52, grit));
    return {
      color: mix(
        vec3(0.17, 0.11, 0.008),
        vec3(0.62, 0.5, 0.03),
        grit.mul(1.4).sub(0.2).clamp(0, 1),
      ),
      cover: crust.mul(0.82).max(veins(38, 0.09).mul(0.8)),
    };
  },
};
const made = new Map<string, THREE.Material>();
const skin = (sign: string) => {
  if (!made.has(sign)) {
    const at: Node = attribute('spot', 'vec2'),
      { color, cover } = PAINTS[sign](),
      /* край рваный и тает: где пропитка слабее, там пятно кончается раньше */
      body = ramp(
        1,
        0.3,
        at.length().add(soak.sub(0.5).mul(1.1)).add(noise(230).b.sub(0.5).mul(0.5)),
      );
    made.set(sign, keep(material(inRock(color), cover.mul(body))));
  }
  return made.get(sign)!;
};
export const buildTraces = (traces: Trace[]) => {
  const group = new THREE.Group(),
    all = traces
      .filter((q) => PAINTS[q.sign])
      .map((q) => {
        const g = new THREE.PlaneGeometry(4.2 * q.r, 1.9 * q.r),
          uv = g.attributes.uv,
          spot = new Float32Array(uv.count * 2);
        for (let i = 0; i < uv.count; i++)
          spot.set([uv.getX(i) * 2 - 1, uv.getY(i) * 2 - 1], i * 2);
        g.setAttribute('spot', new THREE.BufferAttribute(spot, 2));
        const mesh = new THREE.Mesh(g, skin(q.sign));
        mesh.renderOrder = ORDER.truth + 7;
        group.add(mesh);
        return { q, mesh };
      });
  return {
    group,
    settle(at: Column) {
      for (const { q, mesh } of all) {
        const s = seat(at, q);
        mesh.position.set(q.x, -s.y, 0);
        mesh.rotation.z = s.tilt;
      }
    },
    /* след под пальцем */
    at: (x: number, y: number) =>
      all.find(({ q, mesh }) => Math.hypot((q.x - x) / 1.25, -mesh.position.y - y) < q.r)?.q ??
      null,
  };
};
