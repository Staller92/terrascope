/* собирает кадр: пейзаж, земля, приборы, скважина, раскрытие. Правил не знает, получает готовое */
import * as THREE from 'three/webgpu';
import type { Hole, Reading, Session, ToolId, World } from '../core/types';
import { lamp, opening, time } from './art';
import { buildBodies, buildCrack, loadBodies } from './bodies';
import { buildLand, loadLand } from './land';
import { createAim } from './aim';
import { buildLayer, type Layer } from './marks';
import type { Stage, Tween } from './stage';
import { buildRegion, buildTruth, loadRocks } from './strata';
import { skin } from '../skins/skin';
import { loadGear } from './survey/kit';
import { buildPipe, buildRig, loadRig, pointAt } from './well';

const smooth = (t: number) => t * t * (3 - 2 * t);

export const createShow = (stage: Stage) => {
  let session: Session;
  let land: ReturnType<typeof buildLand> | undefined;
  let rig: THREE.Mesh | undefined;
  const layers = new Map<Reading, Layer>(),
    parts = new Map<Reading, number>(),
    hidden = new Set<ToolId>();
  const aim = createAim();
  let work: Tween | null = null;
  const pipes: ReturnType<typeof buildPipe>[] = [];
  let finds: Promise<void> | undefined;
  stage.onFrame((dt) => {
    land?.follow(stage.center());
    aim.frame(dt, stage.span() / innerWidth, stage.center());
  });
  const settle = () => {
    for (const [o, l] of layers) l.group.visible = !hidden.has(o.id);
  };

  const clear = () => {
    stage.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      const m = o.material as THREE.Material;
      if (!m.userData.keep) m.dispose();
    });
    stage.scene.clear();
  };

  return {
    /* породы и пейзаж нужны сразу, руды догружаются, пока игрок думает */
    async load() {
      await Promise.all([loadRocks(), loadLand(), loadRig(), loadGear(), aim.load()]);
      finds = loadBodies();
    },
    begin(s: Session) {
      session = s;
      clear();
      pipes.length = 0;
      rig = undefined;
      layers.clear();
      parts.clear();
      hidden.clear();
      work = null;
      opening.r.value = 0;
      lamp.power.value = 0;
      stage.calm(0);
      land = buildLand(s.ground, s.W);
      stage.scene.add(
        land.group,
        buildRegion(s),
        ...s.cracks.map((c) => buildCrack(c, s.ground(c.x), s.D, false)),
        aim.build(s),
      );
    },
    /* прибор работает: сцена живёт пару секунд, след под землёй остаётся */
    async read(o: Reading) {
      work?.finish();
      aim.commit(o.id, o.x);
      const layer = buildLayer(session, o),
        act = skin().scene[o.id]!(session, o);
      layers.set(o, layer);
      hidden.delete(o.id);
      layer.show(0);
      act.step(0);
      stage.scene.add(layer.group, act.group);
      settle();
      /* если прибор берёт шире экрана, камера едет за ним */
      const under = o.id === 'cur' || o.id === 'ip' || o.id === 'snd',
        g = session.ground(o.x);
      stage.visit({
        x: o.x,
        wide: 2 * o.half + 240,
        up: 300 - g,
        deep: g + (under ? 830 : 340),
      });
      /* пока ток или волна идут вглубь, порода чуть тише, чтобы их было видно */
      stage.calm(under ? 1 : 0);
      const chase = 2 * o.half > stage.reach() * 0.96;
      const mine = stage.tween(act.seconds, (p) => {
        act.step(p);
        layer.show(p);
        parts.set(o, p);
        if (chase && p < 1) stage.look(act.where(p));
      });
      work = mine;
      await mine.done;
      stage.scene.remove(act.group);
      act.group.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        m.geometry.dispose();
        if (!(m.material as THREE.Material).userData.keep) (m.material as THREE.Material).dispose();
      });
      if (work === mine) {
        work = null;
        stage.visit(null);
        stage.calm(0);
      }
    },
    hurry: () => work?.finish(),
    working: () => !!work,
    part: (o: Reading) => parts.get(o) ?? 0,
    hidden,
    toggle(id: ToolId) {
      if (!hidden.delete(id)) hidden.add(id);
      settle();
    },
    aim: aim.at,
    /* бур идёт вниз с лампой, труба растёт за ним */
    async drill(h: Hole) {
      for (const p of pipes) p.fresh.value = 0;
      const pipe = buildPipe(h);
      pipes.push(pipe);
      if (rig) stage.scene.remove(rig);
      rig = buildRig(h.pts[0][0], session.ground(h.pts[0][0]));
      stage.scene.add(pipe.mesh, rig);
      await stage.tween(1.1 + h.s / 420, (t) => {
        const s = h.s * (t < 0.92 ? (t / 0.92) * 0.97 : 0.97 + 0.03 * smooth((t - 0.92) / 0.08)),
          tip = pointAt(h.pts, s);
        pipe.grown.value = t === 1 ? h.s : s;
        lamp.at.value.set(tip.x, -tip.y);
        lamp.power.value =
          1.5 + 0.25 * Math.sin(time.value * 31) + 0.15 * Math.sin(time.value * 47);
      });
      lamp.power.value = 0.9;
    },
    /* земля раскрывается от найденного места: точные слои, руда, вода, пустоты */
    async reveal(world: World, at: { x: number; y: number }) {
      await finds;
      opening.at.value.set(at.x, -at.y);
      stage.scene.add(
        buildTruth(world),
        ...world.faults.map((f: { x: number; k: number }) =>
          buildCrack(f, session.ground(f.x), session.D, true),
        ),
        buildBodies(world),
      );
      /* показания остаются на панели: рядом с правдой видно, что они говорили */
      await stage.tween(2.6, (t) => {
        opening.r.value = 60 + 4200 * t * t;
        /* у находки остаётся тёплый свет */
        lamp.power.value = session.state === 'won' ? 0.9 - 0.3 * t : 0.9 * (1 - t);
      });
    },
  };
};
