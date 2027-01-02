/* ═══ ИГРА ═══ запуск: собирает правила, картинку и кнопки в одно целое.
   Три занятия: осмотр (так всегда, пока ничего не выбрано), разведка прибором и бурение. Земля и графики отвечают
   бесплатно, деньги тратят только кнопки. Части лежат рядом: game.ts общее, screen.ts экран, aiming.ts прицел,
   controls.ts кнопки, pointer.ts указатель. Полная прежняя версия лежит в prototype/terrascope-2.html */
import { choose } from '../skins';
import { skin } from '../skins/skin';
import {
  isOpen,
  mergeJournals,
  mirrorJournal,
  nextTask,
  parseJournal,
  readJournal,
  shareJournal,
  writeJournal,
} from '../meta/journal';
import { readCamp } from '../meta/camp';
import { ambient } from '../ui/ambient';
import { createAbout } from '../ui/about';
import { createBoard } from '../ui/board';
import { createBrief } from '../ui/brief';
import { setBuzzer } from '../ui/buzz';
import { createCards } from '../ui/card';
import { createCore, loadCore } from '../ui/core';
import { createHello } from '../ui/hello';
import { createHud } from '../ui/hud';
import { createPanel } from '../ui/panel';
import { createPlan } from '../ui/plan';
import { createShow } from '../view/show';
import { createStage, STILL } from '../view/stage';
import { seasoned } from './advice';
import { createAiming } from './aiming';
import { createBoring, rockName } from './boring';
import { createContracts } from './contracts';
import { createControls } from './controls';
import type { Game } from './game';
import { openHost } from './host';
import { createInspect } from './inspect';
import { createLoading } from './loading';
import { createOverlay } from './overlay';
import { wirePointer } from './pointer';
import { rescue } from './rescue';
import { createScreen } from './screen';
import { createStats } from './stats';

const loading = createLoading();
addEventListener('error', (e) => loading.fail(e.error));
addEventListener('unhandledrejection', (e) => loading.fail(e.reason));
/* землю рисует видеокарта. Где WebGL 2 нет или он выключен, игрок читает причину словами, а не ошибку из кода */
const drawable = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
};
if (!drawable()) {
  const e = new Error(
    'этому браузеру не хватает WebGL 2, им рисуется земля. Обнови приложение или открой игру на другом устройстве',
  );
  loading.fail(e);
  throw e;
}

const query = new URLSearchParams(location.search);
/* облик выбирается один раз при запуске: ?skin=имя */
choose(query.get('skin'));
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!,
  root = document.querySelector<HTMLElement>('#hud')!;
const [stage, host] = await Promise.all([createStage(canvas), openHost()]),
  show = createShow(stage),
  journal = readJournal();
/* заставка игры уже на экране: окно Telegram может убрать свою */
host.ready();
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
const g = {
  task: pinned === null ? nextTask(journal) : +pinned,
  tool: null,
  message: '',
  size: 'mid',
  was: null,
  folded: null,
  aimed: null,
  hover: null,
  over: false,
  told: false,
  buttons: undefined,
  hush: 0,
  active: false,
  held: 0,
  free: null,
  query,
  pinned,
  canvas,
  root,
  stage,
  show,
  host,
  journal,
  track: createStats(import.meta.env.VITE_STATS_URL, {
    place: host.inside ? 'telegram' : 'web',
    lang: (navigator.language || '').slice(0, 2),
    screen: innerWidth < 700 ? 'phone' : 'wide',
    played: journal.tasks,
  }).track,
} as unknown as Game;
createScreen(g);
createAiming(g);
g.hud = createHud(root, createControls(g));
const { hud } = g;
createContracts(g);
g.brief = createBrief(root, hud.task, {
  head: () => g.conditions(),
  take: g.take,
  board: g.choose,
});
g.board = createBoard(root, g.conditions);
g.about = createAbout(root, host.open);
g.cards = createCards(root, hud.chest, journal, () => g.about.show(true));
g.hello = createHello(root, {
  start: g.choose,
  wander: () => g.stroll(true),
  about: () => g.about.show(true),
});
g.inspect = createInspect({
  stage,
  show,
  session: () => g.session,
  glass: hud.look.glass,
  novice: () => !seasoned(journal),
});
g.boring = createBoring({
  stage,
  show,
  journal,
  session: () => g.session,
  message: (t) => (g.message = t),
  shout: (t) => hud.shout(t, skin().spark[g.session.mineral]),
  draw() {
    if (g.boring.phase === 'off' && g.tool === 'drill') g.tool = null;
    g.draw();
  },
  unveil() {
    g.was ??= g.size;
    g.size = 'low';
  },
  relic: g.cards.relic,
  verdict: g.cards.verdict,
  contract: g.contract,
  task: () => g.task,
  track: (e, data) => g.track(e, { stage: g.task, ...data }),
});
const core = createCore(hud.core, rockName),
  plan = createPlan({
    drag(h, px, py) {
      const p = stage.toWorld(px, py);
      g.boring.drag(h.kind, h.i, p.x, p.y);
      g.follow();
    },
    tap(h) {
      g.boring.drop(h.kind, h.i);
      g.follow();
    },
  });
