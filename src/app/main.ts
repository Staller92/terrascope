/* ═══ ИГРА ═══ склеивает правила, картинку и кнопки.
   Полная прежняя версия лежит в prototype/terrascope-2.html */
import { cloneConfig } from '../core/config';
import { createSession } from '../core/session';
import type { OreId, Session, ToolId } from '../core/types';
import { ORES } from '../content/ores';
import { FIRST_TASKS } from '../content/tasks';
import { TOOLS } from '../content/tools';
import { createHud } from '../ui/hud';
import { createShow } from '../view/show';
import { createStage } from '../view/stage';

/* игра не запустилась: игрок видит причину, а не пустой экран */
const trouble = (e: unknown) => {
  const p = document.querySelector('#wait');
  if (p && e) p.textContent = `Игра не запустилась: ${e instanceof Error ? e.message : String(e)}`;
};
addEventListener('error', (e) => trouble(e.error));
addEventListener('unhandledrejection', (e) => trouble(e.reason));

const query = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!,
  root = document.querySelector<HTMLElement>('#hud')!;
const stage = await createStage(canvas),
  show = createShow(stage);
let task = +(query.get('task') ?? 0);
let session: Session;
let tool: ToolId | 'drill' | null = null;
let message = '';
let busy = false;

const draw = () => {
  const { mineral, state, money } = session,
    ore = ORES[mineral],
    play = state === 'play';
  hud({
    title: `Найди ${ore.what}`,
    hint: `${ore.look}, ${ore.habit}.`,
    money: `$${money}`,
    message,
    tools:
      play || busy
        ? [
            ...session.tools.map((id) => ({
              id,
              label: `${TOOLS[id].n} $${session.price(id)}`,
              pressed: tool === id,
              disabled:
                busy || money < session.price(id) || (id === 'log' && !session.holes.length),
            })),
            { id: 'drill' as const, label: 'Бурить', pressed: tool === 'drill', disabled: busy },
          ]
        : [{ id: 'next', label: 'Дальше', pressed: true, disabled: false }],
  });
  stage.render();
};
const fit = () =>
  stage.resize(session.W, session.D, root.querySelector('footer')!.getBoundingClientRect().height);
const start = () => {
  const t = FIRST_TASKS[task % FIRST_TASKS.length],
    cfg = cloneConfig();
  Object.assign(cfg.map, t.c);
  session = createSession({
    seed: +(query.get('seed') ?? Date.now() % 1e6),
    mineral: (query.get('ore') as OreId) ?? t.m,
    cfg,
  });
  tool = null;
  message = 'Выбери прибор и нажми на землю. Карту можно тянуть вбок';
  show.begin(session);
  stage.look(session.W / 2);
  draw();
  fit();
  stage.render();
};
const hud = createHud(root, (id) => {
  if (id === 'next') {
    task++;
    return start();
  }
  tool = tool === id ? null : id;
  message = id === 'drill' ? 'Нажми под землёй, куда должен прийти бур' : TOOLS[id].hint;
  draw();
});

const drill = async (x: number, y: number) => {
  if (y < session.ground(x) + 60) return;
  const h = session.drill({ x0: x, end: { x, y: Math.min(y, session.D - 8) } });
  if (!h) {
    message = 'Не хватает денег на эту скважину';
    return draw();
  }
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
const tap = (px: number, py: number) => {
  const p = stage.toWorld(px, py);
  if (busy || session.state !== 'play' || !tool || p.x < 0 || p.x > session.W) return;
  if (tool === 'drill') return void drill(p.x, p.y);
  const o = session.measure(tool, p.x, p.y);
  if (o) show.read(o);
  draw();
};

/* короткое нажатие это действие, протяжка двигает карту */
let hold: { x: number; from: number; moved: boolean } | null = null;
canvas.onpointerdown = (e) => {
  hold = { x: e.clientX, from: e.clientX, moved: false };
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (!hold) return;
  hold.moved ||= Math.abs(e.clientX - hold.from) > 8;
  if (hold.moved) stage.drag(e.clientX - hold.x);
  hold.x = e.clientX;
  stage.render();
};
canvas.onpointerup = (e) => {
  if (hold && !hold.moved) tap(e.clientX, e.clientY);
  hold = null;
};
canvas.onpointercancel = () => (hold = null);
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    stage.drag(-(Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY));
    stage.render();
  },
  { passive: false },
);
addEventListener('keydown', (e) => {
  const d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
  if (d) stage.drag(d * innerWidth * 0.12);
  stage.render();
});
/* следим за самим холстом: панель, в которой открыта игра, меняет размер и без события resize */
new ResizeObserver(() => {
  if (!session) return;
  fit();
  stage.render();
}).observe(canvas);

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
