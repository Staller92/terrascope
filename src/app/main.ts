/* ═══ ИГРА ═══ склеивает правила, картинку и кнопки.
   Три занятия: осмотр (так всегда, пока ничего не выбрано), разведка прибором и бурение. Земля и графики отвечают на нажатие
   бесплатно, деньги тратят только кнопки. Полная прежняя версия лежит в prototype/terrascope-2.html */
import { cloneConfig } from '../core/config';
import { createSession } from '../core/session';
import type { OreId, Session, ToolId } from '../core/types';
import { cash } from '../content/scale';
import { contractAt, SEASON } from '../content/tasks';
import { listenTo } from '../signal/signal';
import { choose } from '../skins';
import { skin } from '../skins/skin';
import {
  mergeJournals,
  mirrorJournal,
  parseJournal,
  readJournal,
  writeJournal,
} from '../meta/journal';
import { createBrief } from '../ui/brief';
import { createCards } from '../ui/card';
import { createCore, loadCore } from '../ui/core';
import { createHud, type Say } from '../ui/hud';
import { createPanel, depthAt } from '../ui/panel';
import { IN_SECTION, nearest, SIZES, type Size } from '../ui/panel/layout';
import { createPlan } from '../ui/plan';
import { buzz, setBuzzer } from '../ui/buzz';
import { isMute, scan, setMute, tick, wake } from '../ui/sound';
import { createShow } from '../view/show';
import { createStage, STILL } from '../view/stage';
import { answerOf, lessonOf, seasoned } from './advice';
import { createBoring, rockName } from './boring';
import { openHost } from './host';
import { listen } from './input';
import { createInspect } from './inspect';
import { summaryOf } from './summary';
import { listenKeys } from './keys';
import { createOverlay } from './overlay';
import { hudState, KIT, panelOf, type Choice, type Cursor } from './state';
import { createSurvey } from './survey';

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
const [stage, host] = await Promise.all([createStage(canvas), openHost()]),
  show = createShow(stage),
  journal = readJournal();
/* в Telegram журнал лежит ещё и в его облаке: он один на всех устройствах игрока */
if (host.inside) {
  const far = parseJournal(await host.load('journal'));
  if (far) Object.assign(journal, mergeJournals(journal, far));
  mirrorJournal((text) => host.save('journal', text));
  if (far) writeJournal(journal);
  setBuzzer(host.haptic);
}
/* какой контракт на очереди, знает журнал. ?task=N ставит нужный: для снимков и проверок */
const pinned = query.get('task');
let task = pinned === null ? journal.stage : +pinned;
let session: Session;
let tool: Choice = null;
let message: Say = '';
/* высоту панели выбирает игрок, она живёт до конца игры */
let size: Size = 'mid',
  was: Size | null = null /* какой она была до развязки */,
  folded: Size | null = null; /* и какой была до того, как её свернули одним касанием */
/* прицел стоит там, куда нажали. Мышь оставляет только след: по нему сравнивают места */
let aimed: Cursor | null = null,
  hover: Cursor | null = null;

const state = () =>
  hudState({
    session,
    tool,
    message,
    size,
    buttons,
    live: boring.live,
    /* на спуске цифры у графиков говорят про место под долотом */
    cursor: boring.bore ? { x: boring.bore.tip.x, depth: null } : (hover ?? aimed),
    hidden: show.hidden,
    part: show.part,
    rig: boring.phase === 'off' ? null : boring.groups(),
    /* выполнен: следующий контракт, после сезона свободная разведка. Сорван: тот же контракт на новом участке */
    next:
      session.state !== 'won'
        ? skin().word.next
        : journal.stage >= SEASON.length
          ? skin().word.free
          : skin().word.onward,
  });
const lanes = () => panelOf(session, boring.live, size, buttons).lanes;
/* развязка: прицел больше не заслоняет находку, пока игрок сам не поведёт курсором */
let over = false,
  told = false; /* про «оставить один прибор» уже сказали */
const draw = () => {
  if (session.state !== 'play' && !over) {
    over = true;
    aimed = hover = null;
  }
  hud.draw(state());
  stage.render();
  /* контракт начат: окно не закроется от случайного жеста без вопроса */
  host.busy(session.state === 'play' && session.readings.length + session.holes.length > 0);
};
/* сколько места внизу заняли сами кнопки: от этого зависит, до какой высоты можно раскрыть графики */
let buttons: number | undefined;
const fit = () => {
  const foot = hud.footer.getBoundingClientRect().height,
    tools = foot - hud.graph.parentElement!.getBoundingClientRect().height;
  if (tools > 20 && Math.abs(tools - (buttons ?? 0)) > 1) {
    buttons = tools;
    if (session?.readings.length) draw();
  }
  root.style.setProperty('--foot', `${foot}px`);
  root.classList.toggle('tight', innerHeight - foot < 300);
  stage.resize(session.W, session.D, foot);
};
const start = () => {
  const t = contractAt(task, journal.streak),
    cfg = cloneConfig();
  Object.assign(cfg.map, t.c);
  cfg.money.budget = t.budget;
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
  size = was ?? size;
  was = null;
  /* прицел есть с первой секунды: посередине, чтобы ничего не подсказывать */
  aimed = { x: session.W / 2, depth: 260 };
  hover = null;
  message = inspect.count() >= KNOWS ? '' : LOOK;
  brief.task(
    session.mineral,
    !STILL || query.has('brief'),
    !seasoned(journal),
    `${contract()} · бюджет ${cash(t.budget)}`,
  );
  hud.look.show(null);
  inspect.forget();
  boring.begin();
  cards.verdict(null);
  show.begin(session);
  draw();
  fit();
  stage.home();
  stage.render();
};

