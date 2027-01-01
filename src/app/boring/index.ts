/* ═══ БУРЕНИЕ ═══ план → спуск → развилка → развязка.
   Скважину ведут правила (session.spud), здесь только темп, камера и вопросы игроку.
   Части: run.ts общее состояние, forks.ts развилки, events.ts события долота, endings.ts развязки */
import type { Bore, BoreEvent, Point } from '../../core/types';
import { grip, ROCKS } from '../../content/rocks';
import { digits, metres } from '../../content/scale';
import { skin } from '../../skins/skin';
import { drillNoise } from '../../ui/drillsound';
import type { PlanView } from '../../ui/plan';
import { about, estimate } from '../estimate';
import { createEndings } from './endings';
import { createEvents } from './events';
import { createForks } from './forks';
import { contextOf, dist, MAX_BENDS, rockName, type Deps, type Group } from './run';

export { rockName, type Phase } from './run';

export const createBoring = (d: Deps) => {
  const c = contextOf(d),
    { st, stage, show, S, depth } = c,
    endings = createEndings(c),
    forks = createForks(c, () => void endings.finish()),
    on = createEvents(c, forks, endings),
    { button, go, lift, trim, ask, ahead, onward } = forks;

  const replan = () => {
    if (st.phase === 'plan') {
      if (!st.ownRig) st.x0 = st.aims[0].x;
      st.route = S().survey({ x0: st.x0, aims: st.aims });
      d.message(estimate(S(), st.route, st.aims[st.aims.length - 1]));
    } else if (st.B) {
      st.route = st.B.plan(st.aims);
      d.message(
        !st.route.ok
          ? 'Отсюда так не повернуть'
          : st.route.kick < st.B.s - 2
            ? `Поднимемся до ${digits(metres(st.route.kick))} м и уйдём вбок`
            : 'Новый путь готов',
      );
    }
  };
  /* ── темп и камера ── */
  stage.onFrame((dt) => {
    if (!st.B || st.phase === 'off' || st.phase === 'plan') return;
    const sign = st.B.signs[st.B.signs.length - 1]?.ore ?? 0,
      c = st.B.core[st.B.core.length - 1]?.c ?? 0,
      slab = c === 'hard';
    st.warm += (sign - st.warm) * Math.min(1, dt * 2);
    if (st.phase === 'run') {
      if (st.hold > 0) st.hold -= dt;
      else {
        const h = slab ? S().cfg.drill.slab : typeof c === 'number' ? ROCKS[c].h : 1,
          /* мягкое проходим быстро, у руды замедляемся сами */
          want = ((66 / h ** 0.6) * (1 - 0.55 * st.warm) * (st.fast ? 3 : 1)) / (slab ? 1.4 : 1);
        st.pace += (want - st.pace) * Math.min(1, dt * 2.4);
        show.bore.mood(slab ? 'grind' : 'run');
        const e = st.B.go(Math.min(14, st.pace * dt));
        if (Math.floor(st.B.s / 46) > st.tubes) {
          st.tubes = Math.floor(st.B.s / 46);
          skin().sting.joint();
          stage.shake(1.6);
        } else st.tubes = Math.floor(st.B.s / 46);
        if (e) on(e);
      }
    }
    const moving = st.phase === 'run' && st.hold <= 0,
      hard = grip(c);
    /* вошли в другую породу: буровик узнаёт это рукой и ухом раньше, чем глазом */
    if (moving && typeof c === 'number' && c !== st.bed) {
      if (st.bed >= 0) {
        if (hard > 0.42) skin().sting.crust();
        else skin().sting.layer();
        stage.shake(1.5 + 5 * hard);
      }
      st.bed = c;
    }
    drillNoise(moving ? 1 : st.phase === 'ask' ? 0.12 : 0, hard, st.warm);
    const near = 270 - 100 * st.warm,
      size = st.phase === 'scene' ? st.tall : st.phase === 'ask' ? 430 : st.hold > 0 ? 210 : near;
    if (st.B)
      stage.follow({
        x: st.B.tip.x,
        y: st.B.tip.y,
        tall: size,
        at: st.phase === 'ask' ? 0.4 : 0.44,
      });
  });

  const start = () => {
    if (!st.route?.ok) return;
    const b = S().spud({ x0: st.x0, aims: st.aims });
    if (!b) return;
    open(b);
    d.message('');
    d.draw();
  };
  const open = (b: Bore) => {
    st.B = b;
    st.route = null;
    st.fast = false;
    st.pace = 0;
    st.warm = 0;
    st.tubes = 0;
    st.bed = -1;
    st.hold = 0.8;
    st.met = [];
    st.rich = { s: 0, ore: 0 };
    st.phase = 'run';
    skin().sting.start();
    show.aim(null);
    show.bore.open(b);
  };
  /* ── ручки ── */
  const seg = (from: Point, to: Point) => ({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  const chain = (): Point[] =>
    st.phase === 'plan'
      ? [{ x: st.x0, y: S().ground(st.x0) }, ...st.aims]
      : st.B
        ? [st.B.tip, ...st.aims]
        : [];
  const mids = () => {
    const c = chain();
    return st.aims.length > MAX_BENDS
      ? []
      : c.slice(1).flatMap((q, i) => (dist(c[i], q) > 120 ? [seg(c[i], q)] : []));
  };
  return {
    get phase() {
      return st.phase;
    },
    get bore() {
      return st.B;
    },
    /* куда должна прийти труба: за этой точкой идёт вертикаль на графиках */
    get goal(): Point | null {
      return st.phase === 'plan' ? (st.aims[st.aims.length - 1] ?? null) : null;
    },
    /* где стоит вышка: вокруг неё показан разрез, пока камера внизу */
    get home() {
      return st.phase === 'run' || st.phase === 'ask' || st.phase === 'scene' ? st.x0 : null;
    },
    get live() {
      return st.phase === 'run' || st.phase === 'ask' || st.phase === 'scene';
    },
    begin() {
      st.phase = 'off';
      st.B = null;
      st.aims = [];
      st.route = null;
      st.ownRig = false;
      stage.follow(null);
      drillNoise(0, 0, 0);
    },
    /* вернулись посреди скважины: вышка стоит, как её оставили, и последний вопрос задаётся снова */
    resume(b: Bore, aims: Point[], e: BoreEvent | null) {
      show.bore.restore(b.branches);
      open(b);
      st.x0 = b.pts[0][0];
      st.aims = aims;
      if (e && ['ping', 'hard', 'water', 'void', 'dud', 'hit'].includes(e.k)) on(e);
      else ask(`Стоим на ${depth()} м`, onward(), ahead(90));
    },
    /* войти в план и выйти из него */
    plan(onn: boolean) {
      st.phase = onn ? 'plan' : 'off';
      st.aims = [];
      st.route = null;
      st.ownRig = false;
    },
    /* нажали в земле или в разрезе */
    point(x: number, y: number) {
      if (st.phase !== 'plan') return;
      const s = S(),
        p = { x: Math.min(s.W - 20, Math.max(20, x)), y: Math.min(s.D - 12, y) };
      if (p.y < s.ground(p.x) + 60) return;
      st.aims = st.aims.length ? [...st.aims.slice(0, -1), p] : [p];
      replan();
      d.draw();
    },
    drag(kind: string, i: number, x: number, y: number) {
      const s = S(),
        p = {
          x: Math.min(s.W - 20, Math.max(20, x)),
          y: Math.min(s.D - 12, Math.max(s.ground(Math.min(s.W, Math.max(0, x))) + 40, y)),
        };
      if (kind === 'rig') {
        st.ownRig = true;
        st.x0 = p.x;
      } else if (kind === 'mid') {
        if (!st.ownRig && st.phase === 'plan') {
          st.ownRig = true;
        }
        st.aims = [...st.aims.slice(0, i), p, ...st.aims.slice(i)];
      } else st.aims = st.aims.map((q, n) => (n === i ? p : q));
      if (st.phase === 'ask') st.changed = true;
      replan();
      d.draw();
    },
    /* нажатие по изгибу убирает его */
    drop(kind: string, i: number) {
      if (kind !== 'aim' || i >= st.aims.length - 1) return;
      st.aims = st.aims.filter((_, n) => n !== i);
      replan();
      d.draw();
    },
    boost: (v: boolean) => (st.fast = v),
    press(id: string) {
      st.deeds.get(id)?.();
    },
    view(): PlanView | null {
      if (
        st.phase === 'plan'
          ? !st.route
          : !(st.phase === 'ask' && st.B && (st.changed || st.B.stuck === null))
      )
        return null;
      const to = (p: Point) => stage.toScreen(p.x, p.y),
        r = st.route ?? st.B!.route,
        pts = st.route
          ? r.pts
          : [[st.B!.tip.x, st.B!.tip.y], ...r.pts.filter((q) => q[1] > st.B!.tip.y + 4)],
        end = st.aims[st.aims.length - 1];
      return {
        line: pts.map((q) => stage.toScreen(q[0], q[1])),
        ok: r.ok,
        rig: st.phase === 'plan' ? to({ x: st.x0, y: S().ground(st.x0) }) : null,
        aims: st.aims.map(to),
        mids: mids().map(to),
        label: `${digits(metres(end.y - S().ground(end.x)))} м`,
      };
    },
    /* путь для разреза на панели */
    path: () => (st.route ? st.route.pts : st.B ? st.B.route.pts : null),
    status: () =>
      st.B && st.phase !== 'plan'
        ? {
            depth: depth(),
            rock: rockName(st.B.core[st.B.core.length - 1]?.c ?? 0),
            hard: grip(st.B.core[st.B.core.length - 1]?.c ?? 0),
          }
        : null,
    groups(): Group[] {
      st.deeds = st.phase === 'ask' && !st.changed ? st.deeds : new Map(st.deeds);
      if (st.phase === 'plan') {
        const r = st.route;
        return [
          {
            title: '',
            tools: [
              button('back', 'К приборам', '', () => {}),
              button(
                'start',
                st.aims.length ? 'Начать бурение' : 'Выбери цель',
                r?.ok ? about(r.cost) : '',
                start,
                { main: true, disabled: !r?.ok || S().money < S().cfg.drill.rig + 200 },
              ),
            ],
          },
        ];
      }
      if (st.phase === 'run')
        return [
          {
            title: '',
            tools: [
              button('stop', 'Стоп', 'осмотреться', () => {
                if (st.phase !== 'run') return;
                trim();
                ask(`Стоим на ${depth()} м`, onward(), ahead(90));
              }),
              button(
                'fast',
                'Быстрее',
                st.fast ? 'включено' : 'или держи землю',
                () => {
                  st.fast = !st.fast;
                  d.draw();
                },
                { pressed: st.fast },
              ),
            ],
          },
        ];
      if (st.phase === 'ask') {
        const own = st.changed
          ? [
              button(
                'own',
                'По новому плану',
                st.route?.ok ? about(st.route.cost) : '',
                () => go(st.aims),
                {
                  main: true,
                  disabled: !st.route?.ok || S().money < 300,
                },
              ),
              button('undo', 'Вернуть', 'прежний путь', () => {
                st.aims = st.B!.route.pts.length ? [st.aims[st.aims.length - 1]] : st.aims;
                st.changed = false;
                st.route = null;
                d.message(st.title);
                d.draw();
              }),
              lift(),
            ]
          : st.asks;
        return [{ title: '', tools: own }];
      }
      return [{ title: '', tools: [] }];
    },
    word: () => skin().word.drill,
  };
};
