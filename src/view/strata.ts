/* слои земли из запечённых плиток. Рисунок знает только линии слоёв: где руда, порода не выдаёт */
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
import type { Session, World } from '../core/types';
import {
  edge,
  keep,
  lamp,
  material,
  night,
  noise,
  opened,
  ORDER,
  picture,
  quiet,
  type Node,
  ramp,
  torch,
} from './art';

/* имя плитки, её высота в метрах, рисунок идёт вдоль слоя или строго по глубине,
   тише: сколько пестроты убрать, light: общая яркость */
const ROCKS = [
  { id: 'soil', tall: 128, along: true, wrap: 'x', soft: 0.1, light: 1 },
  { id: 'clay', tall: 256, along: false, wrap: 'both', soft: 0.25, light: 0.95 },
  { id: 'sand', tall: 256, along: true, wrap: 'both', soft: 0.22, light: 1 },
  { id: 'shale', tall: 512, along: true, wrap: 'both', soft: 0.3, light: 0.95 },
  { id: 'lime', tall: 512, along: true, wrap: 'both', soft: 0.15, light: 1 },
  { id: 'basalt', tall: 512, along: false, wrap: 'both', soft: 0.3, light: 0.72 },
] as const;
const WIDE = 1024,
  STEP = 8,
  MARGIN = 900;
interface Fault {
  x: number;
  k: number;
  th: number;
}
type Skin = { color: THREE.Texture; relief: THREE.Texture };
let skins: Skin[] = [];
export const loadRocks = async () => {
  skins = await Promise.all(
    ROCKS.map(async (r) => ({
      color: await picture(`rock/${r.id}`, r.wrap),
      relief: await picture(`rock/${r.id}-relief`, r.wrap, false),
    })),
  );
};

/* сколько света даёт лампа на неровной стене. far: на каком расстоянии он слабеет вдвое, high: как далеко лампа от стены */
const shine = (relief: Node, src: typeof lamp, far: number, high: number): Node => {
  const to = src.at.sub(positionWorld.xy),
    n = vec3(relief.r.mul(2).sub(1), float(1).sub(relief.g.mul(2)), 0.75).normalize();
  return n
    .dot(vec3(to, high).normalize())
    .max(0)
    .mul(src.power)
    .div(to.length().div(far).pow(2).add(1));
};
/* лампа бура */
export const lampLight = (relief: Node): Node => shine(relief, lamp, 58, 34);
/* фонарь прицела: мягче и шире */
export const torchLight = (relief: Node): Node => shine(relief, torch, 135, 130);

/* один материал на породу, на все участки и на раскрытие: иначе шейдеры собирались бы посреди игры */
const shift: Node = uniform(0);
const made: THREE.Material[] = [];
const skin = (k: number) => {
  const { tall, along, wrap, soft, light } = ROCKS[k],
    { color, relief } = skins[k];
  const down: Node = attribute('down', 'float'),
    truth: Node = attribute('truth', 'float'),
    cuts: Node = attribute('cuts', 'vec3'),
    p = positionWorld.xy,
    deep = p.y.negate();
  const v = (along ? down : deep).div(tall);
  const uv = vec2(p.x.add(shift).div(WIDE), wrap === 'x' ? v.clamp(0.004, 0.99) : v);
  /* второй, сдвинутый кусок той же плитки поверх первого: повтора не видно */
  const uv2 = uv.add(vec2(0.37, wrap === 'x' ? 0 : 0.43)),
    swap = ramp(0.47, 0.53, noise(1300, p.add(shift)).b);
  const crisp: Node = mix(texture(color, uv), texture(color, uv2), swap).rgb,
    blur = (textureLevel(color, uv, float(6) as Node) as Node).rgb,
    rock = mix(crisp, blur, soft).mul(light);
  const bump = mix(texture(relief, uv), texture(relief, uv2), swap);

  const rough = noise(420).r.sub(0.5).mul(26).add(noise(74).g.sub(0.5).mul(11));
  const e = k ? down.add(rough) : down.add(3);
  const cut = edge(e);
  /* крупные пятна света, темнота с глубиной, тень под верхним слоем */
  const patch = noise(2100, p.add(shift)).r.mul(0.42).add(0.8);
  const deepShade = float(1).sub(ramp(330, 900, deep).mul(0.34));
  const lip = k ? mix(float(0.42), float(1), ramp(0, 13, e)) : float(1);
  const lit = rock.mul(patch).mul(deepShade).mul(lip);
  const gray = vec3(lit.dot(vec3(0.3, 0.55, 0.15))).mul(vec3(0.86, 0.92, 1));
  /* в темноте порода видна кругом от долота, дальше только угадывается */
  const reach = lamp.at.distance(positionWorld.xy),
    dusk = mix(float(1), ramp(330, 40, reach).mul(0.8).add(0.17), night);
  const full = mix(lit, mix(lit, gray, 0.34).mul(0.74), quiet)
    .mul(dusk)
    .add(rock.mul(lampLight(bump)).mul(vec3(1, 0.66, 0.34)))
    .add(rock.mul(torchLight(bump)).mul(vec3(1, 0.86, 0.66)));
  const under = k ? ramp(-15, 0, e).mul(0.5) : float(0);
  const side = edge(cuts.x.min(cuts.y).min(cuts.z));
  return material(
    mix(vec3(0.02, 0.012, 0.008), full, cut),
    mix(under, float(1), cut)
      .mul(side)
      .mul(mix(float(1), opened(), truth)),
  );
};

