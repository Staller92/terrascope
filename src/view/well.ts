/* скважина: борозда, стальная труба, долото и вышка наверху */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, step, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import type { Hole } from '../core/types';
import { edge, material, noise, ORDER, picture, time, type Node, ramp } from './art';
import { skin } from '../skins/skin';
import { ribbon } from './ribbon';

let rigArt: THREE.Texture;
export const loadRig = async () => {
  rigArt = await picture(skin().rig.pic);
};
export const buildRig = (x: number, ground: number) => {
  const RIG = skin().rig,
    t: Node = texture(rigArt, vec2(uv().x, uv().y.oneMinus()));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(RIG.wide, RIG.tall), material(t.rgb, t.a));
  m.position.set(x + RIG.wide / 2 - RIG.left, -ground + RIG.tall / 2 - RIG.low, 0);
  m.renderOrder = ORDER.rig;
  return m;
};

/* ствол: вырубленная в породе дыра шире долота, с рваными стенками и круглым дном, а в ней стальная труба.
   Раствор выносит шлам вверх между трубой и стенкой, он цвета той породы, которую сейчас грызут.
   Растёт до отметки grown. Старые скважины тусклые и сухие. Долото рисует src/view/bore/bit.ts */
const HOLE = 21,
  SIDE = 36,
  /* на сколько дно ниже отметки: там стоит долото */
  DEEP = 13;
/* s: до какой отметки. Без неё труба идёт до конца */
export const buildPipe = (h: Pick<Hole, 'pts'> & { s?: number }) => {
  const { geometry, length } = ribbon(h.pts, SIDE);
  const grown: Node = uniform(h.s ?? length),
    fresh: Node = uniform(1),
    flood: Node = uniform(0),
    /* шлам: цвет породы под долотом, сколько его и как далеко он уже уехал */
    mud: Node = uniform(new THREE.Color('#8a6a48')),
    load: Node = uniform(0),
    run: Node = uniform(0);
  const s: Node = attribute('along', 'float'),
    off: Node = attribute('off', 'float'),
    side: Node = attribute('side', 'vec2');
  const left = grown.sub(s),
    joint = step(0.9, s.div(46).fract()),
    collar = step(s, 330).mul(1.6).add(step(s, 110).mul(1.8));
  const radius = collar.add(6.2).add(joint.mul(1.7)),
    q = off.div(radius).clamp(-1, 1);
  /* круглая сталь: свет слева сверху, блик и отражённый низ */
  const n = vec3(side.mul(q), q.mul(q).oneMinus().max(0).sqrt()),
    sun = n.dot(vec3(-0.62, 0.5, 0.6)).max(0),
    glint = n
      .dot(vec3(-0.36, 0.3, 0.88))
      .max(0)
      .pow(28);
  const steel = mix(vec3(0.34, 0.32, 0.29), vec3(0.11, 0.075, 0.055), joint);
  const metal = steel
    .mul(sun.mul(1.5).add(0.16))
    .mul(noise(60).g.mul(0.5).add(0.75))
    .add(vec3(1, 0.86, 0.68).mul(glint).mul(joint.mul(0.6).oneMinus()).mul(0.75))
    .mul(mix(float(0.55), float(1), fresh));
  const body = edge(radius.sub(off.abs())).mul(step(0, left));
  /* край дыры: до дна ровная труба, у дна круглый забой. Сколы крупные и мелкие */
  const below = left.add(DEEP - HOLE).min(0),
    far = off.mul(off).add(below.mul(below)).sqrt(),
    chip = noise(74).r.sub(0.5).mul(6).add(noise(19).b.sub(0.5).mul(3.4)),
    wall = far.sub(HOLE).add(chip),
    open = edge(wall.negate());
  /* внутри темно, но видно, что стенка круглая: правая ловит свет, левая в тени */
  const turn = off.div(HOLE).clamp(-1, 1),
    grain = noise(24),
    rough = grain.g.mul(0.65).add(grain.r.mul(0.35)),
    near = left.max(0).div(-150).exp(),
    inner = vec3(0.016, 0.011, 0.008)
      .add(
        mud
          .mul(rough)
          .mul(ramp(0, 1, turn).pow(1.6))
          .mul(0.42),
      )
      .add(
        mud
          .mul(rough)
          .mul(ramp(-4, 0, wall))
          .mul(0.3)
          .mul(near.mul(fresh)),
      );
  /* крошка едет вверх: крупная реже, мелкая гуще, у самого дна гуще всего */
  const lift = s.add(run),
    lane = off.add(lift.mul(0.043).sin().mul(1.8)),
    big = ramp(0.63, 0.69, noise(27, vec2(lane.mul(1.7).add(3), lift.mul(0.8))).r),
    fine = ramp(0.6, 0.68, noise(12, vec2(lane.mul(1.25).add(7), lift.mul(0.62))).b),
    grit = big
      .max(fine.mul(0.75))
      .mul(near.mul(0.8).add(left.max(0).div(-620).exp().mul(0.3)))
      .mul(load);
  /* муть между крошками: у дна густая, выше светлеет до темноты */
  const murk = inner.add(mud.mul(near.mul(load).mul(0.03))),
    slurry = mix(murk, mud.mul(rough.mul(0.7).add(0.2)), grit);
  const wet = ramp(0, 26, flood.sub(left)).mul(step(0.5, flood)),
    wave = noise(60, vec2(off.mul(3), s.add(time.mul(26)))).r,
    water = vec3(0.03, 0.2, 0.3).add(vec3(0.12, 0.42, 0.52).mul(ramp(0.48, 0.8, wave)));
  /* вокруг дыры порода в тени, а кромка скола справа снизу светлая */
  const shade = ramp(11, 0, wall).pow(1.5).mul(0.62),
    lip = ramp(2.2, 0.2, wall)
      .mul(ramp(0.1, 1, turn))
      .mul(open.oneMinus())
      .mul(0.3),
    mesh = new THREE.Mesh(
      geometry,
      material(
        mix(
          mix(
            mix(vec3(0.02, 0.013, 0.01), vec3(1, 0.86, 0.66), lip),
            mix(slurry, water, wet),
            open,
          ),
          metal,
          body,
        ),
        mix(mix(shade, float(0.96), open), float(1), body).mul(step(-(DEEP + 16), left)),
      ),
    );
  mesh.renderOrder = ORDER.well;
  return { mesh, grown, fresh, flood, mud, load, run };
};
