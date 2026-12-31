/* сейсмика: виброгрузовик бьёт плитой, волна уходит вниз, от каждой линии возвращается эхо.
   Эхо строится только по линиям из показания и у самой границы гаснет: место смотрят на графике */
import * as THREE from 'three/webgpu';
import { attribute, positionWorld, uniform, vec3 } from 'three/tsl';
import { ORDER, ramp, time, type Node } from '../art';
import { add, clamp01, dust, glow, row, sizeOf, slab, spread, sprite, type Survey } from './kit';

const SPEED = 1380; /* сколько метров проходит волна за всю сцену */
const DEEP = 1000,
  HITS = [0.1, 0.2, 0.3];
const waveAt = (p: number) => Math.max(0, (p - HITS[0]) / 0.86) * SPEED;

export const seismic: Survey = (s, o) => {
  const group = new THREE.Group(),
    truck = sprite('truck', sizeOf('snd')),
    puff = dust(130),
    ear = spread(Math.max(20, o.a + 20), Math.min(s.W - 20, o.b - 20), 13).filter(
      (x) => Math.abs(x - o.x) > 140,
    ),
    ears = row('geophone', ear, s, 2),
    g0 = s.ground(o.x);
  const front: Node = uniform(0),
    alive: Node = uniform(1);
  /* волна как круг от своего источника. У эха источник зеркальный, а выше линии оно и видно */
  const src: Node = attribute('src', 'vec2'),
    cap: Node = attribute('cap', 'float'),
    side: Node = attribute('edge', 'float'),
    amp: Node = attribute('amp', 'float'),
    r = positionWorld.xy.distance(src);
  let ring: Node = null;
  for (let k = 0; k < 3; k++) {
    const q = front.sub((HITS[k] - HITS[0]) * (SPEED / 0.86)).sub(r),
      one = ramp(-7, 0, q)
        .mul(ramp(58, 0, q))
        .mul(q.div(9).cos().mul(0.35).add(0.65));
    ring = ring ? ring.add(one) : one;
  }
  const power = ring
    .mul(amp)
    .mul(ramp(0, 170, cap))
    .mul(ramp(0, 90, side))
    .mul(ramp(SPEED, 200, front).mul(0.7).add(0.3))
    .mul(alive);
  const m = glow(vec3(0.72, 0.88, 1), power);
  const wave = (x: number, y: number, a: number, limit: (x: number) => number, floor: number) => {
    const g = slab(s, o.a, o.b, floor),
      pos = g.attributes.position,
      src: number[] = [],
      cap: number[] = [],
      edge: number[] = [],
      amp: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      src.push(x, -y);
      cap.push(limit(pos.getX(i)) + pos.getY(i));
      amp.push(a);
      edge.push(Math.min(pos.getX(i) - o.a, o.b - pos.getX(i)));
    }
    g.setAttribute('src', new THREE.Float32BufferAttribute(src, 2));
    g.setAttribute('cap', new THREE.Float32BufferAttribute(cap, 1));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
    g.setAttribute('amp', new THREE.Float32BufferAttribute(amp, 1));
    group.add(add(g, m, ORDER.well + 2));
  };
  wave(o.x, g0, 0.62, () => 1e5, DEEP);
  /* четыре самых ярких линии под грузовиком отвечают */
  const near = o.lines
    .map((l: { s: number; p: number[][] }) => {
      const k = l.p.reduce(
          (b, q, i) => (Math.abs(q[0] - o.x) < Math.abs(l.p[b][0] - o.x) ? i : b),
          0,
        ),
        a = l.p[Math.max(0, k - 3)],
        b = l.p[Math.min(l.p.length - 1, k + 3)];
      return { s: l.s, x: l.p[k][0], y: l.p[k][1], k: (b[1] - a[1]) / (b[0] - a[0] || 1) };
    })
    .filter((l: { s: number; y: number }) => l.s > 0.3 && l.y > g0 + 60)
    .sort((a: { s: number }, b: { s: number }) => b.s - a.s)
    .slice(0, 4);
  for (const l of near) {
    const t = (o.x - l.x + (g0 - l.y) * l.k) / (1 + l.k * l.k),
      fx = l.x + t,
      fy = l.y + t * l.k;
    wave(2 * fx - o.x, 2 * fy - g0, 0.34 * l.s, (x) => l.y + (x - l.x) * l.k, l.y - g0 + 220);
  }
  group.add(ears.mesh, truck.mesh, puff.mesh);
  puff.mesh.position.set(o.x + 6, -g0, 0);
  return {
    group,
    seconds: 4.4,
    where: () => o.x,
    front: waveAt,
    step(p) {
      const last = [...HITS].reverse().find((h) => p >= h) ?? -1,
        after = last < 0 ? 1 : (p - last) * 4.4,
        kick = Math.exp(-after * 9),
        away = clamp01((1 - p) / 0.07);
      truck.put(
        o.x + kick * 3 * Math.sin(time.value * 130),
        g0 - 1 - kick * 5 * Math.abs(Math.sin(after * 22)),
      );
      truck.alpha.value = clamp01(p / 0.05) * away;
      ears.alpha.value = clamp01(p / 0.05) * away;
      puff.born.value = clamp01(after * 1.5);
      front.value = waveAt(p);
      alive.value = away;
      ears.set((i) => {
        const d = Math.abs(ear[i] - o.x),
          hit = front.value - d,
          back = Math.max(
            0,
            ...near.map((l: { y: number; s: number }) => {
              const q = front.value - Math.hypot(d, 2 * (l.y - g0));
              return q > 0 ? l.s * Math.exp(-q / 70) : 0;
            }),
          );
        const shake = (hit > 0 ? Math.exp(-hit / 70) * 0.6 : 0) + back;
        return { lift: Math.abs(Math.sin(time.value * 55 + i)) * 11 * shake, grow: 1 };
      });
    },
  };
};
