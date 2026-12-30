/* наведение: что показать, пока игрок выбирает место, и как это превращается в работающий прибор */
import * as THREE from 'three/webgpu';
import { positionWorld, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import type { Session, ToolId } from '../../core/types';
import { skin } from '../../skins/skin';
import { keep, material, ORDER, picture, ramp, time, type Node } from '../art';
import { STILL } from '../stage';
import { buildBeam, knob } from './beam';

export type AimKind = 'corridor' | 'points' | 'field' | 'wave';
/* рисунок, техника голограммой и где она ждёт. Лежит в облике: мод может заменить */
export interface AimLook {
  kind: AimKind;
  gear: string;
  size: number;
  /* с какого места прибор начнёт работу: доля участка от левого края и высота */
  from: number;
  lift: number;
  /* сколько точек, электродов или геофонов. Ноль: через step метров */
  count: number;
  step?: number;
  reach: number;
}
const KINDS: AimKind[] = ['corridor', 'points', 'field', 'wave'];
/* верх и низ скобок над землёй */
const BOX: Record<AimKind, [number, number]> = {
  corridor: [196, -26],
  points: [92, -34],
  field: [66, -64],
  wave: [120, -64],
};

export const createAim = () => {
  const ghosts = new Map<string, { mesh: THREE.Mesh; show: Node }>();
  let session: Session | null = null,
    group = new THREE.Group(),
    want: { id: ToolId; x: number } | null = null,
    rest = 0,
    locked = 0;

  /* голограмма: силуэт техники цветом прибора, по нему бегут строки развёртки */
  const ghost = async (id: string, look: AimLook) => {
    if (ghosts.has(id)) return;
    const [w, high, low, cx] = skin().frame[look.gear],
      show: Node = uniform(0),
      map = await picture(`gear/${look.gear}`),
      t: Node = texture(map, vec2(uv().x, uv().y.oneMinus())),
      light = t.rgb.dot(vec3(0.35, 0.5, 0.15)),
      scan = positionWorld.y.div(knob.px.mul(3)).sub(time.mul(5)).fract().sub(0.5).abs(),
      bar = ramp(0.1, 0, uv().y.sub(time.mul(0.55).fract()).abs());
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w * look.size, (high + low) * look.size).translate(
        cx * look.size,
        ((high - low) / 2) * look.size,
        0,
      ),
      keep(
        material(
          vec3(knob.tone).mul(light.mul(1.5).add(0.45)).add(bar.mul(0.5)),
          t.a.mul(scan.mul(0.55).add(0.62)).mul(show).mul(knob.on),
        ),
      ),
    );
    m.renderOrder = ORDER.rig + 3;
    m.frustumCulled = false;
    ghosts.set(id, { mesh: m, show });
    group.add(m);
  };

  return {
    async load() {
      await Promise.all(Object.entries(skin().aim).map(([id, look]) => ghost(id, look as AimLook)));
    },
    build(s: Session) {
      session = s;
      want = null;
      knob.on.value = knob.lock.value = 0;
      group = new THREE.Group();
      const beam = buildBeam(s);
      beam.renderOrder = ORDER.field + 4;
      group.add(beam, ...[...ghosts.values()].map((g) => g.mesh));
      return group;
    },
    at(v: { id: ToolId; x: number } | null) {
      if (locked > 0) return;
      if (v && (!want || want.id !== v.id || Math.abs(want.x - v.x) > 1)) rest = 0;
      want = v;
    },
    /* место подтверждено: скобки схлопываются со вспышкой, голограмма уступает место технике */
    commit(id: ToolId, x: number) {
      want = { id, x };
      locked = STILL ? 0 : 0.55;
      if (STILL) want = null;
    },
    frame(dt: number, px: number, center: number) {
      if (!session) return;
      const fast = STILL ? 1 : Math.min(1, dt * 14),
        slow = STILL ? 1 : Math.min(1, dt * 8);
      const go = (k: Node, v: number, s = slow) => (k.value += (v - k.value) * s);
      rest += dt;
      if (locked > 0) {
        locked -= dt;
        if (locked <= 0) want = null;
      }
      group.visible = !!want || knob.on.value > 0.01;
      knob.px.value = px;
      go(knob.on, want && !(locked > 0 && locked < 0.3) ? 1 : 0, locked > 0 ? slow * 0.8 : slow);
      go(knob.lock, locked > 0 ? 1 : 0, fast);
      go(knob.still, STILL || rest > 0.16 ? 1 : 0);
      if (!want) return;
      const look = skin().aim[want.id]!,
        half = session.half(want.id),
        a = Math.max(0, want.x - half),
        b = Math.min(session.W, want.x + half),
        /* участок только что появился: ставим сразу, а не тянем через всю карту */
        first = knob.on.value < 0.06,
        speed = first ? 1 : fast;
      go(knob.a, a, speed);
      go(knob.b, b, speed);
      go(knob.gap, look.count ? (b - a) / (look.count - 1) : look.step!, first ? 1 : slow);
      go(knob.lift, look.lift + 62, first ? 1 : slow);
      go(knob.reach, look.reach, first ? 1 : slow);
      go(knob.top, BOX[look.kind][0], first ? 1 : slow);
      go(knob.floor, BOX[look.kind][1], first ? 1 : slow);
      go(knob.eye, center * 0.55 + want.x * 0.45);
      for (const k of KINDS) go(knob[k], k === look.kind ? 1 : 0, first ? 1 : slow);
      const tone = new THREE.Color(skin().tone[want.id]);
      (knob.tone.value as THREE.Color).lerp(tone, first ? 1 : slow);
      for (const [id, g] of ghosts) {
        go(g.show, id === want.id ? 1 : 0, first ? 1 : fast);
        if (id !== want.id) continue;
        const x = knob.a.value + (knob.b.value - knob.a.value) * look.from,
          bob = look.lift && !STILL ? 4 * Math.sin(time.value * 2.6) : 0;
        g.mesh.position.set(
          x,
          -session.ground(Math.min(session.W, Math.max(0, x))) + look.lift + bob,
          0,
        );
      }
    },
  };
};
