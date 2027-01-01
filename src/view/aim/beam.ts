/* наведение прибора: тонкие светящиеся линии вместо рамки. Образец автора: art/refs/concept-aim.jpg.
   Четыре рисунка лежат в одном шейдере, поэтому один плавно перетекает в другой.
   Всё, что под землёй, гаснет с глубиной и к краям: резких границ нет */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, positionWorld, step, uniform, vec2, vec3 } from 'three/tsl';
import type { Session } from '../../core/types';
import { keep, material, noise, ramp, time, type Node } from '../art';

export const UP = 230,
  DOWN = 920;
const num = (v: number): Node => uniform(v);
/* ручки: место, вес каждого рисунка, масштаб экрана */
export const knob = {
  a: num(0),
  b: num(1),
  on: num(0),
  lock: num(0) /* 1, когда место подтверждено */,
  still: num(0) /* 1, когда курсор замер: скобки сходятся */,
  corridor: num(0),
  points: num(0),
  field: num(0),
  wave: num(0),
  gap: num(100) /* шаг точек, электродов или геофонов */,
  lift: num(100) /* высота полёта */,
  top: num(60),
  floor: num(-40) /* верх и низ скобок над землёй */,
  reach: num(600) /* до какой глубины слышит */,
  px: num(2) /* метров в точке экрана */,
  eye: num(2000) /* куда сходятся линии сетки */,
  tone: uniform(new THREE.Color('#ffffff')) as Node,
};

/* линия толщиной в точку экрана с мягким сиянием */
const line = (d: Node, w = 1): Node => {
  const u = d.abs().div(knob.px).div(w);
  return ramp(1.35, 0.35, u).add(u.mul(-0.2).exp().mul(0.2));
};
/* расстояние до ближайшей черты сетки */
const grid = (v: Node, gap: number): Node => v.div(gap).add(0.5).fract().sub(0.5).abs().mul(gap);
/* чем ближе камера, тем мельче деления */
const finer = (draw: (gap: number) => Node): Node =>
  draw(200)
    .add(
      draw(100)
        .mul(ramp(2.1, 1.3, knob.px))
        .mul(0.7),
    )
    .add(
      draw(50)
        .mul(ramp(1.05, 0.65, knob.px))
        .mul(0.5),
    )
    .add(
      draw(25)
        .mul(ramp(0.55, 0.32, knob.px))
        .mul(0.4),
    );

