/* ═══ СЕРАЯ КОРОБКА ═══ новая картинка на новом ядре. Играть можно, красоты ещё нет.
   Полная прежняя версия лежит в prototype/terrascope-2.html */
import { cloneConfig } from '../core/config';
import { createSession } from '../core/session';
import type { OreId, Session, ToolId } from '../core/types';
import { ORES } from '../content/ores';
import { FIRST_TASKS } from '../content/tasks';
import { TOOLS } from '../content/tools';
import { createHud } from '../ui/hud';
import { buildHole, buildReading } from '../view/marks';
import { createStage } from '../view/stage';
import { buildBodies, buildStrata } from '../view/strata';

const query = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const stage = await createStage(canvas);
let task = 0;
let session: Session;
let tool: ToolId | 'drill' | null = null;
let message = '';

const draw = () => {
  const { mineral, state, money } = session,
    ore = ORES[mineral],
    play = state === 'play';
  hud({
    title: `Найди ${ore.what}`,
    hint: `${ore.look}, ${ore.habit}.`,
    money: `$${money}`,
    message,
    tools: play
      ? [
          ...session.tools.map((id) => ({
            id,
            label: `${TOOLS[id].n} $${session.price(id)}`,
            pressed: tool === id,
            disabled: money < session.price(id) || (id === 'log' && !session.holes.length),
          })),
          { id: 'drill' as const, label: 'Бурить', pressed: tool === 'drill', disabled: false },
        ]
      : [{ id: 'next', label: 'Дальше', pressed: true, disabled: false }],
  });
  stage.render();
};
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
  message = 'Выбери прибор и нажми на карту';
  stage.scene.clear();
  stage.scene.add(buildStrata(session.regional, session.W, session.D));
  stage.resize(session.W, session.D);
  draw();
};
const finish = () => {
  const world = session.reveal();
  if (!world) return;
  stage.scene.clear();
  stage.scene.add(
    buildStrata(world.layer, session.W, session.D),
    buildBodies(world.bodies),
    ...session.holes.map(buildHole),
  );
};
const hud = createHud(document.querySelector('#hud')!, (id) => {
  if (id === 'next') {
    task++;
    return start();
  }
  tool = tool === id ? null : id;
  message = id === 'drill' ? 'Нажми под землёй, куда должен прийти бур' : TOOLS[id].hint;
  draw();
});
canvas.onpointerup = (e) => {
  const p = stage.toWorld(e.clientX, e.clientY);
  if (session.state !== 'play' || !tool || p.x < 0 || p.x > session.W) return;
  if (tool === 'drill') {
    if (p.y < session.ground(p.x) + 60) return;
    const h = session.drill({ x0: p.x, end: { x: p.x, y: Math.min(p.y, session.D - 8) } });
    if (!h) message = 'Не хватает денег на эту скважину';
    else {
      stage.scene.add(buildHole(h));
      message =
        h.end === 'hit'
          ? `Нашли! Точность ${Math.round(h.acc * 100)} %`
          : h.near
            ? 'Пусто, но руда рядом'
            : 'Пусто';
    }
  } else {
    const o = session.measure(tool, p.x, p.y);
    if (o) stage.scene.add(buildReading(session, o));
  }
  finish();
  draw();
};
addEventListener('resize', () => {
  stage.resize(session.W, session.D);
  draw();
});
start();
/* для снимков и проверок в браузере */
if (import.meta.env.DEV)
  Object.assign(window, {
    game: {
      get session() {
        return session;
      },
      stage,
    },
  });
document.documentElement.dataset.ready = '1';
