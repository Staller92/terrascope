/* что остаётся под землёй после съёмки. Только то, что пришло из сессии.
   shown идёт от 0 до 1, пока прибор работает: след проявляется вместе со сценой */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, positionWorld, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import type { Reading, Session, ToolId } from '../core/types';
import { skin } from '../skins/skin';
import { material, noise, ORDER, ramp, time, type Node } from './art';
import { ribbon } from './ribbon';
import { ELEMENTS } from './survey/gamma';
import { soilStep } from './survey/soil';
import { waveAt } from './survey/seismic';

const rgb = (hex: string) => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};
const put = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return mesh;
};
export interface Layer {
  group: THREE.Group;
  show: (p: number) => void;
}

/* ERT и IP: широкое размытое пятно сигнала. Это не тело, а место, где земля отвечает иначе.
   ERT проявляется сверху вниз вслед за током, IP вспыхивает после выключения и медленно гаснет до ровного */
const field = (s: Session, o: Reading): Layer => {
  const ip = o.id === 'ip',
    half = THREE.DataUtils.toHalfFloat,
    data = new Uint16Array(o.v.length * 4);
  for (let i = 0; i < o.v.length; i++) {
    const ok = Number.isFinite(o.v[i]);
    data.set([half(ok ? o.v[i] : 0), half(ok ? 1 : 0), 0, half(1)], i * 4);
  }
  const t = new THREE.DataTexture(data, o.nx, o.ny, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const wide = (o.nx - 1) * o.st,
    tall = (o.ny - 1) * o.st,
    g = new THREE.PlaneGeometry(wide, tall, 80, 1),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    p.setY(i, p.getY(i) - tall / 2 - s.ground(p.getX(i) + o.gx + wide / 2));
  const front: Node = uniform(1e4),
    flash: Node = uniform(0),
    born: Node = uniform(1),
    at = vec2(uv().x, uv().y.oneMinus()),
    /* край пятна плывёт: у сигнала нет чёткой границы */
    drift = vec2(noise(210, positionWorld.xy.add(time.mul(3))).r, noise(170).g)
      .sub(0.5)
      .mul(0.05),
    cell: Node = texture(
      t,
      at
        .add(drift)
        .mul(vec2(1 - 1 / o.nx, 1 - 1 / o.ny))
        .add(vec2(0.5 / o.nx, 0.5 / o.ny)),
    ),
    v = cell.r,
    a = v.abs(),
    deep = at.y.mul(tall),
    /* по краям съёмка достаёт мельче: там сигнал сходит на нет, а не обрывается */
    reach = float(o.half + 17)
      .sub(positionWorld.x.sub(uniform(o.x)).abs())
      .mul(2.4)
      .sub(deep),
    seen = ramp(0.2, 0.9, cell.g)
      .mul(ramp(-20, 130, reach))
      .mul(ramp(1, 0.86, at.y));
  let color: Node, alpha: Node;
  if (ip) {
    const grain = noise(34).r.mul(0.6).add(noise(13).b.mul(0.4)),
      k = ramp(0.06, 0.62, a),
      breath = time.mul(0.9).sin().mul(0.05).add(0.95);
    color = mix(vec3(0.42, 0.03, 0.34), vec3(1, 0.34, 0.8), k.mul(0.8).add(grain.mul(0.35))).add(
      flash.mul(0.7).mul(k),
    );
    alpha = k
      .mul(0.5)
      .mul(grain.mul(0.9).add(0.5))
      .mul(breath)
      .add(flash.mul(k).mul(0.5))
      .mul(born);
  } else {
    const step = a.mul(5),
      ring = step.fract().sub(0.5).abs().sub(0.5).abs().div(step.fwidth().max(0.001)),
      contour = ramp(1.5, 0.2, ring).mul(ramp(0.17, 0.24, a)),
      cold = mix(vec3(0.02, 0.3, 0.74), vec3(0.32, 0.88, 1), ramp(0.15, 0.7, a)),
      warm = mix(vec3(0.62, 0.15, 0.02), vec3(1, 0.62, 0.2), ramp(0.15, 0.7, a)),
      hot = ramp(90, 0, front.sub(deep)).mul(ramp(0.05, 0.3, a));
    color = mix(warm, cold, ramp(-0.03, 0.03, v))
      .add(contour.mul(0.1))
      .add(hot.mul(0.5));
    alpha = ramp(0.08, 0.6, a)
      .mul(0.62)
      .add(contour.mul(0.16))
      .add(hot.mul(0.25))
      .mul(ramp(0, 26, front.sub(deep)));
  }
  const m = put(g, material(color, alpha.min(1).mul(seen)), ORDER.field + (ip ? 1 : 0));
  m.position.x = o.gx + wide / 2;
  const group = new THREE.Group();
  group.add(m);
  return {
    group,
    show(q) {
      front.value = q >= 1 ? 1e4 : Math.max(0, (q - 0.2) / 0.74) * tall;
      const after = Math.min(1, Math.max(0, (q - 0.57) / 0.43));
      born.value = Math.min(1, after * 6);
      flash.value = q < 0.57 ? 0 : (1 - after) ** 1.5;
    },
  };
};

/* сейсмика: линия загорается, когда до неё доходит волна */
const echoes = (s: Session, o: Reading): Layer => {
  const group = new THREE.Group(),
    front: Node = uniform(1e4),
    src: Node = vec2(uniform(o.x), uniform(-s.ground(o.x)));
  const d: Node = (attribute('off', 'float') as Node).abs(),
    amp: Node = attribute('amp', 'float'),
    gone = front.sub(positionWorld.xy.distance(src)),
    lit = ramp(150, 0, gone).mul(ramp(-4, 4, gone)),
    core = ramp(1.5, 0, d.sub(amp.mul(1.3).add(0.7)));
  const m = material(
    mix(vec3(0.003, 0.007, 0.012), vec3(0.86, 0.93, 1).mul(amp.mul(0.45).add(0.6)).add(lit), core),
    core
      .mul(amp.mul(0.7).add(0.3))
      .max(ramp(11, 2, d).mul(0.55))
      .max(lit.mul(ramp(20, 0, d)))
      .mul(ramp(-4, 6, gone)),
  );
  for (const l of o.lines) {
    if (l.s <= 0.15) continue;
    const { geometry } = ribbon(l.p, 20),
      n = geometry.attributes.position.count;
    geometry.setAttribute('amp', new THREE.BufferAttribute(new Float32Array(n).fill(l.s), 1));
    group.add(put(geometry, m, ORDER.mark));
  }
  return { group, show: (p) => (front.value = p >= 1 ? 1e4 : waveAt(p)) };
};

/* геохимия: пузырьки с почвой над точками. Цвет и размер это во сколько раз следов больше обычного */
const HOT = ['#9fb08a', '#dfe65a', '#ffb636', '#ff5f36'];
const vials = (s: Session, o: Reading): Layer => {
  const n = o.pts.length,
    q: Node = uv().sub(0.5).mul(2),
    r = q.length(),
    tone: Node = attribute('tone', 'vec3'),
    shine = ramp(0.34, 0.1, q.sub(vec2(-0.3, 0.34)).length()),
    ball = ramp(0.8, 0.74, r),
    g = new THREE.PlaneGeometry(34, 34);
  const color = mix(
    vec3(0.012, 0.012, 0.01),
    tone.mul(ramp(1.1, -0.5, r).mul(0.75).add(0.35)).add(shine.mul(0.7)),
    ball,
  );
  const mesh = new THREE.InstancedMesh(g, material(color, ramp(1, 0.93, r)), n);
  g.setAttribute(
    'tone',
    new THREE.InstancedBufferAttribute(
      new Float32Array(
        o.pts.flatMap((p: number[]) => {
          const c = new THREE.Color(HOT[p[1] < 1.6 ? 0 : p[1] < 2.6 ? 1 : p[1] < 4.5 ? 2 : 3]);
          return [c.r, c.g, c.b];
        }),
      ),
      3,
    ),
  );
  mesh.renderOrder = ORDER.rig - 2;
  mesh.frustumCulled = false;
  const t = new THREE.Matrix4(),
    group = new THREE.Group();
  group.add(mesh);
  return {
    group,
    show(p) {
      const u = p >= 1 ? 1e3 : soilStep(p, n);
      o.pts.forEach(([x, v]: number[], i: number) => {
        const k = Math.min(1, Math.max(0, (u - i - 0.72) * 4)),
          size =
            (0.55 + 0.62 * Math.min(1, Math.max(0, (v - 1) / 4))) *
            k *
            (1 + 0.5 * Math.sin(k * Math.PI));
        t.makeScale(size || 0.001, size || 0.001, 1).setPosition(x, -s.ground(x) + 13, 0);
        mesh.setMatrixAt(i, t);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
};

/* радиометрия: полоса на земле светится тем элементом, которого больше обычного */
const strip = (s: Session, o: Reading): Layer => {
  const pts = o.pts.map((p: number[]) => [p[0], s.ground(p[0]) + 3]),
    { geometry } = ribbon(pts, 26),
    tone: number[] = [],
    power: number[] = [];
  for (const p of o.pts) {
    const k = p.slice(1).reduce((b: number, v: number, i: number) => (v > p[1 + b] ? i : b), 0),
      c = new THREE.Color(ELEMENTS[k]);
    for (let i = 0; i < 2; i++) {
      tone.push(c.r, c.g, c.b);
      power.push(Math.min(1, Math.max(0, (p[1 + k] - 1.5) / 2.2)));
    }
  }
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 3));
  geometry.setAttribute('power', new THREE.Float32BufferAttribute(power, 1));
  const front: Node = uniform(1e5),
    d: Node = (attribute('off', 'float') as Node).abs(),
    w: Node = attribute('power', 'float'),
    a = o.pts[0][0],
    b = o.pts[o.pts.length - 1][0];
  const m = material(
    (attribute('tone', 'vec3') as Node).add(ramp(7, 0, d).mul(0.3)),
    ramp(26, 0, d)
      .pow(2)
      .mul(0.7)
      .add(ramp(6, 3, d))
      .min(1)
      .mul(w)
      .mul(ramp(-40, 20, front.sub(positionWorld.x))),
  );
  const group = new THREE.Group();
  group.add(put(geometry, m, ORDER.field + 2));
  return { group, show: (p) => (front.value = p >= 1 ? 1e5 : a - 60 + (b - a + 120) * p) };
};

/* основные следы. Магнитка и гравика под землёй ничего не рисуют: их ответ это кривая на графике */
export const TRACES: Partial<Record<ToolId, (s: Session, o: Reading) => Layer>> = {
  cur: field,
  ip: field,
  snd: echoes,
  soil: vials,
  rad: strip,
};
export const buildLayer = (s: Session, o: Reading): Layer =>
  skin().trace[o.id]?.(s, o) ?? { group: new THREE.Group(), show: () => {} };
