/* ═══ СЦЕНА ═══ камера, прокрутка и кадры. Метры карты: x вправо, глубина вниз.
   ?still в адресе останавливает движение: так снимаются образцы */
import * as THREE from 'three/webgpu';
import { quiet, time } from './art';

const SKY = 430;
export const STILL = new URLSearchParams(location.search).has('still');

export interface Stage {
  scene: THREE.Scene;
  render: () => void;
  resize: (width: number, depth: number, footer: number) => void;
  toWorld: (px: number, py: number) => { x: number; y: number };
  look: (x: number) => void;
  drag: (px: number) => void;
  center: () => number;
  onFrame: (f: (dt: number) => void) => void;
  tween: (seconds: number, f: (t: number) => void) => Promise<void>;
  calm: (v: number) => void;
}

export const createStage = async (canvas: HTMLCanvasElement): Promise<Stage> => {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a1512');
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 100;
  camera.near = 0.1;
  camera.far = 200;
  const size = { width: 1, wide: 1, tall: 1 };
  let x = 0,
    aim = 0,
    hush = 0,
    last = 0;
  const each: ((dt: number) => void)[] = [],
    tweens = new Set<{ t: number; seconds: number; f: (t: number) => void; done: () => void }>();

  const place = () => {
    camera.left = x - size.wide / 2;
    camera.right = x + size.wide / 2;
    camera.top = SKY;
    camera.bottom = SKY - size.tall;
    camera.updateProjectionMatrix();
  };
  const clamp = (v: number) => {
    const free = Math.max(0, size.width - size.wide) / 2;
    return Math.min(size.width / 2 + free, Math.max(size.width / 2 - free, v));
  };
  const frame = (dt: number) => {
    time.value = STILL ? 0 : time.value + dt;
    x = STILL ? aim : x + (aim - x) * Math.min(1, dt * 9);
    quiet.value = STILL ? hush : quiet.value + (hush - quiet.value) * Math.min(1, dt * 4);
    for (const w of [...tweens]) {
      w.t = Math.min(1, w.t + dt / w.seconds);
      w.f(w.t);
      if (w.t === 1) {
        tweens.delete(w);
        w.done();
      }
    }
    place();
    for (const f of each) f(dt);
    renderer.render(scene, camera);
  };
  if (!STILL)
    renderer.setAnimationLoop((now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
      last = now;
      frame(dt);
    });

  return {
    scene,
    render: () => STILL && frame(0),
    resize(width, depth, footer) {
      renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      renderer.setSize(innerWidth, innerHeight, false);
      const first = size.width === 1;
      size.tall = (SKY + depth) / (1 - footer / innerHeight);
      size.wide = (size.tall * innerWidth) / innerHeight;
      if (size.wide > width) {
        /* очень широкий экран: карта во всю ширину, низ обрезан не больше запаса */
        size.wide = width;
        size.tall = (width * innerHeight) / innerWidth;
      }
      size.width = width;
      aim = clamp(first ? width / 2 : aim);
      if (first) x = aim;
    },
    toWorld: (px, py) => ({
      x: camera.left + (px / innerWidth) * size.wide,
      y: -(camera.top - (py / innerHeight) * size.tall),
    }),
    look: (v) => (aim = clamp(v)),
    drag: (px) => (aim = clamp(aim - (px / innerWidth) * size.wide)),
    center: () => x,
    onFrame: (f) => each.push(f),
    tween: (seconds, f) =>
      STILL
        ? (f(1), Promise.resolve())
        : new Promise((done) => tweens.add({ t: 0, seconds, f, done })),
    calm: (v) => (hush = v),
  };
};
