/* что остаётся на земле после съёмки. Только то, что пришло из сессии.
   shown идёт от 0 до 1, пока прибор работает: след проявляется вместе со сценой */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, positionWorld, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import type { Reading, Session, ToolId } from '../core/types';
import { skin } from '../skins/skin';
import { material, noise, ORDER, ramp, time, type Node } from './art';
import { ribbon } from './ribbon';
import { ELEMENTS } from './survey/gamma';
import { soilStep } from './survey/soil';

const rgb = (hex: string) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};
const put = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return mesh;
};
export interface Layer {
  group: THREE.Group;
  show: (p: number) => void;
}

/* геохимия: пузырьки с почвой над точками. Цвет и размер это во сколько раз следов больше обычного */
const HOT = ['#9fb08a', '#dfe65a', '#ffb636', '#ff5f36'];
const vials = (s: Session, o: Reading): Layer => {
  const n = o.pts.length,
    q: Node = uv().sub(0.5).mul(2),
    r = q.length(),
    tone: Node = attribute('tone', 'vec3'),
    shine = ramp(0.34, 0.1, q.sub(vec2(-0.3, 0.34)).length()),
    ball = ramp(0.8, 0.74, r),
    g = new THREE.PlaneGeometry(34, 34);
  const color = mix(
    vec3(0.012, 0.012, 0.01),
    tone.mul(ramp(1.1, -0.5, r).mul(0.75).add(0.35)).add(shine.mul(0.7)),
    ball,
  );
  const mesh = new THREE.InstancedMesh(g, material(color, ramp(1, 0.93, r)), n);
  g.setAttribute(
    'tone',
    new THREE.InstancedBufferAttribute(
      new Float32Array(
        o.pts.flatMap((p: number[]) => {
          const c = new THREE.Color(HOT[p[1] < 1.6 ? 0 : p[1] < 2.6 ? 1 : p[1] < 4.5 ? 2 : 3]);
          return [c.r, c.g, c.b];
        }),
      ),
      3,
    ),
  );
  mesh.renderOrder = ORDER.rig - 2;
  mesh.frustumCulled = false;
  const t = new THREE.Matrix4(),
    group = new THREE.Group();
  group.add(mesh);
  return {
    group,
    show(p) {
      const u = p >= 1 ? 1e3 : soilStep(p, n);
      o.pts.forEach(([x, v]: number[], i: number) => {
        const k = Math.min(1, Math.max(0, (u - i - 0.72) * 4)),
          size =
            (0.55 + 0.62 * Math.min(1, Math.max(0, (v - 1) / 4))) *
            k *
            (1 + 0.5 * Math.sin(k * Math.PI));
        t.makeScale(size || 0.001, size || 0.001, 1).setPosition(x, -s.ground(x) + 13, 0);
        mesh.setMatrixAt(i, t);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
};

/* радиометрия: полоса на земле светится тем элементом, которого больше обычного */
const strip = (s: Session, o: Reading): Layer => {
  const pts = o.pts.map((p: number[]) => [p[0], s.ground(p[0]) + 3]),
    { geometry } = ribbon(pts, 26),
    tone: number[] = [],
    power: number[] = [];
  for (const p of o.pts) {
    const k = p.slice(1).reduce((b: number, v: number, i: number) => (v > p[1 + b] ? i : b), 0),
      c = new THREE.Color(ELEMENTS[k]);
    for (let i = 0; i < 2; i++) {
      tone.push(c.r, c.g, c.b);
      power.push(Math.min(1, Math.max(0, (p[1 + k] - 1.5) / 2.2)));
    }
  }
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 3));
  geometry.setAttribute('power', new THREE.Float32BufferAttribute(power, 1));
  const front: Node = uniform(1e5),
    d: Node = (attribute('off', 'float') as Node).abs(),
    w: Node = attribute('power', 'float'),
    a = o.pts[0][0],
    b = o.pts[o.pts.length - 1][0];
  const m = material(
    (attribute('tone', 'vec3') as Node).add(ramp(7, 0, d).mul(0.3)),
    ramp(26, 0, d)
      .pow(2)
      .mul(0.7)
      .add(ramp(6, 3, d))
      .min(1)
      .mul(w)
      .mul(ramp(-40, 20, front.sub(positionWorld.x))),
  );
  const group = new THREE.Group();
  group.add(put(geometry, m, ORDER.field + 2));
  return { group, show: (p) => (front.value = p >= 1 ? 1e5 : a - 60 + (b - a + 120) * p) };
};

/* основные следы на поверхности. Под землёй не остаётся ничего: слово автора, ERT и сейсмика
   «видят объект», их место на графике. Там же магнитка, гравика и IP */
export const TRACES: Partial<Record<ToolId, (s: Session, o: Reading) => Layer>> = {
  soil: vials,
  rad: strip,
};
export const buildLayer = (s: Session, o: Reading): Layer =>
  skin().trace[o.id]?.(s, o) ?? { group: new THREE.Group(), show: () => {} };