const draw = () => {
  const k = knob,
    h: Node = attribute('h', 'float'),
    x: Node = positionWorld.x,
    mid = k.a.add(k.b).div(2),
    half = k.b.sub(k.a).div(2),
    dx = x.sub(mid),
    deep = h.negate().max(0),
    under = step(h, 0),
    side = ramp(-2, 70, half.sub(dx.abs())),
    pulse = time.mul(0.22).fract();

  /* сетка на лугу. Луг уходит к горизонту на 210 м вверх, поэтому дальние клетки ниже и уже */
  const v = h.div(210).clamp(0, 0.6),
    far = v.div(v.oneMinus()).mul(1778),
    wide = k.eye.add(x.sub(k.eye).div(v.oneMinus())).sub(mid),
    inside = half.sub(wide.abs()),
    squash = float(210 * 1778).div(far.add(1778).pow(2)),
    BACK = 800,
    ground = step(0, h)
      .mul(ramp(-1, 1, inside))
      .mul(ramp(BACK + 6, BACK - 2, far));
  const cells = finer((g) =>
      line(grid(wide, g).mul(v.oneMinus())).add(line(grid(far, g).mul(squash))),
    ),
    /* рамки нет: по краям горят только углы */
    corner = line(inside.mul(v.oneMinus()), 1.5)
      .mul(ramp(150, 90, far).max(ramp(BACK - 190, BACK - 120, far)))
      .add(line(float(BACK).sub(far).mul(squash), 1.5).mul(ramp(130, 80, inside)))
      .add(line(h, 1.5).mul(ramp(130, 80, inside))),
    sweep = wide.sub(pulse.mul(2).sub(1).mul(half)).div(46).pow(2).negate().exp();
  const carpet = cells
    .mul(
      ramp(BACK * 1.25, 0, far)
        .mul(0.42)
        .add(0.1),
    )
    .add(corner.mul(0.95))
    .add(sweep.mul(0.2))
    .mul(ground);

  /* путь полёта: бегущий пунктир */
  const path = line(h.sub(k.lift), 1.1)
    .mul(step(0.45, x.div(k.px.mul(17)).sub(time.mul(1.3)).fract()))
    .mul(side)
    .mul(0.85);

  /* точки замера вдоль рельефа. По ним пробегает свет */
  const n = dx.add(half).div(k.gap),
    near = n.add(0.5).floor().clamp(0, half.mul(2).div(k.gap).add(0.02).floor()),
    spot = vec2(n.sub(near).mul(k.gap), h.sub(k.px.mul(9)))
      .length()
      .div(k.px),
    turn = near.mul(k.gap).div(half.mul(2)).sub(pulse.mul(1.2)).div(0.09).pow(2).negate().exp(),
    size = turn.mul(2).add(k.gap.div(k.px).mul(0.32).min(7.5)),
    ring = ramp(1.5, 0.4, spot.sub(size).abs()).add(ramp(1.1, 0.2, spot.div(size.mul(0.42)))),
    halo = spot.div(size).mul(-1.1).exp().mul(turn.mul(0.9).add(0.25)),
    marks = ring.add(halo).add(
      line(h.sub(k.px.mul(9)))
        .mul(0.4)
        .mul(side),
    );

  /* скобки по углам: сходятся, когда курсор замер, и вспыхивают при подтверждении */
  const loose = k.still.oneMinus().mul(13).sub(k.lock.mul(6)).mul(k.px),
    arm = k.px.mul(24),
    cx = dx.abs().sub(half.add(loose)),
    hook = (dy: Node): Node =>
      line(dy, 1.5)
        .mul(step(cx, k.px))
        .mul(step(arm.negate(), cx))
        .add(line(cx, 1.5).mul(step(dy, k.px)).mul(step(arm.negate(), dy))),
    hooks = hook(h.sub(k.top.add(loose))).add(hook(k.floor.sub(loose).sub(h)));

  /* электроды и дуги тока: чем шире пара, тем глубже */
  const bar = line(n.sub(near).mul(k.gap), 1.6).mul(step(h, 30)).mul(step(-16, h)),
    wire = line(h.sub(3)).mul(side).mul(0.6);
  let arcs: Node = float(0);
  for (let i = 1; i <= 4; i++) {
    const w = half.mul(i / 4),
      d = k.reach.mul(i / 4.2),
      u = dx.div(w),
      f = d.mul(u.mul(u).oneMinus()),
      slope = d.mul(2).mul(u).div(w),
      gone = deep.sub(f).div(slope.mul(slope).add(1).sqrt()),
      run = u
        .mul(0.5)
        .add(0.5)
        .sub(time.mul(0.4))
        .add(i * 0.31)
        .fract()
        .pow(9);
    arcs = arcs.add(
      line(gone, 1.1)
        .mul(run.mul(1.4).add(1.05 - i * 0.18))
        .mul(ramp(0, 0.06, u.abs().oneMinus())),
    );
  }
  const current = bar
    .add(wire)
    .add(arcs.mul(under).mul(ramp(1.05, 0.1, deep.div(k.reach)).mul(0.75).add(0.25)));

  /* геофоны треугольниками и медленно расходящиеся волны */
  const tri = vec2(n.sub(near).mul(k.gap).abs().div(k.px), h.div(k.px)),
    ear = step(tri.x.add(tri.y.mul(0.55)), 5.5).mul(step(0, tri.y)),
    r = vec2(dx, deep).length(),
    lap = r.div(118).sub(time.mul(0.34)),
    swell = line(lap.fract().sub(0.5).mul(118), 1.15)
      .mul(ramp(700, 40, r))
      .mul(ramp(20, 90, r))
      .mul(ramp(-10, 150, half.sub(dx.abs())))
      .mul(under),
    listen = ear.mul(0.95).add(wire).add(swell.mul(0.95));

  /* редкая координатная сетка вглубь, тает к низу и к краям */
  const depths = finer((g) => line(grid(dx, g)).add(line(grid(deep, g))))
    .mul(under)
    .mul(deep.div(k.reach.mul(0.3)).negate().exp())
    .mul(ramp(-10, 170, half.sub(dx.abs())))
    .mul(0.2);

  const light = carpet
    .mul(k.corridor.add(k.points.mul(0.2)).add(k.field.mul(0.16)).add(k.wave.mul(0.16)))
    .add(path.mul(k.corridor))
    .add(marks.mul(k.points).mul(step(-40, h)))
    .add(hooks.mul(0.95))
    .add(current.mul(k.field))
    .add(listen.mul(k.wave))
    .add(depths);
  const alive = noise(90).r.mul(0.12).add(0.94),
    power = light
      .mul(k.on)
      .mul(k.lock.mul(1.1).add(k.still.mul(0.2)).add(0.8))
      .mul(alive);
  return material(
    mix(vec3(k.tone), vec3(1), light.sub(0.55).clamp(0, 1).mul(0.6).add(k.lock.mul(0.3)).min(1)),
    power.clamp(0, 1),
  );
};

let made: THREE.Material | undefined;
/* полоса на всю карту: у каждой точки есть высота над землёй, поэтому рисунок повторяет рельеф */
export const buildBeam = (s: Session) => {
  const p: number[] = [],
    h: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= s.W / 20; i++) {
    const x = i * 20,
      g = s.ground(x);
    p.push(x, -g + UP, 0, x, -g, 0, x, -g - DOWN, 0);
    h.push(UP, 0, -DOWN);
    if (i)
      for (const q of [0, 1]) {
        const c = 3 * i + q,
          b = c - 3;
        idx.push(b, b + 1, c, c, b + 1, c + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('h', new THREE.Float32BufferAttribute(h, 1));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, (made ??= keep(draw())));
  mesh.frustumCulled = false;
  return mesh;
};
