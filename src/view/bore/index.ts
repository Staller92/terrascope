/* ═══ СПУСК ═══ всё, что видно, пока идёт бурение: труба растёт, долото крутится, летит шлам, бьёт радар.
   Правил не знает: смотрит на живую скважину и показывает её */
import * as THREE from 'three/webgpu';
import type { Bore, Hole, Session } from '../../core/types';
import { grip } from '../../content/rocks';
import { lengthOf } from '../../core/well';
import { skin } from '../../skins/skin';
import { lamp, night, ORDER, time } from '../art';
import { scare } from '../birds';
import type { Stage } from '../stage';
import { buildPipe, buildRig } from '../well';
import { createBit } from './bit';
import { createCracks } from './cracks';
import { createMotes } from './motes';
import { createRadar } from './radar';

/* цвет шлама по породе: суглинок, глина, песчаник, сланец, известняк, гранит */
const DUST = ['#6b4a30', '#9a4630', '#d39a57', '#8d8a9a', '#dcc89d', '#8f8b86'].map(
  (c) => new THREE.Color(c),
);
const SPARK = new THREE.Color('#ffb04a'),
  BLUE = new THREE.Color('#6fd0e8'),
  BLACK = new THREE.Color('#1c1a1e'),
  GOLD = new THREE.Color('#ffc65c');
/* как сильно порода трескается: на ходу, в базальте, на стоянке */
const BITE = { run: 0.75, grind: 1.25, wait: 0.2, still: 0 };

