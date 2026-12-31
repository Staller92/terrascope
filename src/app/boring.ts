/* ═══ БУРЕНИЕ ═══ план → спуск → развилка → развязка.
   Скважину ведут правила (session.spud), здесь только темп, камера и вопросы игроку */
import type { Bore, BoreEvent, BoreRoute, Point, RelicId, Session, ToolId } from '../core/types';
import { HAZARDS } from '../content/hazards';
import { ORES } from '../content/ores';
import { RELICS } from '../content/relics';
import { BASE, ROCKS } from '../content/rocks';
import { cash, metres, digits } from '../content/scale';
import { TOOLS } from '../content/tools';
import { lesson, praise } from '../meta/credit';
import { heardAt, learned, richer, TRACE, type Met, type Sign } from './story';
import { addRelic, addTask, writeJournal, type Journal } from '../meta/journal';
import { skin } from '../skins/skin';
import { drillNoise } from '../ui/drillsound';
import type { HudState, Say } from '../ui/hud';
import type { PlanView } from '../ui/plan';
import type { Show } from '../view/show';
import type { Stage } from '../view/stage';

type Group = HudState['groups'][number];
type Tool = Group['tools'][number];
export type Phase = 'off' | 'plan' | 'run' | 'ask' | 'scene';
const MAX_BENDS = 3;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const wait = (stage: Stage, s: number) => stage.tween(s, () => {}).done;
/* как зовут то, что под долотом */
export const rockName = (c: number | string) =>
  typeof c === 'number' ? ROCKS[c].n : ((HAZARDS as any)[c]?.n ?? (ORES as any)[c]?.n ?? String(c));

