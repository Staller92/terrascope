/* ═══ ИГРА ═══ склеивает правила, картинку и кнопки.
   Полная прежняя версия лежит в prototype/terrascope-2.html */
import { cloneConfig } from '../core/config';
import { createSession } from '../core/session';
import type { OreId, Session, ToolId } from '../core/types';
import { place, say } from '../content/scale';
import { FIRST_TASKS } from '../content/tasks';
import { BASE, ROCKS } from '../content/rocks';
import { TOOLS } from '../content/tools';
import { listenTo } from '../signal/signal';
import { choose } from '../skins';
import { skin } from '../skins/skin';
import { readJournal } from '../meta/journal';
import { createCards } from '../ui/card';
import { createCore, loadCore } from '../ui/core';
import { createHud } from '../ui/hud';
import { createPanel, depthAt } from '../ui/panel';
import { layout } from '../ui/panel/layout';
import { createPlan } from '../ui/plan';
import { isMute, scan, setMute, tick, wake } from '../ui/sound';
import { createShow } from '../view/show';
import { signAt } from '../view/signs';
import { createStage } from '../view/stage';
import { listen } from './input';
import { createBoring, rockName } from './boring';
import { hudState, KIT, lanesOf, type Choice, type Cursor } from './state';

/* игра не запустилась: игрок видит причину, а не пустой экран */
const trouble = (e: unknown) => {
  const p = document.querySelector('#wait');
  if (p && e) p.textContent = `Игра не запустилась: ${e instanceof Error ? e.message : String(e)}`;
};
addEventListener('error', (e) => trouble(e.error));
addEventListener('unhandledrejection', (e) => trouble(e.reason));

const query = new URLSearchParams(location.search);
/* облик выбирается один раз при запуске: ?skin=имя */
choose(query.get('skin'));
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!,
  root = document.querySelector<HTMLElement>('#hud')!;
const stage = await createStage(canvas),
  show = createShow(stage);
let task = +(query.get('task') ?? 0);
let session: Session;
let tool: Choice = null;
let message = '';
let cursor: Cursor | null = null;

const state = () =>
  hudState({
    session,
    tool,
    busy: false,
    message,
    cursor,
    hidden: show.hidden,
    part: show.part,
    rig: boring.phase === 'off' ? null : boring.groups(),
  });
const lanes = () => layout(lanesOf(session, boring.phase !== 'off'), innerHeight, innerWidth).lanes;
/* развязка: прицел больше не заслоняет находку, пока игрок сам не поведёт курсором */
let over = false;
const draw = () => {
  if (session.state !== 'play' && !over) {
    over = true;
    cursor = null;
  }
  hud.draw(state());
  stage.render();
};
const fit = () => {
  const foot = hud.footer.getBoundingClientRect().height;
  root.style.setProperty('--foot', `${foot}px`);
  stage.resize(session.W, session.D, foot);
};
const start = () => {
  const t = FIRST_TASKS[task % FIRST_TASKS.length],
    cfg = cloneConfig();
  Object.assign(cfg.map, t.c);
  /* участок каждый раз новый: его зерно случайное, а недра знает только сессия.
     Экран получает не место руды, а измеренный сигнал */
  session = listenTo(
    createSession({
      seed: +(query.get('seed') ?? Math.floor(Math.random() * 1e6)),
      mineral: (query.get('ore') as OreId) ?? t.m,
      cfg,
      tools: KIT,
    }),
  );
  tool = null;
  over = false;
  /* прицел есть с первой секунды: посередине, чтобы ничего не подсказывать */
  cursor = { x: session.W / 2, depth: 260 };
  message = 'Рассмотри слои: нажми на след или окаменелость';
  boring.begin();
  cards.verdict(null);
  show.begin(session);
  draw();
  fit();
  stage.home();
  stage.render();
};

/* прицел стоит там, где его оставили: увёл мышь или поднял палец, он не пропадает */
const point = (x: number, depth: number | null = null) => {
  cursor = {
    x: Math.min(session.W, Math.max(0, x)),
    depth: depth !== null && depth > 0 && depth < session.D ? depth : null,
  };
  hud.peek(state());
  aim();
  stage.render();
};
/* здесь этим прибором уже снимали: второй раз он ответит то же самое */
const taken = (id: Choice, x: number) =>
  session.readings.some((o) => o.id === id && Math.abs(o.x - x) < 60);
