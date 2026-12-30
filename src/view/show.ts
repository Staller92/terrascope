/* собирает кадр: пейзаж, земля, приборы, скважина, раскрытие. Правил не знает, получает готовое */
import * as THREE from 'three/webgpu';
import type { Hole, Reading, Session, World } from '../core/types';
import { lamp, opening, time } from './art';
import { buildBodies, buildCrack, loadBodies } from './bodies';
import { buildLand, loadLand } from './land';
import { buildReading } from './marks';
import type { Stage } from './stage';
import { buildRegion, buildTruth, loadRocks } from './strata';
import { buildPipe, buildRig, loadRig, pointAt } from './well';

const smooth = (t: number) => t * t * (3 - 2 * t);

export const createShow = (stage: Stage) => {
  let session: Session;
  let land: ReturnType<typeof buildLand> | undefined;
  let rig: THREE.Mesh | undefined;
  let readings = new THREE.Group();
  const pipes: ReturnType<typeof buildPipe>[] = [];
  let finds: Promise<void> | undefined;
  stage.onFrame(() => land?.follow(stage.center()));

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
      await Promise.all([loadRocks(), loadLand(), loadRig()]);
      finds = loadBodies();
    },
    begin(s: Session) {
      session = s;
      clear();
      pipes.length = 0;
      rig = undefined;
      readings = new THREE.Group();
      opening.r.value = 0;
      lamp.power.value = 0;
      stage.calm(0);
      land = buildLand(s.ground, s.W);
      stage.scene.add(
        land.group,
        buildRegion(s),
        ...s.cracks.map((c) => buildCrack(c, s.ground(c.x), s.D, false)),
        readings,
      );
    },
    read(o: Reading) {
      readings.add(buildReading(session, o));
      stage.calm(1);
    },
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
      stage.calm(0);
      readings.visible = false;
      await stage.tween(2.6, (t) => {
        opening.r.value = 60 + 4200 * t * t;
        /* у находки остаётся тёплый свет */
        lamp.power.value = session.state === 'won' ? 0.9 - 0.3 * t : 0.9 * (1 - t);
      });
    },
  };
};
