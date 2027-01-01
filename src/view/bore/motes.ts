/* искры, пыль, капли и отметки радара: одна россыпь квадратиков на все случаи */
import * as THREE from 'three/webgpu';
import { attribute, positionLocal, uv, vec3 } from 'three/tsl';
import { keep, material, ramp, type Node } from '../art';

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: THREE.Color;
  power: number;
  drag: number;
  fall: number;
  delay: number;
}
const MAX = 420;
export const createMotes = (glow: boolean, order: number) => {
  const g = new THREE.InstancedBufferGeometry(),
    quad = new THREE.PlaneGeometry(2, 2);
  g.setIndex(quad.index);
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('uv', quad.attributes.uv);
  const spot = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4),
    tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  spot.setUsage(THREE.DynamicDrawUsage);
  tint.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('spot', spot);
  g.setAttribute('tint', tint);
  g.instanceCount = 0;
  const at: Node = attribute('spot', 'vec4'),
    hue: Node = attribute('tint', 'vec4'),
    d = uv().sub(0.5).length().mul(2),
    m = keep(material(hue.rgb, (glow ? ramp(1, 0, d).pow(1.6) : ramp(1, 0.55, d)).mul(hue.a)));
  m.positionNode = vec3((positionLocal as Node).xy.mul(at.z).add(at.xy), 0);
  if (glow) m.blending = THREE.AdditiveBlending;
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  const all: Mote[] = [];
  return {
    mesh,
    clear: () => (all.length = 0),
    add(p: Partial<Mote> & { x: number; y: number }) {
      if (all.length >= MAX) all.shift();
      const max = p.max ?? 1;
      all.push({
        vx: 0,
        vy: 0,
        size: 2,
        color: new THREE.Color('#fff'),
        power: 1,
        drag: 0,
        fall: 0,
        delay: 0,
        ...p,
        life: 0,
        max,
      });
    },
    frame(dt: number) {
      let n = 0;
      for (let i = all.length - 1; i >= 0; i--) {
        const q = all[i];
        if (q.delay > 0) {
          q.delay -= dt;
          continue;
        }
        q.life += dt;
        if (q.life >= q.max) {
          all.splice(i, 1);
          continue;
        }
        const slow = Math.exp(-q.drag * dt);
        q.vx *= slow;
        q.vy = q.vy * slow + q.fall * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        const t = q.life / q.max,
          a = q.power * Math.min(1, t * 9) * (1 - t) ** 0.8;
        spot.setXYZW(n, q.x, -q.y, q.size, 0);
        tint.setXYZW(n, q.color.r, q.color.g, q.color.b, a);
        n++;
      }
      g.instanceCount = n;
      mesh.visible = n > 0;
      spot.needsUpdate = tint.needsUpdate = true;
    },
  };
};