/* кусок земли между разломами: свои линии слоёв и своя сторона каждого разлома */
interface Block {
  layer: (k: number, x: number) => number;
  cuts: ((x: number, y: number) => number)[];
}
const build = (blocks: Block[], width: number, depth: number, truth: boolean) => {
  const group = new THREE.Group(),
    n = Math.ceil((width + 2 * MARGIN) / STEP);
  for (let k = 0; k < 6; k++) {
    const p: number[] = [],
      down: number[] = [],
      cuts: number[] = [],
      idx: number[] = [];
    for (const b of blocks)
      for (let i = 0; i <= n; i++) {
        const x = i * STEP - MARGIN,
          q = Math.min(width, Math.max(0, x)),
          top = b.layer(k, q),
          at = down.length;
        const next = k < 5 ? Math.max(top, b.layer(k + 1, q)) + 40 : depth * 3,
          from = k ? top - 40 : top - 3;
        for (const y of [from, next]) {
          p.push(x, -y, 0);
          down.push(y - top);
          for (let c = 0; c < 3; c++) cuts.push(b.cuts[c]?.(x, y) ?? 1e4);
        }
        if (i) idx.push(at - 2, at - 1, at, at, at - 1, at + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('down', new THREE.Float32BufferAttribute(down, 1));
    g.setAttribute('cuts', new THREE.Float32BufferAttribute(cuts, 3));
    g.setAttribute(
      'truth',
      new THREE.BufferAttribute(new Float32Array(down.length).fill(+truth), 1),
    );
    g.setIndex(idx);
    const m = new THREE.Mesh(g, (made[k] ??= keep(skin(k))));
    m.renderOrder = (truth ? ORDER.truth : ORDER.rock) + k;
    group.add(m);
  }
  return group;
};

/* слои такими, какими их сейчас знает игрок: где не смотрели, там линии с карты района, ровные и приблизительные.
   Узнали точнее, и линия плавно переезжает на своё место */
export const buildRegion = (s: Session) => {
  shift.value = ((s.seed * 377) % 997) + 0.5;
  const n = Math.ceil((s.W + 2 * MARGIN) / STEP) + 1,
    want = Array.from({ length: 6 }, () => new Float32Array(n)),
    now = Array.from({ length: 6 }, () => new Float32Array(n));
  const learn = () => {
    for (let i = 0; i < n; i++) {
      const c = s.known!.column(Math.min(s.W, Math.max(0, i * STEP - MARGIN)));
      for (let k = 0; k < 6; k++) want[k][i] = c[k];
    }
  };
  learn();
  want.forEach((w, k) => now[k].set(w));
  const group = build([{ layer: (k, x) => s.known!.column(x)[k], cuts: [] }], s.W, s.D, false);
  const mesh = group.children as THREE.Mesh[];
  let moving = false;
  const view = {
    group,
    /* пока идёт сейсмика, слой поправляется только там, куда уже дошла волна */
    wave: null as { x: number; far: number } | null,
    /* верх каждого слоя так, как он сейчас нарисован */
    column: (x: number) => {
      const u = Math.min(n - 1.001, Math.max(0, (x + MARGIN) / STEP)),
        i = Math.floor(u);
      return now.map((l) => l[i] + (l[i + 1] - l[i]) * (u - i));
    },
    learn() {
      learn();
      moving = true;
    },
    /* true, если слои ещё едут */
    frame(dt: number) {
      if (!moving) return false;
      moving = false;
      const w = view.wave;
      const step = Math.min(1, dt * 5);
      for (let k = 1; k < 6; k++)
        for (let i = 0; i < n; i++) {
          const d = want[k][i] - now[k][i];
          if (Math.abs(d) > 0.3) moving = true;
          if (w && Math.abs(i * STEP - MARGIN - w.x) > w.far) continue;
          now[k][i] += Math.abs(d) > 0.3 ? d * step : d;
        }
      for (let k = 0; k < 6; k++) {
        const p = mesh[k].geometry.getAttribute('position'),
          down = mesh[k].geometry.getAttribute('down');
        for (let i = 0; i < n; i++) {
          const top = now[k][i],
            next = k < 5 ? Math.max(top, now[k + 1][i]) + 40 : s.D * 3;
          p.setY(i * 2, -(k ? top - 40 : top - 3));
          p.setY(i * 2 + 1, -next);
          down.setX(i * 2 + 1, next - top);
        }
        p.needsUpdate = down.needsUpdate = true;
      }
      return true;
    },
  };
  return view;
};

/* точные слои после находки. Слой у разлома рвётся по самому разлому, поэтому землю режем на блоки */
export const buildTruth = (w: World) => {
  const all: Fault[] = w.faults.slice(0, 3),
    drop = (f: Fault, k: number) => f.th * (k > 1 ? 1 : 0.5),
    past = (f: Fault, x: number, y: number) => x - f.x - f.k * (y - w.ground(f.x));
  const sets = Array.from({ length: 1 << all.length }, (_, m) =>
    all.map((_, i) => !!(m & (1 << i))),
  );
  /* линия слоя, какой она была бы без разломов: из всех вариантов сдвига тот, что продолжает линию */
  const whole = (k: number, x: number, before: number) => {
    const y = w.layer(k, x);
    return k
      ? sets
          .map((set) => all.reduce((v, f, i) => v - (set[i] ? drop(f, k) : 0), y))
          .reduce((a, b) => (Math.abs(b - before) < Math.abs(a - before) ? b : a))
      : y;
  };
  const seen = new Set<number>();
  for (let x = 0; x <= w.W; x += 40)
    for (let y = 0; y <= w.D + 200; y += 40)
      seen.add(all.reduce((m, f, i) => m | (past(f, x, y) > 0 ? 1 << i : 0), 0));
  const lines = [0, 1, 2, 3, 4, 5].map((k) => {
    const v: number[] = [];
    const first = all.reduce(
      (q, f) => q - (past(f, 0, w.layer(k, 0)) > 0 ? drop(f, k) : 0),
      w.layer(k, 0),
    );
    for (let i = 0; i <= Math.ceil(w.W / STEP); i++)
      v.push(whole(k, Math.min(w.W, i * STEP), v[i - 1] ?? first));
    return (x: number) => {
      const i = Math.min(v.length - 2, Math.floor(x / STEP));
      return v[i] + (v[i + 1] - v[i]) * (x / STEP - i);
    };
  });
  return build(
    [...seen].map((m) => ({
      layer: (k, x) =>
        lines[k](x) + (k ? all.reduce((v, f, i) => v + (m & (1 << i) ? drop(f, k) : 0), 0) : 0),
      cuts: all.map((f, i) => (x, y) => past(f, x, y) * (m & (1 << i) ? 1 : -1)),
    })),
    w.W,
    w.D,
    true,
  );
};