/* «Контракт 2 из 6», после сезона «Свободная разведка» */
function contract() {
  const w = skin().word;
  return task < SEASON.length ? `${w.contract} ${task + 1} из ${SEASON.length}` : w.free;
}
const SOLO = 'Подержи подпись прибора, и на графиках останется он один',
  KNOWS = 2,
  LOOK = 'Нажми на породу, след или кость и рассмотри их. Это бесплатно',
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
const survey = createSurvey({ show, session: () => session, tool: () => tool, at: () => aimed }),
  aim = survey.preview;
/* двойное нажатие на кнопку: второе попадает уже на землю, его пропускаем */
let hush = 0;
const buy = () => {
  const o = survey.order();
  if (!o || o.off || !aimed) return;
  const r = session.measure(tool as ToolId, aimed.x);
  if (!r) return;
  hush = performance.now() + 450;
  scan(r.id);
  buzz(12, 'order');
  /* купленный ответ должен быть виден, даже если панель свёрнута */
  const lane = IN_SECTION.includes(r.id) ? 'section' : r.id;
  if (!lanes().some((l) => l.id === lane)) size = 'mid';
  const done = show.read(r);
  aim();
  draw();
  void done.then(() => {
    /* прибор отработал и отложен: дальше снова осмотр, ответ остаётся на графике.
       Пока шла съёмка, игрок мог взять другой прибор: тогда его урок важнее */
    if (tool === r.id || (!tool && !hud.look.open)) {
      message = answerOf(r, seasoned(journal), session) ?? message;
      tool = null;
    }
    aim();
    draw();
  });
};
const hud = createHud(root, {
  pick(id) {
    wake();
    tick();
    if (id === 'next') {
      /* выполнен: журнал выдаёт следующий. Сорван: тот же контракт на новом участке */
      task = pinned === null ? journal.stage : task + 1;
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
    hud.look.show(null);
    tool = tool === id ? null : (id as Choice);
    message =
      tool === 'drill'
        ? 'Нажми, куда должна прийти труба, и потяни линию, если надо обойти помеху'
        : tool
          ? lessonOf(tool, seasoned(journal))
          : PICK;
    if (tool === 'drill') {
      show.hurry();
      boring.plan(true);
      /* прицел уже в глубине: сразу показываем путь туда */
      if (aimed?.depth) boring.point(aimed.x, session.ground(aimed.x) + aimed.depth);
    } else if (tool && aimed) {
      /* прибор меряет полосу вокруг прицела: показываем её целиком, а не половину за краем экрана */
      const span = stage.span(),
        half = Math.min(session.half(tool), span / 2 - 20);
      if (Math.abs(aimed.x - stage.center()) + half > span / 2) stage.look(aimed.x);
    }
    aim();
    draw();
  },
  layer(id) {
    show.toggle(id);
    /* один раз подсказываем, что прибор можно оставить одного */
    if (!told && session.state === 'play' && !boring.live) message = SOLO;
    told = true;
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
  /* сводка места: что здесь видел и что сказал каждый прибор */
  brief() {
    if (!aimed || boring.live) return;
    const done = session.readings.filter((o) => show.part(o) >= 1);
    message = '';
    const section = lanes().find((l) => l.id === 'section'),
      graph = hud.graph.getBoundingClientRect();
    hud.look.show(null);
    hud.digest.show(summaryOf(session, done, aimed.x, inspect.noticed(aimed.x)), {
      left: stage.toScreen(aimed.x, 0).x >= innerWidth / 2,
      /* на телефоне лист растёт снизу и не выше нижнего края томограммы */
      room: innerHeight - graph.top - (section ? section.top + section.height : 0) - 14,
    });
    draw();
  },
  size: (d) => resize(SIZES[SIZES.indexOf(size) + d] ?? size),
  /* одно касание ручки убирает графики и возвращает их на прежнюю высоту */
  fold() {
    if (size === 'low') return resize(folded ?? 'mid');
    folded = size;
    resize('low');
  },
  /* подержал подпись прибора: на графиках остался он один. Ещё раз: вернулись все */
  solo(id) {
    const all = KIT.filter((k) => session.readings.some((o) => o.id === k)),
      alone = all.every((k) => show.hidden.has(k) === (k !== id));
    for (const k of all) if (show.hidden.has(k) !== (!alone && k !== id)) show.toggle(k);
    draw();
  },
  /* панель тянут пальцем: она встаёт на ближайшую из трёх высот */
  pull(up, first) {
    const tall = (q: Size) => panelOf(session, boring.live, q, buttons).height;
    if (first) held = tall(size);
    resize(nearest({ low: tall('low'), mid: tall('mid'), tall: tall('tall') }, held + up));
  },
});
let held = 0;
const resize = (to: Size) => {
  if (to === size) return;
  size = to;
  hud.look.show(null);
  draw();
};
const brief = createBrief(root, hud.task),
  cards = createCards(root, hud.chest, journal),
  core = createCore(hud.core, rockName),
  inspect = createInspect({
    stage,
    show,
    session: () => session,
    glass: hud.look.glass,
    novice: () => !seasoned(journal),
  });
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
  unveil() {
    was ??= size;
    size = 'low';
  },
  relic: cards.relic,
  verdict: cards.verdict,
  contract,
});
/* цель скважины и прицел одно и то же место: потянул цель, и вертикаль на графиках поехала с ней */
const follow = () => {
  const t = boring.goal;
  if (!t) return;
  hover = null;
  point(t.x, t.y - session.ground(t.x));
};
const plan = createPlan({
  drag(g, px, py) {
    const p = stage.toWorld(px, py);
    boring.drag(g.kind, g.i, p.x, p.y);
    follow();
  },
  tap(g) {
    boring.drop(g.kind, g.i);
    follow();
  },
});
root.prepend(plan.root);
const panel = createPanel(hud.graph);
const overlay = createOverlay({
  stage,
  show,
  hud,
  panel,
  boring,
  lanes,
  tool: () => tool,
  order: survey.order,
  spots: inspect.spots,
});
let since = 0;
stage.onFrame((dt) => {
  if (!session) return;
  const span = stage.span(),
    x = stage.center();
  /* карту увели пальцем: прицел остаётся на экране */
  if (aimed && !boring.live && !show.working()) {
    const edge = Math.min(span / 2, 36 * (span / innerWidth)),
      to = Math.min(x + span / 2 - edge, Math.max(x - span / 2 + edge, aimed.x));
    if (Math.abs(to - aimed.x) > 1) {
      point(to, aimed.depth);
      /* карточка рассказывала про место, с которого прицел уже уехал */
      if (hud.look.open) hud.look.show(null);
    }
  }
  plan.draw(boring.view());
  hud.tick(dt, boring.live ? boring.status() : null);
  if (boring.bore) core(boring.bore, skin().spark[session.mineral]);
  if (boring.bore && (since += dt) > 0.25) {
    since = 0;
    hud.peek(state());
  }
  overlay(session, aimed, hover);
});