/* пока прибор выбран, под курсором видно, какой участок он возьмёт */
const aim = () => {
  const id = tool === 'drill' ? null : tool,
    x = cursor?.x ?? null;
  /* место уже снято: предпросмотр не мешает смотреть на ответ */
  const seen = x !== null && id !== null && taken(id, x);
  show.aim(
    id && x !== null && !seen && session.state === 'play' && !show.working()
      ? { id, x: Math.round(x / 10) * 10 }
      : null,
  );
};
const hud = createHud(root, {
  pick(id) {
    wake();
    tick();
    if (id === 'next') {
      task++;
      return start();
    }
    if (id === 'back') {
      boring.plan(false);
      tool = null;
      message = 'Выбери прибор и нажми на землю';
      return draw();
    }
    if (boring.phase !== 'off') return boring.press(id);
    tool = tool === id ? null : (id as Choice);
    if (tool === 'drill') {
      show.hurry();
      boring.plan(true);
    }
    message = !tool
      ? 'Выбери прибор и нажми на землю'
      : id === 'drill'
        ? 'Нажми точку в земле или в разрезе: туда пойдёт труба'
        : (skin().hint[id as ToolId] ?? TOOLS[id as ToolId].hint);
    aim();
    draw();
  },
  layer(id) {
    show.toggle(id);
    draw();
  },
  sound() {
    wake();
    setMute(!isMute());
    return isMute();
  },
  chest() {
    cards.museum();
  },
});
const journal = readJournal(),
  cards = createCards(root, hud.chest, journal),
  core = createCore(hud.core, rockName);
const boring = createBoring({
  stage,
  show,
  journal,
  session: () => session,
  message: (t) => (message = t),
  shout: (t) => hud.shout(t, skin().spark[session.mineral]),
  draw() {
    if (boring.phase === 'off' && tool === 'drill') tool = null;
    draw();
  },
  relic: cards.relic,
  verdict: cards.verdict,
});
const plan = createPlan({
  drag(g, px, py) {
    const p = stage.toWorld(px, py);
    boring.drag(g.kind, g.i, p.x, p.y);
  },
  tap: (g) => boring.drop(g.kind, g.i),
});
root.prepend(plan.root);
const panel = createPanel(hud.graph);
/* всё, что пробурено: и закрытые стволы, и тот, что идёт сейчас */
const wells = () => [
  ...session.holes.flatMap((h) => [...(h.branches ?? []), h]),
  ...(boring.bore ? [...boring.bore.branches, boring.bore] : []),
];
const named = (c: number[] | null) =>
  (c ?? []).slice(1).map((top, i) => {
    const low = c![i + 2] ?? top + BASE;
    return { name: ROCKS[i + 1].n, y: stage.toScreen(0, (top + low) / 2).y };
  });
/* панель, курсор и метки глубины едут вместе с камерой */
stage.onFrame((dt) => {
  if (!session) return;
  const span = stage.span(),
    x = stage.center(),
    /* пока камера внизу, разрез не приближается вместе с ней: по нему видно, где ты */
    whole = Math.min(session.W, Math.max(1200, stage.full())),
    floor = hud.footer.getBoundingClientRect().top;
  /* карту увели пальцем: прицел остаётся на экране */
  if (cursor && !boring.live && !show.working()) {
    const edge = Math.min(span / 2, 36 * (span / innerWidth)),
      to = Math.min(x + span / 2 - edge, Math.max(x - span / 2 + edge, cursor.x));
    if (Math.abs(to - cursor.x) > 1) point(to, cursor.depth);
  }
  show.look(cursor && !boring.live && session.state === 'play' ? cursor : null);
  if (session.readings.length)
    panel({
      readings: session.readings,
      lanes: lanes(),
      part: show.part,
      hidden: show.hidden,
      active: tool === 'drill' ? null : tool,
      faults: session.cracks,
      left:
        boring.home !== null
          ? Math.min(session.W - whole, Math.max(0, boring.home - whole / 2))
          : x - span / 2,
      span: boring.home !== null ? whole : span,
      width: session.W,
      cursor: boring.live ? null : cursor,
      aim: false,
      wells: wells(),
      plan: boring.path(),
      ground: session.ground,
    });
  plan.draw(boring.view());
  hud.tick(dt, boring.live ? boring.status() : null);
  if (boring.bore) core(boring.bore, skin().spark[session.mineral]);
  const at = cursor && !boring.live ? cursor : null,
    top = at ? session.ground(at.x) : 0;
  hud.overlay(
    at && stage.toScreen(at.x, top),
    at && at.depth !== null ? stage.toScreen(at.x, top + at.depth) : null,
    floor,
    (d) => stage.toScreen(x + span / 2, session.ground(Math.min(session.W, x + span / 2)) + d).y,
    /* имена слоёв слева: по ним учатся читать разрез */
    boring.live || session.state !== 'play'
      ? []
      : named(
          show.column(Math.min(session.W, Math.max(0, x - span / 2 + (70 * span) / innerWidth))),
        ),
    at && {
      deep: at.depth === null ? '' : say(at.depth),
      place: place(at.x),
      tone: tool === 'drill' ? 'var(--main)' : tool ? skin().tone[tool] : '#fff',
      /* у плана скважины своя подпись */
      quiet: boring.phase === 'plan' && !!boring.path(),
    },
  );
});

