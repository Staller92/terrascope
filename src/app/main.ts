/* ═══ ИГРА ═══ склеивает правила, картинку и кнопки.
   Полная прежняя версия лежит в prototype/terrascope-2.html */
import { cloneConfig } from '../core/config';
import { createSession } from '../core/session';
import type { OreId, Session, ToolId } from '../core/types';
import { ORES } from '../content/ores';
import { FIRST_TASKS } from '../content/tasks';
import { TOOLS } from '../content/tools';
import { listenTo } from '../signal/signal';
import { choose } from '../skins';
import { skin } from '../skins/skin';
import { createGraph } from '../ui/graph';
import { createHud, type HudState } from '../ui/hud';
import { say } from '../ui/profile';
import { isMute, scan, setMute, tick, wake } from '../ui/sound';
import { createShow } from '../view/show';
import { createStage } from '../view/stage';
import { listen } from './input';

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
const nameOf = (id: ToolId) => skin().name[id] ?? TOOLS[id].n;
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!,
  root = document.querySelector<HTMLElement>('#hud')!;
/* каротаж автор убрал: в игре его нет ни на кнопках, ни в сессии */
const ROLES: { word: string; ids: ToolId[] }[] = [
  { word: 'where', ids: ['mag', 'grav'] },
  { word: 'what', ids: ['soil', 'rad'] },
  { word: 'deep', ids: ['cur', 'ip', 'snd'] },
];
const KIT = ROLES.flatMap((r) => r.ids);
const UNDER = new Set<ToolId>(['cur', 'ip', 'snd']);
const stage = await createStage(canvas),
  show = createShow(stage);
let task = +(query.get('task') ?? 0);
let session: Session;
let tool: ToolId | 'drill' | null = null;
let message = '';
let busy = false;
let cursor: number | null = null;

const state = (): HudState => {
  const { mineral, money, readings } = session,
    ore = ORES[mineral],
    play = session.state === 'play',
    /* пока прибор не закончил, подпись молчит */
    done = readings.filter((o) => show.part(o) >= 1);
  return {
    title: `Найди ${ore.what}`,
    hint: `${ore.look}, ${ore.habit}.`,
    money: `$${money}`,
    message,
    graph: readings.length > 0,
    layers: KIT.filter((id) => readings.some((o) => o.id === id)).map((id) => ({
      id,
      name: nameOf(id),
      value: say(done, id, cursor),
      on: !show.hidden.has(id),
      active: tool === id,
    })),
    groups:
      play || busy
        ? [
            ...ROLES.map((r) => ({
              title: skin().word[r.word],
              tools: r.ids.map((id) => ({
                id,
                name: nameOf(id),
                price: `$${session.price(id)}`,
                pressed: tool === id,
                disabled: busy || money < session.price(id),
              })),
            })),
            {
              title: skin().word.check,
              tools: [
                {
                  id: 'drill',
                  name: 'Бурить',
                  price: '',
                  pressed: tool === 'drill',
                  disabled: busy,
                },
              ],
            },
          ]
        : [
            {
              title: '',
              tools: [{ id: 'next', name: 'Дальше', price: '', pressed: false, disabled: false }],
            },
          ],
  };
};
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

const point = (x: number | null) => {
  cursor = x === null ? null : Math.min(session.W, Math.max(0, x));
  hud.peek(state());
  aim();
  stage.render();
};
/* пока прибор выбран, под курсором видно, какой участок он возьмёт */
const aim = () => {
  const id = tool === 'drill' ? null : tool;
  /* место уже снято: предпросмотр не мешает смотреть на ответ */
  const seen = session.readings.some((o) => o.id === id && Math.abs(o.x - (cursor ?? 0)) < 60);
  show.ghost(
    id && cursor !== null && !seen && session.state === 'play' && !busy && !show.working()
      ? {
          x: Math.round(cursor / 10) * 10,
          half: session.half(id),
          under: UNDER.has(id),
          tone: skin().tone[id],
        }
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
        ? 'Нажми под землёй, куда должен прийти бур'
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
const graph = createGraph(hud.graph);
/* график, курсор и метки глубины едут вместе с камерой */
stage.onFrame(() => {
  if (!session) return;
  const span = stage.span(),
    x = stage.center(),
    floor = hud.footer.getBoundingClientRect().top;
  if (session.readings.length)
    graph({
      readings: session.readings,
      part: show.part,
      hidden: show.hidden,
      active: tool === 'drill' ? null : tool,
      left: x - span / 2,
      span,
      width: session.W,
      cursor,
    });
  hud.overlay(
    cursor === null || !session.readings.length
      ? null
      : stage.toScreen(cursor, session.ground(cursor)),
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
listen(canvas, stage, {
  hover: (px) => point(px === null ? null : stage.toWorld(px, 0).x),
  tap(px, py) {
    const p = stage.toWorld(px, py);
    point(p.x);
    if (busy || session.state !== 'play' || !tool || p.x < 0 || p.x > session.W) return;
    if (tool === 'drill') return void drill(p.x, p.y);
    const o = session.measure(tool, p.x, p.y);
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
  },
});
/* по графику тоже можно вести пальцем: курсор один на землю и на график */
hud.graph.onpointermove = hud.graph.onpointerdown = (e) => point(stage.toWorld(e.clientX, 0).x);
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
