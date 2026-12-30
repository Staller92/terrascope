/* радиометрия: вертолёт низко несёт кристалл, из земли к нему летят частицы. Их столько, сколько в показании */
import * as THREE from 'three/webgpu';
import { attribute, uniform, vec3 } from 'three/tsl';
import { ORDER, ramp, time, type Node } from '../art';
import { add, clamp01, ease, glow, rotor, sprite, type Survey } from './kit';

const HEIGHT = 62,
  K = 1.5,
  N = 620;
/* уран, торий, калий */
export const ELEMENTS = ['#eef24a', '#ff8d4a', '#c79bff'];

export const gamma: Survey = (s, o) => {
  const group = new THREE.Group(),
    heli = sprite('heli', K),
    main = rotor(92 * K),
    tail = rotor(11 * K),
    a = o.pts[0][0],
    b = o.pts[o.pts.length - 1][0];
  tail.rotation.z = Math.PI / 2;
  const p: number[] = [],
    spot: number[] = [],
    life: number[] = [],
    tone: number[] = [],
    idx: number[] = [],
    tones = ELEMENTS.map((c) => new THREE.Color(c));
  /* простой повторяемый разброс, чтобы картинка была одинаковой */
  const rnd = (i: number, k: number) => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let i = 0, made = 0; i < N * 6 && made < N; i++) {
    const q = o.pts[Math.floor(rnd(i, 1) * o.pts.length)],
      el = Math.floor(rnd(i, 2) * 3);
    /* обычный фон редкий, повышенный густой */
    if (rnd(i, 3) > 0.1 + 0.42 * Math.max(0, q[1 + el] - 1)) continue;
    const x = q[0] + (rnd(i, 4) - 0.5) * 20,
      g = s.ground(x),
      r = 2.6 + 2.8 * rnd(i, 5);
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      p.push(x + u * r, -g + v * r * 2.1, 0);
      spot.push(u, v);
      life.push(rnd(i, 6), 0.7 + 0.9 * rnd(i, 7), x);
      tone.push(tones[el].r, tones[el].g, tones[el].b);
    }
    idx.push(4 * made, 4 * made + 1, 4 * made + 2, 4 * made + 2, 4 * made + 1, 4 * made + 3);
    made++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('spot', new THREE.Float32BufferAttribute(spot, 2));
  g.setAttribute('life', new THREE.Float32BufferAttribute(life, 3));
  g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 3));
  g.setIndex(idx);
  const hx: Node = uniform(a),
    alive: Node = uniform(1),
    l: Node = attribute('life', 'vec3'),
    q: Node = attribute('spot', 'vec2'),
    age = time.mul(l.y).add(l.x).fract();
  const m = glow(
    attribute('tone', 'vec3'),
    ramp(1, 0.15, q.length())
      .mul(age.mul(Math.PI).sin())
      .mul(ramp(170, 60, l.z.sub(hx).abs()))
      .mul(alive)
      .mul(1.5),
  );
  m.positionNode = (attribute('position', 'vec3') as Node).add(vec3(0, age.mul(150).sub(66), 0));
  group.add(add(g, m, ORDER.rig - 1), heli.mesh, main, tail);
  const where = (t: number) => a - 60 + (b - a + 120) * ease(clamp01((t - 0.03) / 0.94));
  return {
    group,
    seconds: 3.8,
    where,
    step(t) {
      const x = where(t),
        out = clamp01(t / 0.07) * clamp01((1 - t) / 0.07),
        rise = (1 - clamp01(t / 0.1)) * 160 + (1 - clamp01((1 - t) / 0.1)) * 190,
        y = s.ground(x) - HEIGHT - rise + 3 * Math.sin(time.value * 2.3),
        tilt = -0.06;
      heli.alpha.value = out;
      heli.put(x, y, tilt);
      main.position.set(x + 4 * K + 5, -y + 77 * K, 0);
      main.rotation.z = tilt;
      tail.position.set(x - 94 * K + 4, -y + 64 * K + 94 * K * 0.06, 0);
      main.visible = tail.visible = out > 0.5;
      hx.value = x;
      alive.value = out;
    },
  };
};
