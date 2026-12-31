/* ═══ НЕПРОЯВЛЕННАЯ ГЛУБИНА ═══ слово автора: глубокие слои скрыты до сейсмики, и это должно быть красиво.
   Внизу тёмный камень без имени, чуть не в фокусе. Цвет его даёт учебник: сверху теплее, глубже холоднее.
   Волна сейсмики проходит, и порода за ней встаёт в резкость. Точных линий этот слой не знает */
import * as THREE from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  positionWorld,
  texture,
  textureLevel,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { Session } from '../core/types';
import {
  keep,
  lamp,
  material,
  night,
  noise,
  ORDER,
  picture,
  quiet,
  ramp,
  time,
  type Node,
} from './art';

/* песчаник, сланец, известняк, базальт: чем глубже, тем темнее */
const ROCKS = [
  { id: 'sand', light: 0.92 },
  { id: 'shale', light: 0.9 },
  { id: 'lime', light: 0.8 },
  { id: 'basalt', light: 0.72 },
];
const STEP = 32,
  MARGIN = 900;
let tiles: THREE.Texture[] = [];
export const loadHaze = async () => {
  tiles = await Promise.all(ROCKS.map((r) => picture(`rock/${r.id}`, 'both')));
};

const size: Node = uniform(new THREE.Vector2(1, 1)),
  /* бегущий край волны: пока идёт сейсмика, он светится */
  wake: Node = uniform(0),
  source: Node = uniform(new THREE.Vector2()),
  front: Node = uniform(0);
let film: THREE.DataTexture | null = null,
  made: THREE.Material | null = null;

const skin = () => {
  const p = positionWorld.xy,
    down: Node = attribute('down', 'float'),
    lines: Node = attribute('lines', 'vec3');
  /* край проявленного неровный, как у промывки снимка */
  const wob = vec2(noise(310).r.sub(0.5), noise(260).g.sub(0.5))
    .mul(64)
    .add(vec2(noise(83).b.sub(0.5), noise(71).r.sub(0.5)).mul(26));
  const seen = (x: number, y: number): Node =>
    texture(
      film!,
      vec2(p.x.add(wob.x).add(x).div(size.x), down.add(wob.y).add(y).div(size.y)).clamp(
        0.002,
        0.998,
      ),
    ).r;
  const known = seen(0, 0);
  /* мягкий свет от проявленной породы: границы кадра нет, резкость уходит постепенно */
  const near = seen(-120, 0)
      .add(seen(120, 0))
      .add(seen(-62, 40))
      .add(seen(62, 40))
      .add(known.mul(2))
      .div(6),
    cover = ramp(0.99, 0.56, known).max(
      ramp(1, 0.4, near)
        .mul(0.5)
        .mul(ramp(60, 190, down)),
    );

  /* порода без имени: тёмный камень, чуть не в фокусе. Рисунок сложен из двух пород в разном размере,
     поэтому ни на одну из них не похож и ничего не подсказывает. Мягкость одна и та же при любом приближении */
  const lum = (c: Node): Node => c.dot(vec3(0.3, 0.55, 0.15));
  const grain = (i: number, uv: Node, soft: number): Node =>
    lum((texture(tiles[i], uv) as Node).bias(soft).rgb).div(
      lum((textureLevel(tiles[i], uv, float(8) as Node) as Node).rgb).add(0.02),
    );
  const bow = vec2(0, noise(1300).r.sub(0.5).mul(76).add(noise(460).b.sub(0.5).mul(16))),
    q = p.add(bow);
  const slab = grain(2, vec2(q.x.div(1730), q.y.div(-865)), 1.5),
    crack = grain(3, vec2(q.x.div(-1130), q.y.div(565)).add(0.37), 1.8),
    stone = mix(slab, crack, noise(880).g.mul(0.5).add(0.2)).pow(1.25);
  /* цвет даёт только учебник: сверху теплее, глубже холоднее, без единой границы */
  const deep = ramp(60, 700, down),
    sway = noise(700).b.sub(0.5).mul(150),
    past = (line: Node, half: number): Node => ramp(-half, half, down.sub(line).add(sway));
  const earth: Node = mix(
    mix(vec3(0.27, 0.165, 0.098), vec3(0.108, 0.092, 0.092), past(lines.x, 130)),
    vec3(0.05, 0.053, 0.064),
    past(lines.y.add(lines.z).div(2), 230),
  );
  /* большие пятна света и тени, чтобы толща не была ровной стеной */
  const relief = noise(1500).b.mul(0.5).add(noise(520).r.mul(0.3)).add(0.6);
  const still: Node = earth
    .mul(stone)
    .mul(relief)
    .mul(mix(float(1), float(0.34), deep.pow(0.8)))
    .mul(
      near
        .mul(ramp(60, 190, down))
        .mul(night.mul(-0.9).add(1.3))
        .add(1),
    );
  const reach = lamp.at.distance(p),
    dusk = mix(float(1), ramp(330, 40, reach).mul(0.75).add(0.16), night);
  /* лампа бура ложится на камень мягким кругом */
  const glow = lamp.power.div(reach.div(74).pow(2).add(1)).mul(stone).mul(0.17);
  /* порода встаёт в резкость у самой волны: там тонкий холодный кант */
  const rim = ramp(0.48, 0.74, known)
    .mul(ramp(1, 0.8, known))
    .mul(ramp(330, 60, source.distance(p).sub(front).abs()))
    .mul(ramp(400, 320, p.x.sub(source.x).abs()))
    .mul(wake);
  return material(
    mix(still, still.mul(0.8), quiet)
      .mul(dusk)
      .add(vec3(1, 0.66, 0.34).mul(glow))
      .add(vec3(0.5, 0.74, 0.95).mul(rim).mul(0.55)),
    cover,
  );
};

