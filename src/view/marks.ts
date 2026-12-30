/* показания поверх породы. Только то, что пришло из сессии */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import type { Reading, Session } from '../core/types';
import { material, ORDER, type Node } from './art';
import { ribbon } from './ribbon';

const rgb = (hex: string) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};
/* линия с тёмной каймой: видна на любой породе */
const line = (pts: number[][], color: string, strength = 1) => {
  const { geometry } = ribbon(pts, 9),
    d: Node = (attribute('off', 'float') as Node).abs(),
    core = smoothstep(3.4, 1.6, d);
  const m = new THREE.Mesh(
    geometry,
    material(
      mix(vec3(0.004, 0.008, 0.014), rgb(color), core),
      core.max(smoothstep(9, 2.5, d).mul(0.62)).mul(strength),
    ),
  );
  m.renderOrder = ORDER.mark;
  return m;
};

/* электрика: мягкое пятно с изолиниями. Сетка прибора идёт от поверхности вниз */
const field = (s: Session, o: Reading, warm: string, cold: string, hatch: boolean) => {
  const data = new Float32Array(o.v.length * 4);
  for (let i = 0; i < o.v.length; i++) {
    data[i * 4] = Number.isFinite(o.v[i]) ? o.v[i] : 0;
    data[i * 4 + 3] = 1;
  }
  const rows = o.v.length / o.nx,
    half = new Uint16Array(data.length);
  data.forEach((v, i) => (half[i] = THREE.DataUtils.toHalfFloat(v)));
  const t = new THREE.DataTexture(half, o.nx, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const wide = (o.nx - 1) * o.st,
    tall = (rows - 1) * o.st,
    g = new THREE.PlaneGeometry(wide, tall, 80, 1),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    p.setY(i, p.getY(i) - tall / 2 - s.ground(p.getX(i) + o.gx + wide / 2));
  const at = vec2(uv().x, uv().y.oneMinus());
  const v: Node = (
      texture(t, at.mul(vec2(1 - 1 / o.nx, 1 - 1 / rows)).add(vec2(0.5 / o.nx, 0.5 / rows))) as Node
    ).r,
    a = v.abs();
  const ring = a.mul(5).fract().sub(0.5).abs().sub(0.5).abs().div(a.mul(5).fwidth().max(0.001)),
    contour = smoothstep(1.6, 0.5, ring).mul(smoothstep(0.16, 0.22, a));
  const stripes = hatch
    ? smoothstep(0.38, 0.5, at.x.mul(wide).add(at.y.mul(tall)).div(13).fract().sub(0.5).abs())
        .mul(0.75)
        .add(0.4)
    : float(1);
  const color = mix(rgb(cold), rgb(warm), smoothstep(-0.02, 0.02, v));
  const m = new THREE.Mesh(
    g,
    material(
      color.mul(contour.mul(0.5).add(1)),
      smoothstep(0.14, 0.62, a).mul(0.66).mul(stripes).max(contour.mul(0.85)),
    ),
  );
  m.position.x = o.gx + wide / 2;
  m.renderOrder = ORDER.field + (hatch ? 1 : 0);
  return m;
};
/* во сколько метров высоты над землёй превращается единица показания */
const SCALE: Partial<Record<string, number>> = { mag: 0.6, grav: 300, soil: 22, rad: 22 };
const TONE: Partial<Record<string, string>> = {
  mag: '#ffd9a0',
  grav: '#dfe9ff',
  soil: '#b9f08a',
  rad: '#fff27a',
};

export const buildReading = (s: Session, o: Reading) => {
  const group = new THREE.Group();
  const zero = o.id === 'soil' || o.id === 'rad' ? 1 : 0;
  if (SCALE[o.id])
    group.add(
      line(
        o.pts.map((p: number[]) => [p[0], s.ground(p[0]) - 60 - (p[1] - zero) * SCALE[o.id]!]),
        TONE[o.id]!,
      ),
    );
  if (o.id === 'cur') group.add(field(s, o, '#38d6ff', '#ff7a2c', false));
  if (o.id === 'ip') group.add(field(s, o, '#ff6fdc', '#ff6fdc', true));
  if (o.id === 'snd')
    for (const l of o.lines) if (l.s > 0.25) group.add(line(l.p, '#f4f8ff', 0.45 + 0.55 * l.s));
  if (o.id === 'log' && o.min) {
    const m = new THREE.Mesh(new THREE.RingGeometry(10, 15, 32), material(rgb('#a9c7ff')));
    m.position.set(o.min[0], -o.min[1], 0);
    m.renderOrder = ORDER.mark;
    group.add(m);
  }
  return group;
};