export type Mood = 'run' | 'wait' | 'grind' | 'still';
export const createBoreView = (stage: Stage) => {
  const bit = createBit(),
    glow = createMotes(true, ORDER.mark + 2),
    dust = createMotes(false, ORDER.well + 2),
    radar = createRadar(glow),
    cracks = createCracks();
  let session: Session | null = null,
    B: Bore | null = null,
    pipe: ReturnType<typeof buildPipe> | null = null,
    rig: THREE.Mesh | null = null,
    group = new THREE.Group(),
    mood: Mood = 'still',
    due = 0,
    dark = 0,
    flood = 0,
    flow = 0,
    power = 0;
  const old: ReturnType<typeof buildPipe>[] = [];

  const lay = () => {
    if (!B) return;
    const pts = [...B.pts, ...B.route.pts.slice(1)];
    if (pipe) group.remove(pipe.mesh);
    const mud = pipe?.mud.value,
      run = pipe?.run.value ?? 0;
    pipe = buildPipe({ pts, s: B.s });
    if (mud) (pipe.mud.value as THREE.Color).copy(mud);
    pipe.run.value = run;
    pipe.grown.value = Math.max(0, B.s - 8);
    group.add(pipe.mesh);
  };
  /* долото твёрдое: на изгибе лежит по хорде, а не по касательной */
  const lean = () => {
    const P = B!.pts,
      b = P[P.length - 1];
    let i = P.length - 1;
    while (i && Math.hypot(P[i][0] - b[0], P[i][1] - b[1]) < 64) i--;
    return P.length > 1 ? Math.atan2(b[0] - P[i][0], b[1] - P[i][1]) : 0;
  };
  const puff = (n: number, color: THREE.Color, k = 1) => {
    if (!B) return;
    const { x, y, t } = B.tip;
    for (let i = 0; i < n; i++) {
      const a = (Math.random() - 0.5) * 2,
        side = Math.sign(a) * (9 + 7 * Math.random());
      dust.add({
        x: x + side * Math.cos(t),
        y: y - 4 * Math.random(),
        vx: Math.sin(t) * -60 * k + a * 10,
        vy: -(70 + 90 * Math.random()) * k,
        max: 0.5 + 0.7 * Math.random(),
        size: 0.8 + 1.7 * Math.random(),
        color: color.clone().multiplyScalar(0.7 + 0.6 * Math.random()),
        power: 0.9,
        drag: 0.7,
      });
    }
  };
  const burst = (n: number, color: THREE.Color, v: number, size = 2.4, max = 1) => {
    if (!B) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        s = v * (0.25 + 0.75 * Math.random());
      glow.add({
        x: B.tip.x,
        y: B.tip.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        max: max * (0.4 + 0.6 * Math.random()),
        size: size * (0.5 + Math.random()),
        color,
        drag: 2.6,
        fall: 40,
      });
    }
  };

  stage.onFrame((dt) => {
    if (!session) return;
    const live = B && mood !== 'still';
    dark += ((live ? 1 : 0) - dark) * Math.min(1, dt * 1.7);
    /* у поверхности ещё день */
    const deep = B ? Math.min(1, Math.max(0, (B.s - 30) / 130)) : 1;
    night.value = dark * deep;
    if (B && pipe) {
      const x = B.tip.x + Math.sin(B.tip.t) * B.rest,
        y = B.tip.y + Math.cos(B.tip.t) * B.rest,
        rock = B.core[B.core.length - 1]?.c ?? 0,
        sign = B.signs[B.signs.length - 1];
      pipe.grown.value = Math.max(0, B.s + B.rest - 8);
      /* шлам идёт, пока долото крутится, и цвет догоняет породу не сразу: вынос всегда чуть запаздывает */
      const go = mood === 'run' ? 1 : mood === 'grind' ? 0.45 : 0;
      (pipe.mud.value as THREE.Color).lerp(
        typeof rock === 'number' ? DUST[rock] : BLACK,
        Math.min(1, dt * 1.6),
      );
      pipe.load.value += (Math.max(0.35, go) - pipe.load.value) * Math.min(1, dt * 2.5);
      flow += (go * 95 - flow) * Math.min(1, dt * 3);
      pipe.run.value += flow * dt;
      pipe.flood.value += (flood - pipe.flood.value) * Math.min(1, dt * 1.3);
      /* чем крепче порода, тем сильнее бьёт долото, медленнее крутится и горячее зубья */
      const hard = grip(rock),
        beat = live && (mood === 'run' || mood === 'grind') ? 0.16 + 0.75 * hard : 0;
      bit.place(
        x + Math.sin(time.value * 67) * beat * 0.55,
        y + Math.sin(time.value * 83) * beat * 0.7,
        lean(),
      );
      bit.mesh.visible = B.s > 4;
      bit.frame(
        dt,
        mood === 'run' ? 1.9 - 0.8 * hard : mood === 'grind' ? 2.4 : mood === 'wait' ? 0.22 : 0,
        mood === 'grind' ? 1 : mood === 'run' ? 0.5 * hard * hard : 0,
      );
      lamp.at.value.set(x, -y - 6);
      const want = !live ? 0.9 : mood === 'grind' ? 2.4 : 1.55;
      power += (want - power) * Math.min(1, dt * 4);
      lamp.power.value =
        power + (live ? 0.18 * Math.sin(time.value * 31) + 0.1 * Math.sin(time.value * 47) : 0);
      due += dt;
      if (due > 0.035 && live) {
        due = 0;
        if (mood === 'run' || mood === 'grind') {
          puff(mood === 'grind' ? 1 : 3, typeof rock === 'number' ? DUST[rock] : BLACK);
          /* в крепкой породе зубья высекают искры */
          if (Math.random() < (hard - 0.4) * 0.5) burst(2, SPARK, 90, 1, 0.35);
          if (sign && sign.wet > 0.15 && Math.random() < sign.wet) puff(2, BLUE, 1.2);
          /* вкрапления руды летят вместе со шламом и светятся */
          if (sign && Math.random() < sign.ore * 0.9)
            glow.add({
              x: x + (Math.random() - 0.5) * 26,
              y: y - 6,
              vx: (Math.random() - 0.5) * 18,
              vy: -(60 + 70 * Math.random()),
              max: 1.1,
              size: 1.6 + 1.6 * Math.random(),
              color: new THREE.Color(skin().spark[session!.mineral]),
              drag: 0.5,
            });
        }
        if (mood === 'grind') {
          burst(4, SPARK, 150, 1.5, 0.5);
          stage.shake(2.2);
        }
      }
    }
    cracks.frame(
      dt,
      B?.tip.x ?? 0,
      B ? B.tip.y + Math.cos(B.tip.t) * B.rest : 0,
      live && B.s > 26 ? BITE[mood] : 0,
    );
    radar.frame(dt, live ? B : null);
    glow.frame(dt);
    dust.frame(dt);
  });

  return {
    load: () => bit.load(),
    begin(s: Session) {
      session = s;
      B = null;
      pipe = rig = null;
      old.length = 0;
      mood = 'still';
      flood = 0;
      dark = night.value = 0;
      glow.clear();
      dust.clear();
      cracks.clear();
      group = new THREE.Group();
      group.add(radar.mesh, ...cracks.meshes, dust.mesh, glow.mesh);
      return group;
    },
    /* скважины, пробуренные до перерыва: стволы стоят на местах, последняя под вышкой */
    restore(holes: (Pick<Hole, 'pts'> & Partial<Pick<Hole, 'branches'>>)[]) {
      for (const h of holes) {
        for (const q of [...(h.branches ?? []), h]) {
          const p = buildPipe({ pts: q.pts, s: lengthOf(q.pts) });
          p.fresh.value = 0;
          old.push(p);
          group.add(p.mesh);
        }
        const [x] = h.pts[0];
        if (rig) group.remove(rig);
        rig = buildRig(x, session!.ground(x));
        group.add(rig);
      }
    },
    /* вышка встаёт на место, первая труба уходит в землю */
    open(b: Bore) {
      for (const p of old) p.fresh.value = 0;
      if (pipe) {
        pipe.fresh.value = 0;
        old.push(pipe);
        pipe = null;
      }
      B = b;
      flood = 0;
      if (rig) group.remove(rig);
      rig = buildRig(b.pts[0][0], session!.ground(b.pts[0][0]));
      group.add(rig, bit.mesh);
      lay();
      mood = 'run';
      scare();
      radar.set(1);
    },
    /* новый план. Если ушли вбок, прежний ствол остаётся тусклым */
    turn(side: boolean) {
      if (side && pipe) {
        pipe.fresh.value = 0;
        old.push(pipe);
        pipe = null;
      }
      flood = 0;
      lay();
    },
    mood: (m: Mood) => (mood = m),
    ping: radar.ping,
    drown() {
      flood = 260;
      stage.shake(9);
      if (B) cracks.ring(B.tip.x, B.tip.y, BLUE, 190);
      for (let i = 0; i < 5; i++) puff(14, BLUE, 1.6);
    },
    fall() {
      stage.shake(16);
      for (let i = 0; i < 4; i++) puff(12, BLACK, 0.8);
    },
    knock() {
      stage.shake(12);
      if (B) cracks.ring(B.tip.x, B.tip.y, SPARK, 120);
      burst(60, SPARK, 260, 2, 0.7);
    },
    /* попутная находка: блеснуло, и дальше */
    gleam() {
      stage.shake(5);
      power = 4;
      if (B) cracks.ring(B.tip.x, B.tip.y, GOLD, 170);
      burst(46, GOLD, 210, 2.6, 1.3);
    },
    flare() {
      stage.shake(10);
      power = 7;
      if (B) cracks.ring(B.tip.x, B.tip.y, new THREE.Color(skin().spark[session!.mineral]), 560);
      burst(150, new THREE.Color(skin().spark[session!.mineral]), 330, 3.6, 1.8);
      burst(50, new THREE.Color('#fff2d0'), 200, 2.4, 1.2);
    },
    close() {
      if (!B || !pipe) return;
      /* долото доходит до конца ствола и остаётся там */
      const { x, y, t } = B.tip;
      B.route = { ...B.route, pts: [] };
      lay();
      pipe!.grown.value = B.s;
      bit.place(x, y, t);
      B = null;
      radar.set(0);
      mood = 'still';
    },
  };
};
