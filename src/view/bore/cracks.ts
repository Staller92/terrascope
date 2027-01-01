/* порода у долота трескается и раскаляется, а от находки расходится кольцо света.
   Знает только место долота, что вокруг лежит, не подсказывает: узор один на все породы */
import * as THREE from 'three/webgpu';
import { mix, mx_worley_noise_vec2, positionWorld, uniform, vec3 } from 'three/tsl';
import { keep, material, noise, ORDER, ramp, type Node } from '../art';

const NEAR = 120,
  FAR = 640,
  LAP = 1.05;
export const createCracks = () => {
  const at: Node = uniform(new THREE.Vector2()),
    bite: Node = uniform(0),
    from: Node = uniform(new THREE.Vector2()),
    reach: Node = uniform(0),
    flash: Node = uniform(0),
    tone: Node = uniform(new THREE.Color('#ffc46a'));
  const p = positionWorld.xy,
    d = at.distance(p),
    seam = (v: Node): Node => {
      const f: Node = mx_worley_noise_vec2(v, 1 as unknown as Node);
      return f.y.sub(f.x);
    },
    /* ломаный край: ровная сетка выглядела бы паутиной */
    q = p.add(noise(104).rg.sub(0.5).mul(15)).add(noise(37).ba.sub(0.5).mul(2.4)),
    /* где трещина глубже, где тоньше */
    deep = noise(190).b.mul(1.5).add(0.15),
    e = seam(q.div(27)).min(seam(q.div(11).add(9)).mul(0.8).add(0.07)),
    split = ramp(0.15, 0.03, e).mul(deep).mul(d.div(-46).exp()).mul(bite).mul(2.6).clamp(0, 0.9),
    hot = ramp(0.085, 0, e).mul(deep).mul(d.div(-17).exp()).mul(bite).mul(4).clamp(0, 1);
  const near = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * NEAR, 2 * NEAR),
    keep(material(mix(vec3(0.02, 0.012, 0.008), vec3(1, 0.46, 0.13), hot), split.max(hot))),
  );
  near.renderOrder = ORDER.well - 1;
  near.frustumCulled = false;

  const r = from.distance(p),
    edge = r.sub(reach).abs(),
    ring = edge
      .div(-3.2)
      .exp()
      .add(edge.div(-17).exp().mul(0.28))
      .add(ramp(0, -60, r.sub(reach)).mul(0.05));
  const m = keep(material(vec3(tone), ring.mul(flash).clamp(0, 1)));
  m.blending = THREE.AdditiveBlending;
  const wide = new THREE.Mesh(new THREE.PlaneGeometry(2 * FAR, 2 * FAR), m);
  wide.renderOrder = ORDER.mark + 1;
  wide.frustumCulled = false;
  let life = 1,
    size = 0;
  return {
    meshes: [near, wide],
    /* кольцо света: size, насколько далеко оно уйдёт */
    ring(x: number, y: number, color: THREE.Color, far: number) {
      from.value.set(x, -y);
      wide.position.set(x, -y, 0);
      (tone.value as THREE.Color).copy(color);
      size = Math.min(FAR - 30, far);
      life = 0;
    },
    frame(dt: number, x: number, y: number, want: number) {
      bite.value += (want - bite.value) * Math.min(1, dt * 6);
      near.visible = bite.value > 0.01;
      at.value.set(x, -y);
      near.position.set(x, -y, 0);
      life = Math.min(1, life + dt / LAP);
      wide.visible = life < 1;
      reach.value = size * (1 - (1 - life) ** 2.4);
      flash.value = (1 - life) ** 1.5;
    },
    clear() {
      life = 1;
      bite.value = 0;
      near.visible = wide.visible = false;
    },
  };
};
