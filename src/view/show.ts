/* собирает кадр: пейзаж, земля, приборы, скважина, раскрытие. Правил не знает, получает готовое */
import * as THREE from 'three/webgpu';
import type { Reading, RelicId, Session, ToolId, World } from '../core/types';
import { lamp, opening } from './art';
import { buildSigns, loadSigns } from './signs';
import { buildBodies, buildCrack, loadBodies } from './bodies';
import { buildLand, loadLand } from './land';
import { scare } from './birds';
import { buildPegs } from './pegs';
import { buildWater, loadWater } from './water';
import { createAim } from './aim';
import { createPole } from './aim/pole';
import type { Column } from './inrock';
import { buildLayer, type Layer } from './marks';
import type { Stage, Tween } from './stage';
import { buildRegion, buildTruth, loadRocks } from './strata';
import { skin } from '../skins/skin';
import { buildFossils, loadFossils } from './fossils';
import { buildTraces } from './traces';
import { loadGear } from './survey/kit';
import { createBoreView } from './bore';
import { loadRig } from './well';

export const createShow = (stage: Stage) => {
  let session: Session;
  let land: ReturnType<typeof buildLand> | undefined,
    water: ReturnType<typeof buildWater> | undefined;
  const layers = new Map<Reading, Layer>(),
    parts = new Map<Reading, number>(),
    hidden = new Set<ToolId>();
  const aim = createAim(),
    pole = createPole(),
    bore = createBoreView(stage);
  /* что спрятано на время прогулки */
  const away = new Set<THREE.Object3D>();
  let walking = false;
  /* вешки на местах съёмок */
  let field = new THREE.Group();
  let signs: ReturnType<typeof buildSigns> | null = null;
  let work: Tween | null = null;
  let finds: Promise<void> | undefined,
    digging: Promise<void> | null = null,
    dug = false;
  let rocks: ReturnType<typeof buildRegion> | null = null,
    drawn = 0;
  let fossils: ReturnType<typeof buildFossils> | null = null,
    traces: ReturnType<typeof buildTraces> | null = null;
  const settleClues = (at: Column) => {
    fossils?.settle(at);
    traces?.settle(at);
  };
  stage.onFrame((dt) => {
    if (rocks && session.known!.turn !== drawn) {
      drawn = session.known!.turn;
      rocks.learn();
    }
    /* слой сдвинулся: всё, что в нём лежит, едет вместе с ним */
    if (rocks?.frame(dt)) settleClues(rocks.column);
    pole.frame(dt);
    const lean = pole.lean(stage.center());
    land?.follow(stage.center(), lean);
    water?.follow(stage.center(), lean);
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
    /* грузим в три захода. Сначала долина: с неё начинает новичок, и она в пять раз легче всего остального */
    async load() {
      await Promise.all([loadLand(), loadWater(), loadSigns()]);
    },
    /* потом земля, приборы и вышка: без них нельзя взять контракт. Руды догружаются, пока игрок думает.
       Не дошло: следующий вызов попробует ещё раз */
    dig: () =>
      (digging ??= Promise.all([
        loadRocks(),
        loadRig(),
        loadGear(),
        aim.load(),
        pole.load(),
        bore.load(),
        loadFossils(),
      ]).then(
        () => {
          dug = true;
          finds = loadBodies();
        },
        (e) => {
          digging = null;
          throw e;
        },
      )),
    dug: () => dug,
    begin(s: Session) {
      session = s;
      stage.stroll(null);
      walking = false;
      away.clear();
      clear();
      layers.clear();
      parts.clear();
      hidden.clear();
      work = null;
      opening.r.value = 0;
      lamp.power.value = 0;
      stage.calm(0);
      land = buildLand(s.ground, s.W);
      water = buildWater(s.ground, s.W);
      stage.scene.add(
        land.group,
        water.group,
        (field = new THREE.Group()),
        (signs = buildSigns(s)),
      );
      rocks = fossils = traces = null;
      /* игрок ещё в долине, и земля под ней не приехала: её здесь и не видно */
      if (!dug) return;
      rocks = buildRegion(s);
      drawn = s.known!.turn;
      fossils = buildFossils(s, rocks.column);
      traces = buildTraces(s.traces);
      traces.settle(rocks.column);
      stage.scene.add(
        rocks.group,
        traces.group,
        fossils.group,
        ...s.cracks.map((c) => buildCrack(c, s.ground(c.x), s.D, false)),
        aim.build(s),
        pole.begin(s.ground),
        bore.begin(s),
      );
    },
    /* прогулка: остаётся только то, что растёт и лежит на земле. Небо тянем выше: на высоком экране его не хватает */
    stroll(on: boolean, sill: number) {
      walking = on;
      if (on) pole.at(null);
      const keep = new Set<THREE.Object3D>([land!.group, water!.group, field, signs!]);
      for (const o of stage.scene.children) {
        if (keep.has(o)) continue;
        if (on) {
          if (o.visible) away.add(o);
          o.visible = false;
        } else if (away.has(o)) o.visible = true;
      }
      if (!on) away.clear();
      for (const o of land!.group.children.slice(0, 2)) o.scale.y = on ? 1.95 : 1;
      stage.stroll(on ? session.ground : null, sill);
    },
    /* игрок вернулся: всё купленное и пробуренное до перерыва уже на местах */
    restore() {
      for (const o of session.readings) {
        const layer = buildLayer(session, o);
        layer.show(1);
        layers.set(o, layer);
        parts.set(o, 1);
        stage.scene.add(layer.group);
        field.add(buildPegs(session, o));
      }
      settle();
      bore.restore(session.holes);
    },
    /* прибор работает: сцена живёт пару секунд, след под землёй остаётся */
    async read(o: Reading) {
      work?.finish();
      aim.commit(o.id, o.x);
      const layer = buildLayer(session, o),
        act = skin().scene[o.id]!(session, o);
      layers.set(o, layer);
      hidden.delete(o.id);
      /* вешки ставят в начале работы: по ним и мерят */
      field.add(buildPegs(session, o));
      if (o.id === 'snd') setTimeout(scare, 500);
      const develop = o.id === 'snd';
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
        /* слои встают на настоящее место вслед за волной */
        if (develop) rocks!.wave = p < 1 ? { x: o.x, far: act.front!(p) } : null;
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
    /* что видно в стене под курсором */
    clue(x: number, y: number) {
      const f = fossils?.at(x, y),
        t = traces?.at(x, y);
      return f ? { fossil: f } : t ? { trace: t.sign } : null;
    },
    take: (id: RelicId, x: number) => fossils?.take(id, x),
    /* верх каждого слоя, как он сейчас нарисован: для подписей */
    column: (x: number) => rocks?.column(x) ?? null,
    aim: aim.at,
    /* куда смотрит игрок: там стоит веха и светит фонарь */
    look: (...to: Parameters<typeof pole.at>) => {
      if (!walking) pole.at(...to);
    },
    bore,
    /* земля раскрывается от найденного места: точные слои, руда, вода, пустоты */
    async reveal(world: World, at: { x: number; y: number }) {
      await finds;
      opening.at.value.set(at.x, -at.y);
      settleClues((x) => [0, 1, 2, 3, 4, 5].map((k) => world.layer(k, x)));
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

export type Show = ReturnType<typeof createShow>;
