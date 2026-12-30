/* ═══ СЦЕНА ═══ камера и перевод координат. Метры карты: x вправо, глубина вниз */
import * as THREE from 'three/webgpu';

export interface Stage {
  scene: THREE.Scene;
  render: () => void;
  resize: (width: number, depth: number) => void;
  toWorld: (px: number, py: number) => { x: number; y: number };
}

export const createStage = async (canvas: HTMLCanvasElement): Promise<Stage> => {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8fa9bd');
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 100;
  const SKY = 330;

  return {
    scene,
    render: () => renderer.render(scene, camera),
    resize(width, depth) {
      renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      renderer.setSize(innerWidth, innerHeight, false);
      const tall = depth + SKY + 200 /* запас под кнопки */,
        wide = Math.min(width, (tall * innerWidth) / innerHeight);
      camera.left = (width - wide) / 2;
      camera.right = camera.left + wide;
      camera.top = SKY;
      camera.bottom = SKY - (wide * innerHeight) / innerWidth;
      camera.near = 0.1;
      camera.far = 200;
      camera.updateProjectionMatrix();
    },
    toWorld: (px, py) => ({
      x: camera.left + (px / innerWidth) * (camera.right - camera.left),
      y: -(camera.top - (py / innerHeight) * (camera.top - camera.bottom)),
    }),
  };
};