export const createHaze = () => {
  let session: Session | null = null,
    mesh: THREE.Mesh | null = null,
    data = new Uint8Array(0),
    shown = new Float32Array(0),
    turn = -1,
    busy = false;
  const paint = () => {
    for (let i = 0; i < shown.length; i++) data[i] = Math.round(shown[i] * 255);
    film!.needsUpdate = true;
  };
  return {
    load: loadHaze,
    begin(s: Session) {
      session = s;
      const k = s.known!,
        eye = s.known!.deep / (k.ny - 1);
      shown = new Float32Array(k.nx * k.ny);
      if (!film) {
        data = new Uint8Array(k.nx * k.ny);
        film = new THREE.DataTexture(data, k.nx, k.ny, THREE.RedFormat);
        film.magFilter = film.minFilter = THREE.LinearFilter;
      }
      size.value.set(s.W, k.deep);
      /* без приборов видно только верхнюю кромку, дальше порода уходит в темноту */
      for (let j = 0; j < k.ny; j++) {
        const t = Math.min(1, Math.max(0, 1 - (j * eye - 62) / 74));
        shown.fill(t * t * (3 - 2 * t), j * k.nx, (j + 1) * k.nx);
      }
      turn = k.turn;
      busy = false;
      wake.value = 0;
      paint();
      const p: number[] = [],
        down: number[] = [],
        lines: number[] = [],
        idx: number[] = [],
        n = Math.ceil((s.W + 2 * MARGIN) / STEP);
      for (let i = 0; i <= n; i++) {
        const x = i * STEP - MARGIN,
          q = Math.min(s.W, Math.max(0, x)),
          g = s.ground(q);
        for (const d of [20, k.deep * 2.4]) {
          p.push(x, -(g + d), 0);
          down.push(d);
          for (const l of [3, 4, 5]) lines.push(s.book!(l, q) - g);
        }
        if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('down', new THREE.Float32BufferAttribute(down, 1));
      g.setAttribute('lines', new THREE.Float32BufferAttribute(lines, 3));
      g.setIndex(idx);
      mesh = new THREE.Mesh(g, (made ??= keep(skin())));
      mesh.renderOrder = ORDER.rock + 6;
      return mesh;
    },
    /* волна идёт от грузовика: земля проявляется там, где она уже прошла */
    wave(x: number, far: number, p: number) {
      const k = session!.known!,
        g = session!.ground(x),
        dx = session!.W / (k.nx - 1),
        dy = k.deep / (k.ny - 1);
      busy = p < 1;
      source.value.set(x, -g);
      front.value = far;
      wake.value = Math.min(1, p * 8) * Math.min(1, (1 - p) * 6);
      for (let j = 0; j < k.ny; j++)
        for (let i = 0; i < k.nx; i++) {
          const n = j * k.nx + i,
            to = k.cell[n];
          if (to <= shown[n]) continue;
          const px = i * dx,
            r = Math.hypot(px - x, session!.ground(px) + j * dy - g),
            t = p >= 1 ? 1 : Math.min(1, Math.max(0, (far - r) / 190));
          shown[n] = Math.max(shown[n], to * t);
        }
      if (p >= 1) turn = k.turn;
      paint();
    },
    /* бур и всё остальное: проявляется плавно вслед за знанием */
    frame(dt: number) {
      const k = session?.known;
      if (!k || busy || k.turn === turn) return;
      let left = false;
      const step = Math.min(1, dt * 3.2);
      for (let n = 0; n < shown.length; n++) {
        const d = k.cell[n] - shown[n];
        if (d <= 0) continue;
        shown[n] += d * step;
        if (d > 0.02) left = true;
      }
      paint();
      if (!left) turn = k.turn;
    },
  };
};
