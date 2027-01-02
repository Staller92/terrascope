/* ═══ КАДРЫ ═══ когда рисовать и насколько чётко. Телефон не должен греться зря и не должен дёргаться */
import type { WebGPURenderer } from 'three/webgpu';
import { createPace } from './pace';
import { STILL } from './stage';

/* игрок читает: ветру и воде хватает 30 кадров. Столько мс без касаний, чтобы в это поверить */
const READING = 4000,
  HALF = 30;
export const createLoop = (
  renderer: WebGPURenderer,
  frame: (dt: number) => void,
  quiet: () => boolean,
) => {
  /* не больше двух точек на точку экрана, а слабому телефону меньше */
  const sharp = () => Math.min(2, devicePixelRatio),
    size = () => {
      renderer.setPixelRatio(sharp() * pace.scale);
      renderer.setSize(innerWidth, innerHeight, false);
    },
    pace = createPace(size, () => Math.min(1, 1 / sharp()));
  let last = 0,
    touched = 0;
  if (!STILL) {
    for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown'])
      addEventListener(e, () => (touched = performance.now()), { capture: true, passive: true });
    renderer.setAnimationLoop((t: number) => {
      const calm = t - touched > READING && quiet();
      if (calm && t - last < HALF) return;
      if (calm) pace.skip();
      else pace.frame(t - last);
      const dt = Math.min(0.1, (t - last) / 1000 || 0.016);
      last = t;
      frame(dt);
    });
  }
  return { size };
};