export const createBoring = (d: {
  stage: Stage;
  show: Show;
  journal: Journal;
  session: () => Session;
  message: (t: Say) => void;
  /* одно слово на весь экран */
  shout: (t: string) => void;
  draw: () => void;
  /* развязка: графики сворачиваются, чтобы руду было видно */
  unveil: () => void;
  relic: (id: RelicId, fresh: boolean, paid: number) => void;
  verdict: (v: {
    won: boolean;
    title: string;
    gain: number;
    facts: string[];
    relics: RelicId[];
    xp: number;
    left: boolean;
    low: boolean;
  }) => void;
}) => {
  const { stage, show } = d;
  let phase: Phase = 'off',
    x0 = 0,
    ownRig = false /* игрок сам поставил вышку: за целью она больше не ездит */,
    aims: Point[] = [],
    route: BoreRoute | null = null,
    B: Bore | null = null,
    asks: Tool[] = [],
    deeds = new Map<string, () => void>(),
    changed = false /* игрок потянул линию на развилке */,
    fast = false,
    hold = 0,
    pace = 0,
    tall = 300,
    tubes = 0,
    warm = 0,
    title = '',
    rich: Sign = { s: 0, ore: 0 } /* самое богатое место керна, вместе с брошенными стволами */,
    met: Met[] = []; /* что встретили по пути: после пустой скважины это и есть добыча */
  const S = () => d.session(),
    called = (id: ToolId) => {
      const n = skin().name[id] ?? TOOLS[id].n;
      return n === n.toUpperCase() ? n : n.toLowerCase();
    };

  /* что видно в стене прямо на пути трубы: это можно продать музею */
  const finds = (pts: number[][]) =>
    S().fossils.filter((f) => {
      const top = S().regional(f.k, f.x),
        y = top + (f.k === 5 ? BASE : S().regional(f.k + 1, f.x) - top) * f.f;
      return !f.gone && pts.some((p) => Math.abs(p[0] - f.x) <= f.half && Math.abs(p[1] - y) <= 12);
    });
  const about = (v: number) => `≈ ${cash(v)}`;
  const replan = () => {
    if (phase === 'plan') {
      if (!ownRig) x0 = aims[0].x;
      route = S().survey({ x0, aims });
      const by = finds(route.pts),
        dep = aims[aims.length - 1].y - S().ground(aims[aims.length - 1].x),
        left = S().money - route.cost;
      d.message(
        !route.ok
          ? 'Так круто труба не согнётся: отведи изгиб выше или ближе'
          : {
              facts: [
                { n: 'Глубина', v: `${digits(metres(dep))} м` },
                { n: 'Бурение', v: about(route.cost) },
                left < 0
                  ? { n: 'Не хватает', v: about(-left), bad: true }
                  : { n: 'Останется', v: about(left) },
              ],
              text: by.length
                ? `По пути: ${by.map((f) => `${RELICS[f.id].n.toLowerCase()} +${cash(RELICS[f.id].v)}`).join(', ')}`
                : '',
              tail: by.length
                ? ''
                : left < 0
                  ? 'Денег хватит не до конца'
                  : 'Потяни линию, если надо что-то обойти',
            },
      );
    } else if (B) {
      route = B.plan(aims);
      d.message(
        !route.ok
          ? 'Отсюда так не повернуть'
          : route.kick < B.s - 2
            ? `Поднимемся до ${digits(metres(route.kick))} м и уйдём вбок`
            : 'Новый путь готов',
      );
    }
  };
  const button = (
    id: string,
    name: string,
    price: string,
    run: () => void,
    o: Partial<Tool> = {},
  ): Tool => {
    deeds.set(id, run);
    return { id, name, price, pressed: false, disabled: false, ...o };
  };

  /* ── развилка ── */
  const go = (next: Point[] | null) => {
    if (!B) return;
    if (next) {
      rich = richer(rich, B.signs);
      const before = B.s,
        r = B.steer(next);
      if (!r) return;
      aims = next;
      show.bore.turn(r.kick < before - 1);
      if (r.kick < before - 1) {
        skin().sting.window();
        hold = 0.5;
      }
    }
    changed = false;
    phase = 'run';
    pace = 0.2;
    show.bore.mood('run');
    d.message('');
    d.draw();
  };
  /* обход точки сбоку: сперва с возвратом к цели, если не выходит, то просто мимо */
  const bypass = (at: Point, side: number) => {
    const goal = aims[aims.length - 1];
    for (const w of [125, 100])
      for (const tail of [[goal], [{ x: goal.x + side * 60, y: goal.y }], []] as Point[][]) {
        const next = [{ x: at.x + side * w, y: at.y }, ...tail.filter((q) => q.y > at.y + 40)],
          r = B!.plan(next);
        if (r.ok) return { next, r };
      }
    return null;
  };
  /* цена поворота. Правила не дают свернуть, если денег меньше этой суммы: кнопка тогда гаснет и говорит почему */
  const toll = (r: BoreRoute | undefined) => {
    const broke = S().money < S().cfg.drill.window;
    return {
      price: !r?.ok ? 'не повернуть' : broke ? 'нет денег' : about(r.cost),
      state: { disabled: !r?.ok || broke, dear: !!r?.ok && !broke && r.cost > S().money },
    };
  };
  const sides = (at: Point) =>
    [-1, 1].map((side) => {
      const q = bypass(at, side),
        t = toll(q?.r);
      return button(
        side < 0 ? 'left' : 'right',
        side < 0 ? 'Левее' : 'Правее',
        t.price,
        () => q && go(q.next),
        t.state,
      );
    });
  const lift = () => button('lift', 'Поднять', 'насовсем', () => void finish());
  /* изгибы, которые уже прошли, больше не часть плана */
  const trim = () => {
    while (aims.length > 1 && aims[0].y < B!.tip.y + 14) aims = aims.slice(1);
  };
  const rest = () => {
    const r = B!.plan(aims);
    return r.ok ? about(r.cost) : '';
  };
  const ask = (text: string, first: Tool | null, at: Point | null) => {
    phase = 'ask';
    changed = false;
    route = null;
    title = text;
    asks = [...(first ? [first] : []), ...(at ? sides(at) : []), lift()];
    settle();
    if (B!.stuck !== 'hard') show.bore.mood('wait');
    d.message(text);
    d.draw();
  };
  /* если больше ничего нельзя, главной становится «Поднять» */
  const settle = () => {
    if (asks.every((a) => a.disabled || a.id === 'lift'))
      asks = asks.map((a) => ({ ...a, main: a.id === 'lift' }));
  };
  const ahead = (n: number): Point => ({
    x: B!.tip.x + Math.sin(B!.tip.t) * n,
    y: B!.tip.y + Math.cos(B!.tip.t) * n,
  });
  const onward = () => {
    const r = B!.plan(aims);
    return button('go', 'Дальше', rest(), () => go(null), {
      main: true,
      dear: r.ok && r.cost > S().money,
    });
  };
  const depth = () => digits(metres(B!.tip.y - S().ground(B!.tip.x)));

  const note = (k: Met['k']) => met.push({ k, deep: depth() });

  /* ── события ── */
  const on = (e: BoreEvent) => {
    trim();
    const ore = ORES[S().mineral];
    switch (e.k) {
      case 'ping': {
        skin().sting.ping(e.v!);
        show.bore.ping();
        const how = e.v! > 0.8 ? 'громкое' : e.v! > 0.5 ? 'ясное' : 'слабое';
        return ask(
          `Впереди ${how} эхо, до него ${digits(metres(e.d!, 25))} м. Руда или помеха?`,
          onward(),
          ahead(e.d! + 10),
        );
      }
      case 'hard': {
        skin().sting.hard();
        show.bore.knock();
        note('hard');
        const { slab, meter } = S().cfg.drill;
        return ask(
          'Базальт. Можно грызть насквозь, но толщина неизвестна',
          button(
            'through',
            'Насквозь',
            `${cash(Math.round((40 * meter * slab) / 10) * 10)} за 100 м`,
            () => {
              if (B!.through() !== null) go(null);
            },
            { main: true },
          ),
          ahead(16),
        );
      }
      case 'water':
        skin().sting.water();
        show.bore.drown();
        note('water');
        return ask(
          `Пласт воды. Скважину залило, откачка ${cash(e.paid ?? 0)}`,
          button(
            'through',
            'Закрыть трубой',
            cash(S().cfg.drill.casing),
            () => {
              if (B!.through() !== null) {
                show.bore.turn(false);
                go(null);
              }
            },
            { main: true, disabled: S().money < S().cfg.drill.casing + 100 },
          ),
          ahead(14),
        );
      case 'void':
        skin().sting.fall();
        show.bore.fall();
        note('void');
        return ask(`Пустота. Бур сорвался, новый стоит ${cash(e.paid ?? 0)}`, null, ahead(14));
      case 'dud':
        skin().sting.dud();
        note(e.what as Met['k']);
        return ask(
          e.what === 'graphite'
            ? 'Графит. Ток проводит, блестит, но это не то'
            : 'Гранит с торием. Светит, но это не уран',
          onward(),
          null,
        );
      case 'ore':
        skin().sting.relic();
        show.bore.gleam();
        hold = 1.4;
        d.message(`Попутно нашли: ${(ORES as any)[e.what!].what}, +${cash(e.paid ?? 0)}`);
        return d.draw();
      case 'relic': {
        const id = e.what as RelicId,
          fresh = addRelic(d.journal, id);
        writeJournal(d.journal);
        skin().sting.relic();
        show.bore.gleam();
        show.take(id, B!.tip.x);
        hold = 2.1;
        d.relic(id, fresh, e.paid ?? 0);
        return d.draw();
      }
      case 'hit':
        return void triumph();
      case 'broke':
        d.message('Деньги кончились');
        return void finish();
      case 'end': {
        /* где в керне было гуще всего: это и есть подсказка, куда уходить вбок */
        const best = B!.signs.reduce((a, q) => (q.ore > a.ore ? q : a), { s: 0, ore: 0, wet: 0 }),
          /* следов нет совсем: тогда вбок уходим прямо отсюда */
          late = best.ore < TRACE || best.s > B!.s - 40;
        skin().sting.dud();
        const down = { x: ahead(110).x, y: Math.min(S().D - 14, ahead(110).y) };
        const deeper = B!.plan([down]);
        const at = B!.tip,
          more = deeper.ok && down.y > at.y + 30,
          t = toll(deeper);
        ask(
          best.ore < TRACE
            ? 'План пройден, руды нет и следов её нет'
            : late
              ? `План пройден. В керне вкрапления: ${ore.what} где-то рядом`
              : `План пройден. Гуще всего вкрапления были на ${digits(metres(best.s))} м`,
          button(
            'go',
            more ? `Ещё ${digits(metres(deeper.len))} м` : 'Глубже',
            more ? t.price : 'дно карты',
            () => go([down]),
            {
              ...t.state,
              main: true,
              disabled: !more || t.state.disabled,
            },
          ),
          null,
        );
        const near = [-1, 1].map((side) => {
          const next = [{ x: at.x + side * 85, y: (late ? at.y : at.y - (B!.s - best.s)) + 4 }],
            t = toll(B!.plan(next));
          return button(
            side < 0 ? 'left' : 'right',
            side < 0 ? 'Вбок левее' : 'Вбок правее',
            t.price,
            () => go(next),
            t.state,
          );
        });
        asks.splice(1, 0, ...near);
        settle();
        return d.draw();
      }
    }
  };

  /* ── развязки ── */
  const triumph = async () => {
    const b = B!,
      s = S();
    phase = 'scene';
    d.unveil();
    d.draw();
    /* тишина перед ударом: полсекунды, не больше */
    show.bore.mood('wait');
    drillNoise(0, 0, 0);
    tall = 150;
    await wait(stage, 0.55);
    skin().sting.win(s.mineral);
    show.bore.flare();
    d.shout(`${ORES[s.mineral].n}!`);
    d.draw();
    await wait(stage, 1.25);
    const h = b.lift(),
      xp = addTask(d.journal, true, s.holes);
    writeJournal(d.journal);
    show.bore.close();
    B = null;
    const world = s.reveal()!,
      [x, y] = h.pts[h.pts.length - 1];
    /* сперва видно саму руду, потом камера отъезжает на весь участок */
    stage.follow({ x, y, tall: 330, at: 0.5 });
    const open = show.reveal(world, { x, y });
    await wait(stage, 1.5);
    stage.rest(x, y);
    await open;
    d.message('');
    phase = 'off';
    d.verdict({
      won: true,
      title: `${ORES[s.mineral].n}, ${['небольшое', 'среднее', 'крупное', 'огромное'][(h as any).cls ?? 1]} месторождение`,
      gain: h.gain,
      facts: praise(s, world, h, called, heardAt(world.target.x)),
      relics: s.holes.flatMap((q) => (q.relics ?? []).map((r: any) => r.id)),
      xp,
      ...place(x, y),
    });
    d.draw();
  };
  /* карточка итога встаёт туда, где не закроет ни буровую, ни руду */
  const place = (x: number, y: number) => ({
    left: stage.toScreen(x, 0).x > innerWidth / 2,
    low:
      stage.toScreen(x, y).y <
      30 + (document.querySelector('footer')?.getBoundingClientRect().top ?? innerHeight) / 2,
  });
  const finish = async () => {
    const b = B!,
      s = S();
    phase = 'scene';
    drillNoise(0, 0, 0);
    const story = learned(richer(rich, b.signs), depth(), met, ORES[s.mineral].what);
    b.lift();
    show.bore.close();
    const at = b.pts[0][0];
    B = null;
    stage.rest(at);
    skin().sting.lift();
    if (s.state === 'play') {
      phase = 'off';
      d.message(story);
      return d.draw();
    }
    const world = s.reveal();
    d.unveil();
    addTask(d.journal, false, s.holes);
    writeJournal(d.journal);
    d.draw();
    if (world) {
      stage.rest(at, world.target.y);
      await show.reveal(world, { x: world.target.x, y: world.target.y });
    }
    phase = 'off';
    d.message('');
    d.verdict({
      won: false,
      title: `${ORES[s.mineral].n} ${s.mineral === 'diamond' ? 'остались' : /[ьа]$/.test(ORES[s.mineral].n) ? 'осталась' : s.mineral === 'uranium' ? 'остался' : 'осталось'} в земле`,
      gain: 0,
      facts: world ? lesson(s, world, called, heardAt(world.target.x)) : ['Деньги кончились'],
      relics: s.holes.flatMap((q) => (q.relics ?? []).map((r: any) => r.id)),
      xp: 0,
      ...place(at, world?.target.y ?? 0),
    });
    d.draw();
  };

  /* ── темп и камера ── */
  stage.onFrame((dt) => {
    if (!B || phase === 'off' || phase === 'plan') return;
    const sign = B.signs[B.signs.length - 1]?.ore ?? 0,
      c = B.core[B.core.length - 1]?.c ?? 0,
      slab = c === 'hard';
    warm += (sign - warm) * Math.min(1, dt * 2);
    if (phase === 'run') {
      if (hold > 0) hold -= dt;
      else {
        const h = slab ? S().cfg.drill.slab : typeof c === 'number' ? ROCKS[c].h : 1,
          /* мягкое проходим быстро, у руды замедляемся сами */
          want = ((66 / h ** 0.6) * (1 - 0.55 * warm) * (fast ? 3 : 1)) / (slab ? 1.4 : 1);
        pace += (want - pace) * Math.min(1, dt * 2.4);
        show.bore.mood(slab ? 'grind' : 'run');
        const e = B.go(Math.min(14, pace * dt));
        if (Math.floor(B.s / 46) > tubes) {
          tubes = Math.floor(B.s / 46);
          skin().sting.joint();
          stage.shake(1.6);
        } else tubes = Math.floor(B.s / 46);
        if (e) on(e);
      }
    }
    const moving = phase === 'run' && hold <= 0;
    drillNoise(moving ? 1 : phase === 'ask' ? 0.12 : 0, slab ? 1 : pace / 160, warm);
    const near = 270 - 100 * warm,
      size = phase === 'scene' ? tall : phase === 'ask' ? 430 : hold > 0 ? 210 : near;
    if (B)
      stage.follow({
        x: B.tip.x,
        y: B.tip.y,
        tall: size,
        at: phase === 'ask' ? 0.4 : 0.44,
      });
  });

  const start = () => {
    if (!route?.ok) return;
    const b = S().spud({ x0, aims });
    if (!b) return;
    B = b;
    route = null;
    fast = false;
    pace = 0;
    warm = 0;
    tubes = 0;
    hold = 0.8;
    met = [];
    rich = { s: 0, ore: 0 };
    phase = 'run';
    skin().sting.start();
    show.aim(null);
    show.bore.open(b);
    d.message('');
    d.draw();
  };
  /* ── ручки ── */
  const seg = (from: Point, to: Point) => ({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  const chain = (): Point[] =>
    phase === 'plan' ? [{ x: x0, y: S().ground(x0) }, ...aims] : B ? [B.tip, ...aims] : [];
  const mids = () => {
    const c = chain();
    return aims.length > MAX_BENDS
      ? []
      : c.slice(1).flatMap((q, i) => (dist(c[i], q) > 120 ? [seg(c[i], q)] : []));
  };
  return {
    get phase() {
      return phase;
    },
    get bore() {
      return B;
    },
    /* где стоит вышка: вокруг неё показан разрез, пока камера внизу */
    get home() {
      return phase === 'run' || phase === 'ask' || phase === 'scene' ? x0 : null;
    },
    get live() {
      return phase === 'run' || phase === 'ask' || phase === 'scene';
    },
    begin() {
      phase = 'off';
      B = null;
      aims = [];
      route = null;
      ownRig = false;
      stage.follow(null);
      drillNoise(0, 0, 0);
    },
    /* войти в план и выйти из него */
    plan(onn: boolean) {
      phase = onn ? 'plan' : 'off';
      aims = [];
      route = null;
      ownRig = false;
    },
    /* нажали в земле или в разрезе */
    point(x: number, y: number) {
      if (phase !== 'plan') return;
      const s = S(),
        p = { x: Math.min(s.W - 20, Math.max(20, x)), y: Math.min(s.D - 12, y) };
      if (p.y < s.ground(p.x) + 60) return;
      aims = aims.length ? [...aims.slice(0, -1), p] : [p];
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
        ownRig = true;
        x0 = p.x;
      } else if (kind === 'mid') {
        if (!ownRig && phase === 'plan') {
          ownRig = true;
        }
        aims = [...aims.slice(0, i), p, ...aims.slice(i)];
      } else aims = aims.map((q, n) => (n === i ? p : q));
      if (phase === 'ask') changed = true;
      replan();
      d.draw();
    },
    /* нажатие по изгибу убирает его */
    drop(kind: string, i: number) {
      if (kind !== 'aim' || i >= aims.length - 1) return;
      aims = aims.filter((_, n) => n !== i);
      replan();
      d.draw();
    },
    boost: (v: boolean) => (fast = v),
    press(id: string) {
      deeds.get(id)?.();
    },
    view(): PlanView | null {
      if (phase === 'plan' ? !route : !(phase === 'ask' && B && (changed || B.stuck === null)))
        return null;
      const to = (p: Point) => stage.toScreen(p.x, p.y),
        r = route ?? B!.route,
        pts = route ? r.pts : [[B!.tip.x, B!.tip.y], ...r.pts.filter((q) => q[1] > B!.tip.y + 4)],
        end = aims[aims.length - 1];
      return {
        line: pts.map((q) => stage.toScreen(q[0], q[1])),
        ok: r.ok,
        rig: phase === 'plan' ? to({ x: x0, y: S().ground(x0) }) : null,
        aims: aims.map(to),
        mids: mids().map(to),
        label: `${digits(metres(end.y - S().ground(end.x)))} м`,
      };
    },
    /* путь для разреза на панели */
    path: () => (route ? route.pts : B ? B.route.pts : null),
    status: () =>
      B && phase !== 'plan'
        ? { depth: depth(), rock: rockName(B.core[B.core.length - 1]?.c ?? 0) }
        : null,
    groups(): Group[] {
      deeds = phase === 'ask' && !changed ? deeds : new Map(deeds);
      if (phase === 'plan') {
        const r = route;
        return [
          {
            title: '',
            tools: [
              button('back', 'К приборам', '', () => {}),
              button(
                'start',
                aims.length ? 'Начать бурение' : 'Выбери цель',
                r?.ok ? about(r.cost) : '',
                start,
                { main: true, disabled: !r?.ok || S().money < S().cfg.drill.rig + 200 },
              ),
            ],
          },
        ];
      }
      if (phase === 'run')
        return [
          {
            title: '',
            tools: [
              button('stop', 'Стоп', 'осмотреться', () => {
                if (phase !== 'run') return;
                trim();
                ask(`Стоим на ${depth()} м`, onward(), ahead(90));
              }),
              button(
                'fast',
                'Быстрее',
                fast ? 'включено' : 'или держи землю',
                () => {
                  fast = !fast;
                  d.draw();
                },
                { pressed: fast },
              ),
            ],
          },
        ];
      if (phase === 'ask') {
        const own = changed
          ? [
              button('own', 'По новому плану', route?.ok ? about(route.cost) : '', () => go(aims), {
                main: true,
                disabled: !route?.ok || S().money < 300,
              }),
              button('undo', 'Вернуть', 'прежний путь', () => {
                aims = B!.route.pts.length ? [aims[aims.length - 1]] : aims;
                changed = false;
                route = null;
                d.message(title);
                d.draw();
              }),
              lift(),
            ]
          : asks;
        return [{ title: '', tools: own }];
      }
      return [{ title: '', tools: [] }];
    },
    word: () => skin().word.drill,
  };
};
