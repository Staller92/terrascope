/* долото, снятое в art/blender/bit.py: восемь поворотов в одной картинке */
import * as THREE from 'three/webgpu';
import { texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { keep, lamp, material, ORDER, picture, type Node } from '../art';

/* крупнее, чем в скрипте: долото главный герой спуска */
const BIG = 1.36,
  FRAMES = 8,
  WIDE = 26 * BIG,
  /* от картинки берём низ: выше начинается обычная труба, она умеет гнуться */
  PART = 0.79,
  TALL = 72 * PART * BIG,
  LOW = 4 * BIG;
export const createBit = () => {
  const frame: Node = uniform(0),
    glow: Node = uniform(0);
  let mesh: THREE.Mesh | null = null,
    spin = 0;
  return {
    async load() {
      const map = await picture('rig/bit'),
        t: Node = texture(
          map,
          vec2(
            uv().x.add(frame).div(FRAMES),
            uv()
              .y.oneMinus()
              .mul(PART)
              .add(1 - PART),
          ),
        );
      mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(WIDE, TALL).translate(0, TALL / 2 - LOW, 0),
        keep(
          material(
            t.rgb
              .mul(lamp.power.mul(0.16).add(0.92))
              .add(vec3(1, 0.34, 0.08).mul(uv().y.oneMinus().pow(5)).mul(glow)),
            t.a,
          ),
        ),
      );
      mesh.renderOrder = ORDER.well + 4;
      mesh.frustumCulled = false;
    },
    get mesh() {
      return mesh!;
    },
    place(x: number, y: number, t: number) {
      mesh!.position.set(x, -y, 0);
      mesh!.rotation.z = t;
    },
    /* обороты в секунду и накал от трения */
    frame(dt: number, turns: number, heat: number) {
      spin = (spin + dt * turns * 3 * FRAMES) % FRAMES;
      frame.value = Math.floor(spin);
      glow.value += (heat - glow.value) * Math.min(1, dt * 3);
    },
  };
};