root.prepend(plan.root);
const panel = createPanel(hud.graph),
  overlay = createOverlay({
    stage,
    show,
    hud,
    panel,
    boring: g.boring,
    lanes: g.lanes,
    tool: () => g.tool,
    order: g.survey.order,
    spots: g.inspect.spots,
    name: g.inspect.name,
  });
let since = 0;
stage.onFrame((dt) => {
  if (!g.session) return;
  const span = stage.span(),
    x = stage.center();
  /* карту увели пальцем: прицел остаётся на экране */
  if (g.aimed && !g.boring.live && !show.working() && !hud.walk.on) {
    const edge = Math.min(span / 2, 36 * (span / innerWidth)),
      to = Math.min(x + span / 2 - edge, Math.max(x - span / 2 + edge, g.aimed.x));
    if (Math.abs(to - g.aimed.x) > 1) {
      g.point(to, g.aimed.depth);
      /* карточка рассказывала про место, с которого прицел уже уехал */
      if (g.hud.look.open) g.hud.look.show(null);
    }
  }
  plan.draw(g.boring.view());
  const live = g.boring.live;
  if (!live)
    hud.locator.draw({
      session: g.session,
      center: x,
      span,
      aim: g.aimed?.x ?? null,
      stroll: hud.walk.on,
    });
  /* голос долины: у водопада и реки вода громче, под землёй тихо */
  ambient(
    dt,
    live ? 0.06 : hud.walk.on ? 1 : 0.55,
    0.35 + (hud.walk.on ? 0.65 * Math.max(0, 1 - Math.abs(x + 500) / 900) : 0),
  );
  g.hud.tick(dt, g.boring.live ? g.boring.status() : null);
  if (g.boring.bore) core(g.boring.bore, skin().spark[g.session.mineral]);
  if (g.boring.bore && (since += dt) > 0.25) {
    since = 0;
    g.hud.peek(g.state());
  }
  overlay(g.session, g.aimed, g.hover);
});
wirePointer(g);
rescue(canvas, loading.stop, () => g.camp?.flush());
/* вторая вкладка закрыла контракт: открытая здесь доска это покажет */
shareJournal(journal, () => g.board.open && g.choose());

/* контракт взяли раньше, чем доехала земля */
g.dig = (then) => {
  loading.back();
  show.dig().then(() => {
    then();
    loading.done();
  }, loading.stuck);
};
g.track('launch');
/* снимки и проверки ставят участок сами: ни записи экспедиции, ни доски у них нет */
const staged = STILL || pinned !== null || query.has('seed'),
  saved = staged ? null : readCamp();
g.keep = !staged;
/* контракт уже в работе: нужна и земля. Иначе игрок сперва увидит долину, а земля едет, пока он читает */
const work = staged || (!!saved?.begun && isOpen(journal, saved.stage));
await Promise.all([show.load(), ...(work ? [show.dig()] : [])]);
for (const e of ['pagehide', 'visibilitychange']) addEventListener(e, () => g.camp?.flush(), true);
if (query.has('hello')) g.rest();
else if (staged) {
  g.active = true;
  g.start();
} else if (saved && work) {
  /* контракт в работе: сразу к нему, без приветствия и без вопросов */
  g.task = saved.stage;
  g.active = true;
  g.start(saved);
} else g.rest();
if (query.has('brief')) g.conditions();
loading.done();
/* остальное едет, пока игрок в долине. Не вышло сейчас: попробуем ещё раз, когда он возьмёт контракт */
show.dig().then(loadCore, () => {});
/* для снимков и проверок в браузере */
if (import.meta.env.DEV)
  Object.assign(window, {
    game: {
      get session() {
        return g.session;
      },
      stage,
      show,
      boring: g.boring,
      hud,
    },
  });
document.documentElement.dataset.ready = '1';
