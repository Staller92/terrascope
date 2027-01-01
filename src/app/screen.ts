/* ═══ ИГРА: ЭКРАН ═══ что написано на экране сейчас, как он перерисовывается и как начинается новый участок */
import { cloneConfig } from '../core/config';
import { createSession } from '../core/session';
import type { OreId } from '../core/types';
import { cash } from '../content/scale';
import { contractAt, SEASON } from '../content/tasks';
import { TOOLS } from '../content/tools';
import { newCamp, replayCamp, watchCamp, type Back } from '../meta/camp';
import { seasonDone } from '../meta/journal';
import { listenTo } from '../signal/signal';
import { skin } from '../skins/skin';
import { STILL } from '../view/stage';
import { seasoned } from './advice';
import type { Game } from './game';
import { hudState, KIT, panelOf } from './state';
import { measured } from './summary';

/* под пальцем порода называет себя сама, а карточка открывается, если подержать */
const touch = () => matchMedia('(pointer: coarse)').matches;
export const KNOWS = 2,
  WALK = 'Нажми дважды на долину: всё лишнее исчезнет, и можно просто погулять',
  HOLD = 'Подержи палец на графике: покажу все ответы в этом месте',
  look = () =>
    touch()
      ? 'Нажми на след или кость и рассмотри их. Породу подержи. Это бесплатно'
      : 'Нажми на породу, след или кость и рассмотри их. Это бесплатно',
  PICK = 'Выбери прибор внизу. Прицел покажет, где он будет мерить';

