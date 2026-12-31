/* ═══ ИГРА ═══ склеивает правила, картинку и кнопки.
   Земля отвечает на нажатие прицелом, деньги тратят только кнопки. Полная прежняя версия лежит в prototype/terrascope-2.html */
import { cloneConfig } from '../core/config';
import { createSession } from '../core/session';
import type { OreId, Session, ToolId } from '../core/types';
import { RELICS } from '../content/relics';
import { cash, place } from '../content/scale';
import { FIRST_TASKS } from '../content/tasks';
import { TOOLS } from '../content/tools';
import { listenTo } from '../signal/signal';
import { choose } from '../skins';
import { skin } from '../skins/skin';
import { readJournal } from '../meta/journal';
import { createBrief } from '../ui/brief';
import { createCards } from '../ui/card';
import { createCore, loadCore } from '../ui/core';
import { createHud, type Say } from '../ui/hud';
import { createPanel, depthAt } from '../ui/panel';
import { layout } from '../ui/panel/layout';
import { createPlan } from '../ui/plan';
import { isMute, scan, setMute, tick, wake } from '../ui/sound';
import { createShow } from '../view/show';
import { signAt } from '../view/signs';
import { createStage, STILL } from '../view/stage';
import { listen } from './input';
import { createBoring, rockName } from './boring';
import { createOverlay } from './overlay';
import { hudState, KIT, lanesOf, type Choice, type Cursor } from './state';
import { versionOf } from './versions';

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
let message: Say = '';
/* прицел стоит там, куда нажали. Мышь оставляет только след: по нему сравнивают места */
let aimed: Cursor | null = null,
  hover: Cursor | null = null;

const state = () =>
  hudState({
    session,
    tool,
    busy: false,
    message,
    cursor: hover ?? aimed,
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
    aimed = hover = null;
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
  aimed = { x: session.W / 2, depth: 260 };
  hover = null;
  message = LOOK;
  brief.task(session.mineral, !STILL || query.has('brief'));
  boring.begin();
  cards.verdict(null);
  show.begin(session);
  draw();
  fit();
  stage.home();
  stage.render();
};

const LOOK = 'Рассмотри слои: нажми на след или окаменелость',
  PICK = 'Выбери прибор внизу. Прицел покажет, где он будет мерить';
const within = (x: number, depth: number | null): Cursor => ({
  x: Math.min(session.W, Math.max(0, x)),
  depth: depth !== null && depth > 0 && depth < session.D ? depth : null,
});
/* прицел стоит там, где его оставили: увёл мышь или поднял палец, он не пропадает */
const point = (x: number, depth: number | null = null) => {
  aimed = within(x, depth);
  hud.peek(state());
  aim();
  stage.render();
};
const trail = (at: Cursor | null) => {
  hover = at && (!aimed || Math.abs(at.x - aimed.x) > 6) ? at : null;
  hud.peek(state());
  stage.render();
};
/* здесь этим прибором уже снимали: второй раз он ответит то же самое */
const taken = (id: Choice, x: number) =>
  session.readings.some((o) => o.id === id && Math.abs(o.x - x) < 60);
/* пока прибор выбран, под прицелом видно, какой участок он возьмёт */
const aim = () => {
  const id = tool === 'drill' ? null : tool,
    x = aimed?.x ?? null;
  /* место уже снято: предпросмотр не мешает смотреть на ответ */
  const free = x !== null && id !== null && !taken(id, x);
  show.aim(
    free && session.state === 'play' && !show.working() ? { id, x: Math.round(x / 10) * 10 } : null,
  );
};
/* кнопка у прицела. Уже снятое место второй раз не продаём */
const order = () => {
  if (!tool || tool === 'drill' || !aimed || session.state !== 'play') return null;
  if (taken(tool, aimed.x)) return { text: 'Здесь уже измерено', price: '', off: true };
  const c = session.price(tool);
  return session.money < c
    ? { text: 'Не хватает денег', price: cash(c), off: true }
    : { text: 'Измерить', price: cash(c), off: false };
};
/* двойное нажатие на кнопку: второе попадает уже на землю, его пропускаем */
let hush = 0;
const buy = () => {
  const o = order();
  if (!o || o.off || !aimed) return;
  const r = session.measure(tool as ToolId, aimed.x);
  if (!r) return;
  hush = performance.now() + 450;
  brief.close();
  scan(tool as ToolId);
  const done = show.read(r);
  aim();
  draw();
  void done.then(() => {
    /* пока шла съёмка, игрок мог выбрать другой прибор: тогда его урок важнее */
    const a = versionOf(r),
      v = skin().version[a.key];
    if (v && tool === r.id)
      message = {
        text: `${v.so}.${a.x !== null && Math.abs(a.x - r.x) > 70 ? ` Сильнее всего у отметки ${place(a.x)}.` : ''}`,
        tail: v.next,
      };
    aim();
    draw();
  });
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
      message = PICK;
      return draw();
    }
    if (boring.phase !== 'off') return boring.press(id);
    brief.close();
    tool = tool === id ? null : (id as Choice);
    const l = tool && tool !== 'drill' ? skin().lesson[tool] : null;
    message = l
      ? {
          head: `${l.does}.`,
          text: `Смотри: ${lower(l.look)}.`,
          tail: `Обманет: ${lower(l.fools)}.`,
        }
      : tool
        ? 'Нажми, куда должна прийти труба, и потяни линию, если надо обойти помеху'
        : PICK;
    if (tool === 'drill') {
      show.hurry();
      boring.plan(true);
      /* прицел уже в глубине: сразу показываем путь туда */
      if (aimed?.depth) boring.point(aimed.x, session.ground(aimed.x) + aimed.depth);
    }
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
  order: buy,
});
const lower = (t: string) => (t[1] === t[1]?.toUpperCase() ? t : t[0].toLowerCase() + t.slice(1));
const journal = readJournal(),
  brief = createBrief(root, hud.task),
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
const overlay = createOverlay({ stage, show, hud, panel, boring, lanes, tool: () => tool, order });
stage.onFrame((dt) => {
  if (!session) return;
  const span = stage.span(),
    x = stage.center();
  /* карту увели пальцем: прицел остаётся на экране */
  if (aimed && !boring.live && !show.working()) {
    const edge = Math.min(span / 2, 36 * (span / innerWidth)),
      to = Math.min(x + span / 2 - edge, Math.max(x - span / 2 + edge, aimed.x));
    if (Math.abs(to - aimed.x) > 1) point(to, aimed.depth);
  }
  plan.draw(boring.view());
  hud.tick(dt, boring.live ? boring.status() : null);
  if (boring.bore) core(boring.bore, skin().spark[session.mineral]);
  overlay(session, aimed, hover);
});

