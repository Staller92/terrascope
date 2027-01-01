/* веха прицела: полосатая рейка с флажком стоит там, куда смотрит игрок, и под ней светит фонарь.
   Прицел есть всегда, пока ищут. Знает только место, которое показал игрок */
import * as THREE from 'three/webgpu';
import { texture, uniform, uv, vec2 } from 'three/tsl';
import { keep, material, ORDER, picture, ramp, time, torch, type Node } from '../art';
import { STILL } from '../stage';
import { gearPlane } from '../survey/kit';

export interface Look {
  x: number;
  /* глубина от поверхности. Нет, если курсор над землёй */
  depth: number | null;
}
const SIZE = 1.3,
  POWER = 1;
export const createPole = () => {
  const show: Node = uniform(0);
  let mesh: THREE.Mesh | null = null,
    ground: (x: number) => number = () => 0,
    want: Look | null = null,
    gaze: Look | null = null,
    foot = 0,
    x = 0,
    y = 0,
    lean = 0,
    fresh = true;
  return {
    async load() {
      const map = await picture('gear/pole');
      /* полотнище полощется: чем дальше от древка, тем сильнее */
      const far = ramp(0.36, 0.9, uv().x).mul(ramp(0.62, 0.74, uv().y)),
        wave = time.mul(6).sub(uv().x.mul(9)).sin().mul(0.016).mul(far),
        t: Node = texture(map, vec2(uv().x, uv().y.oneMinus().add(wave)));
      mesh = new THREE.Mesh(
        gearPlane('pole', SIZE),
        keep(material(t.rgb.mul(wave.mul(14).add(1)), t.a.mul(show))),
      );
      mesh.renderOrder = ORDER.rig - 1;
      mesh.frustumCulled = false;
    },
    begin(g: (x: number) => number) {
      ground = g;
      want = gaze = null;
      show.value = torch.power.value = 0;
      fresh = true;
      return mesh!;
    },
    /* v: где стоит прицел, там веха. light: куда смотрит мышь, туда светит фонарь */
    at(v: Look | null, light: Look | null = null) {
      want = v;
      gaze = v && (light ?? v);
    },
    /* насколько прицел в стороне от середины кадра: по нему сдвигаются дали */
    lean(center: number) {
      if (want) lean = (x - center) * 0.055;
      return lean;
    },
    frame(dt: number) {
      const soft = (k: number) => (STILL || fresh ? 1 : 1 - Math.exp(-dt * k));
      if (want && gaze) {
        const depth = gaze.depth ?? 60;
        foot += (want.x - foot) * soft(16);
        x += (gaze.x - x) * soft(16);
        y += (ground(gaze.x) + depth - y) * soft(9);
        fresh = false;
      }
      show.value += ((want ? 1 : 0) - show.value) * soft(9);
      /* фонарь чуть дышит, как огонь */
      const live = STILL
        ? 1
        : 1 + 0.05 * Math.sin(time.value * 9) + 0.03 * Math.sin(time.value * 23);
      torch.power.value += ((want ? POWER * live : 0) - torch.power.value) * soft(6);
      torch.at.value.set(x, -y);
      if (!mesh) return;
      mesh.visible = show.value > 0.01;
      mesh.position.set(foot, -ground(foot), 0);
      /* на бегу рейка клонится и выпрямляется */
      mesh.rotation.z += ((want ? (foot - want.x) * 0.004 : 0) - mesh.rotation.z) * soft(12);
    },
  };
};
