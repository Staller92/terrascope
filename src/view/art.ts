/* картинки, запечённые в Blender, и общие ручки: время, лампа бура, раскрытие земли */
import * as THREE from 'three/webgpu';
import { positionWorld, texture, uniform } from 'three/tsl';

import { skin } from '../skins/skin';

/* TSL собирает шейдер из узлов. Точные типы узлов длиннее самого кода, поэтому узел это просто Node */
export type Node = any;

/* плавный переход от a к b. Свой, а не smoothstep: тот при a > b не определён, и видеокарты расходятся */
export const ramp = (a: number, b: number, x: Node): Node => {
  const t = x
    .sub(a)
    .div(b - a)
    .clamp(0, 1);
  return t.mul(t).mul(t.mul(-2).add(3));
};

const loader = new THREE.TextureLoader();
const base = import.meta.env.BASE_URL;
const cache = new Map<string, Promise<THREE.Texture>>();
/* связь в телефоне рвётся на секунду: прежде чем сдаться, просим картинку ещё дважды */
const AGAIN = [700, 2200];
const fetchPicture = async (url: string): Promise<THREE.Texture> => {
  for (const wait of AGAIN) {
    try {
      return await loader.loadAsync(url);
    } catch {
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  return loader.loadAsync(url).catch(() => {
    throw new Error('не дошли картинки. Проверь связь и попробуй ещё раз');
  });
};
/* сколько картинок попросили и сколько пришло: по ним идёт полоса загрузки */
export const pictures = { asked: 0, got: 0, tell: () => {} };
export const picture = (path: string, wrap: 'both' | 'x' | 'none' = 'none', color = true) => {
  const key = `${path}|${wrap}`;
  if (!cache.has(key)) {
    pictures.asked++;
    cache.set(
      key,
      fetchPicture(`${base}${skin().art[path] ?? path}.webp`).then((t) => {
        t.flipY = false; /* верх картинки это v = 0: глубина растёт вниз, как в карте */
        t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = wrap === 'none' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        t.wrapT = wrap === 'both' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        t.anisotropy = 4;
        pictures.got++;
        pictures.tell();
        return t;
      }),
    );
    /* не пришла: в следующий раз попросим заново, а не вернём старую неудачу */
    cache.get(key)!.catch(() => cache.delete(key));
  }
  return cache.get(key)!;
};

/* бесшовный шум: четыре независимых рисунка в каналах */
const N = 128;
const cloth = () => {
  const data = new Uint8Array(N * N * 4);
  const h = (x: number, y: number, s: number) => {
    let n = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const ease = (t: number) => t * t * (3 - 2 * t);
  const wave = (x: number, y: number, p: number, s: number) => {
    const u = (x / N) * p,
      v = (y / N) * p,
      i = Math.floor(u),
      j = Math.floor(v),
      a = ease(u - i),
      b = ease(v - j);
    const at = (q: number, r: number) => h((i + q) % p, (j + r) % p, s);
    return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      for (let c = 0; c < 4; c++) {
        let v = 0;
        for (let o = 0; o < 4; o++) v += wave(x, y, 4 << o, c * 9 + o) / 2 ** o;
        data[(y * N + x) * 4 + c] = Math.round(Math.min(1, Math.max(0, v / 1.875)) * 255);
      }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};
const fabric = cloth();
/* шум, где один повтор занимает столько метров */
export const noise = (meters: number, p: Node = positionWorld.xy): Node =>
  texture(fabric, p.div(meters));

export const time: Node = uniform(0);
/* приглушить породу, когда поверх лежат показания */
export const quiet: Node = uniform(0);
/* спуск за долотом: вокруг темно, видно только то, до чего достаёт лампа */
export const night: Node = uniform(0);
/* живой свет у бура: место и сила */
export const lamp = { at: uniform(new THREE.Vector2()) as Node, power: uniform(0) as Node };
/* фонарь прицела: куда смотрит игрок, там порода чуть светлее. Показывает только то, что и так видно */
export const torch = { at: uniform(new THREE.Vector2()) as Node, power: uniform(0) as Node };
/* земля раскрывается кругом от находки */
export const opening = { at: uniform(new THREE.Vector2()) as Node, r: uniform(0) as Node };
export const opened = (): Node =>
  ramp(
    0,
    26,
    opening.r.sub(positionWorld.xy.distance(opening.at)).add(noise(240).r.sub(0.5).mul(120)),
  );

/* ступенька шириной ровно в точку экрана: край ровный при любом масштабе */
export const edge = (d: Node): Node => d.div(d.fwidth().max(0.001)).add(0.5).clamp(0, 1);

export const material = (color: Node, opacity?: Node) => {
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  m.colorNode = color;
  if (opacity) m.opacityNode = opacity;
  return m;
};
/* общий материал: живёт от участка к участку */
export const keep = <T extends THREE.Material>(m: T) => {
  m.userData.keep = true;
  return m;
};
/* порядок рисования: больше значит ближе к игроку */
export const ORDER = {
  sky: 0,
  far: 2,
  mid: 4,
  near: 6,
  rock: 10,
  truth: 20,
  body: 30,
  field: 40,
  well: 50,
  rig: 60,
  grass: 70,
  mark: 80,
};