export const createScreen = (g: Game) => {
  const { stage, show, host, journal, query, root } = g;
  g.state = () =>
    hudState({
      session: g.session,
      tool: g.tool,
      message: g.message,
      size: g.size,
      buttons: g.buttons,
      free: g.free,
      live: g.boring.live,
      /* на спуске цифры у графиков говорят про место под долотом */
      cursor: g.boring.bore ? { x: g.boring.bore.tip.x, depth: null } : (g.hover ?? g.aimed),
      hidden: show.hidden,
      part: show.part,
      rig: g.boring.phase === 'off' ? null : g.boring.groups(),
      ask:
        g.boring.phase !== 'off' || g.session.state !== 'play' || !g.session.readings.length
          ? null
          : g.aimed &&
              measured(
                g.session.readings.filter((o) => show.part(o) >= 1),
                g.aimed.x,
              )
            ? 'ready'
            : 'quiet',
      first: !g.tool && !g.session.readings.length ? g.first() : null,
      /* выполнен: следующий контракт, после сезона свободная разведка. Сорван: тот же контракт на новом участке */
      next:
        g.session.state !== 'won'
          ? skin().word.next
          : seasonDone(journal)
            ? skin().word.free
            : skin().word.onward,
    });
  g.lanes = () => panelOf(g.session, g.boring.live, g.size, g.buttons, g.free).lanes;
  /* подсказку прочитали: она сворачивается сама и отдаёт место земле. Время по длине, с запасом на медленное чтение.
     Не трогаем то, что ждёт действия: урок с кнопкой, бурение и первый шаг самого первого контракта */
  let told: unknown = '',
    timer = 0;
  const fade = () => {
    if (g.message === told) return;
    told = g.message;
    clearTimeout(timer);
    const m = g.message;
    if (
      STILL ||
      !m ||
      g.tool ||
      g.boring.phase !== 'off' ||
      (g.first() && !g.session.readings.length)
    )
      return;
    const size =
      typeof m === 'string' ? m.length : `${m.head ?? ''}${m.text}${m.tail ?? ''}`.length;
    timer = window.setTimeout(
      () => {
        if (g.message !== m || g.tool || g.boring.phase !== 'off') return;
        g.message = '';
        g.draw();
      },
      3500 + size * 65,
    );
  };
  g.draw = () => {
    fade();
    if (g.session.state !== 'play' && !g.over) {
      g.over = true;
      g.aimed = g.hover = null;
    }
    g.hud.draw(g.state());
    stage.render();
    /* контракт начат: окно не закроется от случайного жеста без вопроса */
    host.busy(g.session.state === 'play' && g.session.readings.length + g.session.holes.length > 0);
  };
  g.fit = () => {
    const foot = g.hud.footer.getBoundingClientRect().height,
      tools = foot - g.hud.graph.parentElement!.getBoundingClientRect().height;
    if (tools > 20 && Math.abs(tools - (g.buttons ?? 0)) > 1) {
      g.buttons = tools;
      if (g.session?.readings.length) g.draw();
    }
    root.style.setProperty('--foot', `${foot}px`);
    root.classList.toggle('tight', innerHeight - foot < 300);
    stage.resize(g.session.W, g.session.D, foot);
  };
  /* участок контракта. Каждый раз новый: его зерно случайное, а недра знает только сессия.
     Экран получает не место руды, а измеренный сигнал */
  const site = (seed: number, streak: number) => {
    const t = contractAt(g.task, streak),
      cfg = cloneConfig();
    Object.assign(cfg.map, t.c);
    cfg.money.budget = t.budget;
    return listenTo(
      createSession({ seed, mineral: (query.get('ore') as OreId) ?? t.m, cfg, tools: KIT }),
    );
  };
  g.start = (saved = null) => {
    /* вернулся: те же дела на том же участке. Не сошлось, значит правила с тех пор поменялись, и участок будет новый */
    let back: Back | null = null;
    if (saved) {
      g.session = site(saved.seed, saved.streak);
      back = replayCamp(g.session, saved);
    }
    const seed = +(query.get('seed') ?? Math.floor(Math.random() * 1e6));
    if (!back) g.session = site(seed, journal.streak);
    const s = g.session,
      budget = s.cfg.money.budget;
    g.camp = g.keep
      ? watchCamp(
          s,
          back ? saved! : newCamp({ seed, ore: s.mineral, stage: g.task, streak: journal.streak }),
        )
      : null;
    if (!back)
      g.track('contract', { stage: g.task, ore: s.mineral, budget, streak: journal.streak });
    g.tool = null;
    g.over = false;
    g.size = g.was ?? g.size;
    g.was = null;
    /* прицел есть с первой секунды: посередине, чтобы ничего не подсказывать. Вернулся: там, где мерил последним */
    g.aimed = { x: s.readings.at(-1)?.x ?? s.W / 2, depth: 260 };
    g.hover = null;
    g.message = '';
    g.brief.task({
      ore: s.mineral,
      name: g.contract(),
      budget: cash(budget),
      novice: !seasoned(journal),
      taken: !!back && saved!.begun,
    });
    g.hud.look.show(null);
    g.inspect.forget();
    g.boring.begin();
    g.cards.verdict(null);
    show.begin(s);
    if (back) {
      show.restore();
      if (saved!.begun) g.message = skin().word.back;
      if (back.bore) g.boring.resume(back.bore, back.aims, back.event);
    } else if (STILL || query.has('seed')) g.greet();
    g.draw();
    g.fit();
    stage.home();
    stage.render();
  };
  /* самый первый контракт начинается с дела, а не с чтения: какой прибор взять, сказано и в справочнике */
  g.greet = () => {
    const first = g.first();
    g.message = first
      ? `Начни с прибора «${skin().name[first] ?? TOOLS[first].n}»`
      : g.task === 1 && !g.session.readings.length && !g.strolled
        ? WALK
        : g.inspect.count() >= KNOWS
          ? ''
          : look();
  };
  g.welcome = () => {
    g.stroll(true);
    g.hello.show(true);
    g.hud.walk.quiet(true);
    /* край луга уходит в тень под кнопками */
    show.stroll(true, Math.min(74, innerHeight * 0.12));
  };
  g.embark = () => {
    g.camp?.begin();
    g.stroll(false);
    g.brief.show();
  };
  g.first = () =>
    g.task === 0 && !journal.wins ? skin().brief[g.session.mineral].tells[0][1] : null;
  g.contract = () => {
    const w = skin().word;
    return g.task < SEASON.length ? `${w.contract} ${g.task + 1} из ${SEASON.length}` : w.free;
  };
};