/* нажатие с земли и с графика ставит прицел. Денег оно не тратит никогда */
const press = (x: number, depth: number | null, wall: boolean) => {
  if (boring.live || performance.now() < hush) return;
  point(x, depth);
  if (session.state !== 'play') return;
  if (tool === 'drill') {
    if (depth !== null) boring.point(x, session.ground(x) + depth);
    return;
  }
  if (!tool) {
    /* осмотр: земля показывает карточку, график просто читают */
    const seen = wall && depth !== null ? inspect.look(x, depth) : null;
    /* кто уже рассмотрел пару вещей, тому подсказка про осмотр не нужна: пусть видит землю */
    if (seen || inspect.count() >= KNOWS) message = '';
    else if (wall) message = LOOK;
    hud.look.show(seen, stage.toScreen(x, session.ground(within(x, 0).x) + (depth ?? 0)));
  }
  draw();
};
const under = (px: number, py: number) => {
  const p = stage.toWorld(px, py);
  return { x: p.x, depth: p.y - session.ground(Math.min(session.W, Math.max(0, p.x))) };
};
listen(canvas, stage, {
  hold: (v) => boring.boost(v),
  hover(at) {
    if (!at || boring.live) return trail(null);
    const p = under(at.x, at.y);
    canvas.style.cursor = tool ? 'crosshair' : inspect.odd(p.x, p.depth) ? 'help' : '';
    trail(within(p.x, p.depth));
  },
  tap(px, py) {
    const p = under(px, py);
    press(p.x, p.depth, true);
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
  press(p.x, p.depth, false);
};
listenKeys({
  back() {
    if (brief.open) return brief.close();
    if (hud.look.open) return hud.look.show(null);
    if (boring.phase === 'plan') document.querySelector<HTMLElement>('#tools button')?.click();
    else if (boring.phase === 'off' && tool) {
      tool = null;
      message = PICK;
      aim();
      draw();
    }
  },
  main() {
    if (boring.phase === 'off') buy();
    return boring.phase === 'off';
  },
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
host.ready();
