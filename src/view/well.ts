/* скважина: борозда, стальная труба, долото и вышка наверху */
import * as THREE from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { Hole } from '../core/types';
import { edge, lamp, material, noise, ORDER, picture, type Node } from './art';
import { ribbon } from './ribbon';

/* как снято в art/blender/rig.py: метры кадра, устье и земля в нём */
const RIG = { wide: 440, tall: 360, left: 240, low: 24 };
let rigArt: THREE.Texture;
export const loadRig = async () => {
  rigArt = await picture('rig/rig');
};
export const buildRig = (x: number, ground: number) => {
  const t: Node = texture(rigArt, vec2(uv().x, uv().y.oneMinus()));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(RIG.wide, RIG.tall), material(t.rgb, t.a));
  m.position.set(x + RIG.wide / 2 - RIG.left, -ground + RIG.tall / 2 - RIG.low, 0);
  m.renderOrder = ORDER.rig;
  return m;
};

const BIT = 24;
/* труба растёт до отметки grown. Старые скважины тусклые */
export const buildPipe = (h: Hole) => {
  const { geometry } = ribbon(h.pts, 20);
  const grown: Node = uniform(h.s),
    fresh: Node = uniform(1);
  const s: Node = attribute('along', 'float'),
    off: Node = attribute('off', 'float'),
    side: Node = attribute('side', 'vec2');
  const left = grown.sub(s),
    joint = step(0.9, s.div(46).fract()),
    collar = step(s, 330).mul(1.6).add(step(s, 110).mul(1.8));
  const bit = step(left, BIT),
    cone = mix(float(5), float(10.5), smoothstep(0, 7, left)).mul(smoothstep(-0.1, 1.5, left));
  const radius = mix(collar.add(4.6).add(joint.mul(1.5)), cone, bit),
    q = off.div(radius).clamp(-1, 1);
  /* круглая сталь: свет слева сверху, блик и отражённый низ */
  const n = vec3(side.mul(q), q.mul(q).oneMinus().max(0).sqrt()),
    sun = n.dot(vec3(-0.62, 0.5, 0.6)).max(0),
    glint = n
      .dot(vec3(-0.36, 0.3, 0.88))
      .max(0)
      .pow(28);
  const steel = mix(vec3(0.34, 0.32, 0.29), vec3(0.11, 0.075, 0.055), joint),
    teeth = step(0.5, s.add(off.mul(0.9)).div(5).fract());
  const base = mix(steel, mix(vec3(0.5, 0.27, 0.05), vec3(0.2, 0.1, 0.02), teeth), bit);
  const metal = base
    .mul(sun.mul(1.5).add(0.16))
    .mul(noise(60).g.mul(0.5).add(0.75))
    .add(vec3(1, 0.86, 0.68).mul(glint).mul(joint.mul(0.6).oneMinus()).mul(0.75))
    .mul(mix(float(0.55), float(1), fresh))
    .add(vec3(1, 0.5, 0.16).mul(bit).mul(lamp.power).mul(0.35));
  const body = edge(radius.sub(off.abs())),
    groove = smoothstep(19, 5, off.abs().add(noise(40).r.sub(0.5).mul(7))).mul(0.78);
  const there = step(0, left);
  const mesh = new THREE.Mesh(
    geometry,
    material(mix(vec3(0.012, 0.008, 0.006), metal, body), mix(groove, float(1), body).mul(there)),
  );
  mesh.renderOrder = ORDER.well;
  return { mesh, grown, fresh };
};

/* точка трубы на заданной длине */
export const pointAt = (pts: number[][], s: number) => {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1],
      [bx, by] = pts[i],
      d = Math.hypot(bx - ax, by - ay);
    if (s <= d || i === pts.length - 1) {
      const t = Math.min(1, s / (d || 1));
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
    }
    s -= d;
  }
  return { x: pts[0][0], y: pts[0][1] };
};