/* одно и то же действие с земли и с панели: место плюс глубина */
const act = (x: number, depth: number | null) => {
  if (session.state !== 'play' || !tool || x < 0 || x > session.W) return;
  if (tool === 'drill') {
    if (depth !== null) boring.point(x, session.ground(x) + depth);
    return;
  }
  if (taken(tool, x)) {
    message = 'Здесь уже снимали, ответ на графике. Деньги целы';
    return draw();
  }
  const o = session.measure(tool, x);
  if (!o) message = 'На этот прибор уже не хватает денег';
  else {
    scan(tool);
    const done = show.read(o);
    aim();
    void done.then(() => {
      aim();
      draw();
    });
  }
  draw();
};
const under = (px: number, py: number) => {
  const p = stage.toWorld(px, py);
  return { x: p.x, depth: p.y - session.ground(Math.min(session.W, Math.max(0, p.x))) };
};
/* что игрок рассматривает в стене: след руды или окаменелость */
const clue = (x: number, depth: number) => {
  const c = depth > 0 && x > 0 && x < session.W ? show.clue(x, session.ground(x) + depth) : null;
  if (!c) return '';
  if (c.trace) return skin().stain[c.trace] ?? '';
  const r = c.fossil!.relic;
  return r ? `${r.n}. ${r.story}` : (skin().fossil[c.fossil!.id] ?? '');
};
listen(canvas, stage, {
  hold: (v) => boring.boost(v),
  hover(at) {
    if (!at) return;
    const p = under(at.x, at.y);
    canvas.style.cursor =
      !tool && !boring.live && (signAt(session, p.x, p.depth) || clue(p.x, p.depth)) ? 'help' : '';
    point(p.x, p.depth);
  },
  tap(px, py) {
    const p = under(px, py);
    point(p.x, p.depth);
    /* прибор не выбран: игрок просто рассматривает землю */
    const sign = !tool && boring.phase === 'off' && signAt(session, p.x, p.depth);
    const words =
      (sign && skin().sign[sign]) || (!tool && boring.phase === 'off' && clue(p.x, p.depth));
    if (words) {
      message = words;
      return draw();
    }
    act(p.x, p.depth);
  },
});
/* по панели тоже ведут курсор, а в разрезе ещё и целятся */
const read = (e: PointerEvent) => ({
  x: stage.toWorld(e.clientX, 0).x,
  depth: depthAt(lanes(), e.offsetY),
});
hud.graph.onpointermove = hud.graph.onpointerdown = (e) => {
  const p = read(e);
  point(p.x, p.depth);
};
hud.graph.onpointerup = (e) => {
  const p = read(e);
  act(p.x, p.depth);
};
/* пробел: главная кнопка буровой, а на ходу стоп */
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || boring.phase === 'off') return;
  e.preventDefault();
  (
    document.querySelector<HTMLElement>('#tools .main:not(:disabled)') ??
    document.querySelector<HTMLElement>('#tools button')
  )?.click();
});
/* следим за холстом и за панелью: они меняют размер и без события resize */
const watch = new ResizeObserver(() => {
  if (!session) return;
  fit();
  stage.render();
});
watch.observe(canvas);
watch.observe(hud.footer);

await show.load();
loadCore();
start();
document.querySelector('#wait')!.remove();
/* для снимков и проверок в браузере */
if (import.meta.env.DEV)
  Object.assign(window, {
    game: {
      get session() {
        return session;
      },
      stage,
      show,
      boring,
    },
  });
document.documentElement.dataset.ready = '1';
