/* стая вдалеке: несколько галочек летят над лесом и машут крыльями. Жизнь в кадре, правил не касается */
import * as THREE from 'three/webgpu';
import { attribute, float, uniform, uv, vec3 } from 'three/tsl';
import { keep, material, ORDER, ramp, time, type Node } from './art';

const FLOCK = [
  { x: 0, y: 0, k: 1 },
  { x: -34, y: 9, k: 0.86 },
  { x: -39, y: -15, k: 0.92 },
  { x: -73, y: 18, k: 0.8 },
  { x: -81, y: -27, k: 0.84 },
  { x: -124, y: 24, k: 0.74 },
];
/* стаю вспугнули: буровая заревела или ударила сейсмика. Птицы взмывают и машут чаще, потом успокаиваются */
const fright: Node = uniform(0);
let scared = 0;
export const scare = (v = 1) => (scared = Math.max(scared, v));
const SIZE = 15,
  SPEED = 21;
let made: THREE.Material | undefined;
const wing = () => {
  const beat: Node = attribute('beat', 'float'),
    q = uv().sub(0.5).mul(2),
    /* взмах: крыло то выше, то ниже, у каждой птицы в своё время */
    flap = time.mul(7.5).add(fright).add(beat).sin().mul(0.42).add(0.16),
    a = q.x.abs(),
    line = q.y.sub(flap.mul(a.pow(0.8))).add(a.mul(a).mul(0.22)),
    thick = float(0.13).mul(a.oneMinus()).add(0.035);
  return material(
    vec3(0.09, 0.1, 0.12),
    ramp(1.5, 0.6, line.abs().div(thick))
      .mul(ramp(1, 0.86, a))
      .mul(0.8),
  );
};
export const buildBirds = (width: number, zero: number) => {
  const p: number[] = [],
    uvs: number[] = [],
    beat: number[] = [],
    idx: number[] = [];
  FLOCK.forEach((b, i) => {
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      p.push(b.x + (u - 0.5) * SIZE * b.k, b.y + (v - 0.5) * SIZE * b.k, 0);
      uvs.push(u, v);
      beat.push(i * 1.9);
    }
    idx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 2, 4 * i + 1, 4 * i + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('beat', new THREE.Float32BufferAttribute(beat, 1));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, (made ??= keep(wing())));
  mesh.renderOrder = ORDER.mid + 2;
  mesh.frustumCulled = false;
  const lap = width + 900;
  let was = time.value,
    up = 0,
    dash = 0;
  return {
    mesh,
    fly() {
      const t = time.value,
        dt = Math.min(0.1, Math.max(0, t - was));
      was = t;
      scared = Math.max(0, scared - dt / 7);
      up += (scared * 62 - up) * Math.min(1, dt * 0.9);
      dash += scared * 46 * dt;
      fright.value += scared * 9 * dt;
      mesh.position.set(
        ((t * SPEED + dash + width * 0.62) % lap) - 300,
        zero + 205 + up + 16 * Math.sin(t * 0.13) + 5 * Math.sin(t * 0.7),
        0,
      );
    },
  };
};
