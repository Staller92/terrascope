/* ═══ ИГРА ═══ склеивает правила, картинку и кнопки.
   Полная прежняя версия лежит в prototype/terrascope-2.html */
import { cloneConfig } from '../core/config';
import { createSession } from '../core/session';
import type { OreId, Session } from '../core/types';
import { FIRST_TASKS } from '../content/tasks';
import { TOOLS } from '../content/tools';
import { listenTo } from '../signal/signal';
import { choose } from '../skins';
import { skin } from '../skins/skin';
import { createHud } from '../ui/hud';
import { createPanel, depthAt } from '../ui/panel';
import { layout } from '../ui/panel/layout';
import { isMute, scan, setMute, tick, wake } from '../ui/sound';
import { createShow } from '../view/show';
import { createStage } from '../view/stage';
import { listen } from './input';
import { hudState, KIT, type Choice, type Cursor } from './state';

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
let busy = false;
let cursor: Cursor | null = null;

const state = () =>
  hudState({ session, tool, busy, message, cursor, hidden: show.hidden, part: show.part });
const lanes = () => layout(new Set(session.readings.map((o) => o.id)), innerHeight).lanes;
const draw = () => {
  hud.draw(state());
  stage.render();
};
const fit = () => stage.resize(session.W, session.D, hud.footer.getBoundingClientRect().height);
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
  cursor = null;
  message = 'Выбери прибор и нажми на землю';
  show.begin(session);
  draw();
  fit();
  stage.home();
  stage.render();
};

const point = (x: number | null, depth: number | null = null) => {
  cursor =
    x === null
      ? null
      : {
          x: Math.min(session.W, Math.max(0, x)),
          depth: depth !== null && depth > 0 && depth < session.D ? depth : null,
        };
  hud.peek(state());
  aim();
  stage.render();
};
/* пока прибор выбран, под курсором видно, какой участок он возьмёт */
const aim = () => {
  const id = tool === 'drill' ? null : tool,
    x = cursor?.x ?? null;
  /* место уже снято: предпросмотр не мешает смотреть на ответ */
  const seen = x !== null && session.readings.some((o) => o.id === id && Math.abs(o.x - x) < 60);
  show.aim(
    id && x !== null && !seen && session.state === 'play' && !busy && !show.working()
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
    tool = tool === id ? null : id;
    message = !tool
      ? 'Выбери прибор и нажми на землю'
      : id === 'drill'
        ? 'Нажми точку в земле или в разрезе: туда придёт бур'
        : (skin().hint[id] ?? TOOLS[id].hint);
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
});
const panel = createPanel(hud.graph);
/* панель, курсор и метки глубины едут вместе с камерой */
stage.onFrame(() => {
  if (!session) return;
  const span = stage.span(),
    x = stage.center(),
    floor = hud.footer.getBoundingClientRect().top;
  if (session.readings.length)
    panel({
      readings: session.readings,
      lanes: lanes(),
      part: show.part,
      hidden: show.hidden,
      active: tool === 'drill' ? null : tool,
      faults: session.cracks,
      left: x - span / 2,
      span,
      width: session.W,
      cursor,
      aim: tool === 'drill',
    });
  const at = cursor && session.readings.length ? cursor : null,
    top = at ? session.ground(at.x) : 0;
  hud.overlay(
    at && stage.toScreen(at.x, top),
    at && at.depth !== null ? stage.toScreen(at.x, top + at.depth) : null,
    floor,
    (d) => stage.toScreen(x + span / 2, session.ground(Math.min(session.W, x + span / 2)) + d).y,
  );
});

const drill = async (x: number, y: number) => {
  if (y < session.ground(x) + 60) return;
  const h = session.drill({ x0: x, end: { x, y: Math.min(y, session.D - 8) } });
  if (!h) {
    message = 'Не хватает денег на эту скважину';
    return draw();
  }
  show.hurry();
  busy = true;
  message = 'Бурим';
  draw();
  await show.drill(h);
  message =
    h.end === 'hit'
      ? `Нашли! Точность ${Math.round(h.acc * 100)} %`
      : h.near
        ? 'Пусто, но руда рядом'
        : 'Пусто';
  busy = false;
  const world = session.reveal();
  const [tx, ty] = h.pts[h.pts.length - 1];
  if (world) await show.reveal(world, { x: tx, y: ty });
  draw();
};
/* одно и то же действие с земли и с панели: место плюс глубина */
const act = (x: number, depth: number | null) => {
  if (busy || session.state !== 'play' || !tool || x < 0 || x > session.W) return;
  if (tool === 'drill') {
    if (depth !== null) void drill(x, session.ground(x) + depth);
    return;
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
listen(canvas, stage, {
  hover(at) {
    if (!at) return point(null);
    const p = under(at.x, at.y);
    point(p.x, p.depth);
  },
  tap(px, py) {
    const p = under(px, py);
    point(p.x, p.depth);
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
/* следим за холстом и за панелью: они меняют размер и без события resize */
const watch = new ResizeObserver(() => {
  if (!session) return;
  fit();
  stage.render();
});
watch.observe(canvas);
watch.observe(hud.footer);

await show.load();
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
    },
  });
document.documentElement.dataset.ready = '1';