/* нажатие с земли и с панели значит одно: прицел сюда. Денег оно не тратит никогда */
const press = (x: number, depth: number | null) => {
  if (boring.live || performance.now() < hush) return;
  point(x, depth);
  if (session.state !== 'play') return;
  if (tool === 'drill') {
    if (depth !== null) boring.point(x, session.ground(x) + depth);
    return;
  }
  const sign = depth === null || depth < 25 ? signAt(session, x, depth ?? 0) : null,
    words = (sign && skin().sign[sign]) || (depth !== null && clue(x, depth));
  if (words) message = words;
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
  const r = RELICS[c.fossil!];
  return `${r.n}, музей заплатит ${cash(r.v)}. ${r.story}`;
};
listen(canvas, stage, {
  hold: (v) => boring.boost(v),
  hover(at) {
    if (!at || boring.live) return trail(null);
    const p = under(at.x, at.y);
    canvas.style.cursor = signAt(session, p.x, p.depth) || clue(p.x, p.depth) ? 'help' : '';
    trail(within(p.x, p.depth));
  },
  tap(px, py) {
    const p = under(px, py);
    press(p.x, p.depth);
  },
  /* за сам прицел можно взяться и тянуть */
  grab(px, py) {
    if (!aimed || boring.phase !== 'off') return false;
    const s = stage.toScreen(aimed.x, session.ground(aimed.x) + (aimed.depth ?? 0));
    return Math.hypot(s.x - px, s.y - py) < 34;
  },
  carry(px, py) {
    const p = under(px, py);
    point(p.x, Math.max(1, p.depth));
  },
});
/* по панели тоже ведут курсор, а в разрезе ещё и целятся */
const read = (e: PointerEvent) =>
  within(stage.toWorld(e.clientX, 0).x, depthAt(lanes(), e.offsetY) ?? aimed?.depth ?? null);
hud.graph.onpointermove = (e) => e.pointerType !== 'touch' && trail(read(e));
hud.graph.onpointerleave = () => trail(null);
hud.graph.onpointerup = (e) => {
  const p = read(e);
  press(p.x, p.depth);
};
/* пробел и ввод: заказать съёмку, на буровой главная кнопка, а на ходу стоп */
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') return brief.close();
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  if ((e.target as HTMLElement).closest?.('button')) return; /* кнопка нажмётся сама */
  e.preventDefault();
  if (boring.phase === 'off') return buy();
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
