/* ═══ ИГРА: КНОПКИ ═══ что делает каждая кнопка и каждый жест панели. Экран сообщает сюда, здесь решают */
import type { ToolId } from '../core/types';
import { skin } from '../skins/skin';
import type { createHud } from '../ui/hud';
import { nearest, SIZES, type Size } from '../ui/panel/layout';
import { isMute, setMute, tick, wake } from '../ui/sound';
import { lessonOf, seasoned } from './advice';
import type { Game } from './game';
import { PICK } from './screen';
import { KIT, panelOf, type Choice } from './state';
import { summaryOf } from './summary';

export const createControls = (g: Game): Parameters<typeof createHud>[1] => {
  const { stage, show, journal } = g;
  g.resize = (to: Size) => {
    if (to === g.size) return;
    g.size = to;
    g.hud.look.show(null);
    g.draw();
  };
  /* двойное нажатие на долину: ни кнопок, ни разреза, только природа и то, что лежит на земле */
  g.stroll = (v) => {
    /* без контракта возвращаться не к чему: выход из долины один, к доске */
    if (!v && !g.active) return g.choose();
    if (v === g.hud.walk.on && !g.hello.on) return;
    g.hello.show(false);
    if (v && (g.boring.phase !== 'off' || g.session.state !== 'play' || show.working())) return;
    g.tool = null;
    g.message = '';
    g.hud.look.show(null);
    g.brief.close();
    g.hud.walk.show(v, g.active ? skin().word.work : skin().word.begin);
    show.stroll(v, g.hud.walk.height);
    /* куда здесь можно дойти: водопад, река, озеро */
    if (v) g.hud.locator.wake(3200);
    g.aim();
    g.draw();
    g.fit();
    /* вернулся: прицел стоит у последней находки, и она на экране */
    if (!v && g.aimed) stage.look(g.aimed.x);
  };
  /* на графиках остался один прибор. Ещё раз: вернулись все */
  const solo = (id: ToolId) => {
    const all = KIT.filter((k) => g.session.readings.some((o) => o.id === k)),
      alone = all.every((k) => show.hidden.has(k) === (k !== id));
    for (const k of all) if (show.hidden.has(k) !== (!alone && k !== id)) show.toggle(k);
    return !alone;
  };
  return {
    pick(id) {
      wake();
      tick();
      if (id === 'next') {
        /* сорван: тот же контракт на новом участке. Выполнен: назад к доске, следующий игрок выберет сам */
        if (g.session.state !== 'won') return g.take(g.task);
        g.rest();
        return g.choose();
      }
      /* графики были раскрыты, приборы сложены: возвращаем и то и другое. Бурить тоже надо видя землю */
      if (id === 'up') return g.resize('mid');
      if (id === 'drill' && g.size === 'tall') g.size = 'mid';
      if (id === 'back') {
        g.boring.plan(false);
        g.tool = null;
        g.message = PICK;
        return g.draw();
      }
      if (g.boring.phase !== 'off') return g.boring.press(id);
      g.brief.close();
      g.board.close();
      g.hud.look.show(null);
      g.tool = g.tool === id ? null : (id as Choice);
      g.message =
        g.tool === 'drill'
          ? 'Нажми, куда должна прийти труба, и потяни линию, если надо обойти помеху'
          : g.tool
            ? lessonOf(g.tool, seasoned(journal))
            : PICK;
      if (g.tool === 'drill') {
        show.hurry();
        g.boring.plan(true);
        /* прицел уже в глубине: сразу показываем путь туда */
        if (g.aimed?.depth) g.boring.point(g.aimed.x, g.session.ground(g.aimed.x) + g.aimed.depth);
      } else if (g.tool && g.aimed) {
        /* прибор меряет полосу вокруг прицела: показываем её целиком, а не половину за краем экрана */
        const span = stage.span(),
          half = Math.min(g.session.half(g.tool), span / 2 - 20);
        if (Math.abs(g.aimed.x - stage.center()) + half > span / 2) stage.look(g.aimed.x);
      }
      g.aim();
      g.draw();
    },
    /* значок прибора: он остаётся на графиках один, а фраза говорит, что он здесь ответил и как его читать */
    layer(id) {
      const l = g.state().layers.find((q) => q.id === id),
        only = solo(id);
      if (!g.boring.live && g.session.state === 'play' && !g.tool)
        g.message =
          only && l
            ? {
                head: `${l.name}: ${l.value || skin().sum.empty.toLowerCase()}`,
                text: `${skin().lesson[id]?.look ?? ''}.`,
              }
            : '';
      g.draw();
    },
    stroll: g.stroll,
    /* фразу прочитали: нажатие её убирает и отдаёт место земле */
    hush() {
      if (g.tool || g.boring.phase !== 'off') return;
      g.message = '';
      g.draw();
    },
    sound() {
      wake();
      setMute(!isMute());
      return isMute();
    },
    chest() {
      g.cards.museum();
    },
    order: g.buy,
    /* сводка места: что здесь видел и что сказал каждый прибор */
    brief() {
      if (!g.aimed || g.boring.live) return;
      if (g.hud.digest.open) return g.hud.digest.show(null);
      const done = g.session.readings.filter((o) => show.part(o) >= 1);
      g.message = '';
      g.tool = null;
      g.hud.look.show(null);
      g.hud.digest.show(
        summaryOf(g.session, done, g.aimed.x, g.inspect.noticed(g.aimed.x)),
        stage.toScreen(g.aimed.x, 0).x >= innerWidth / 2,
      );
      g.aim();
      g.draw();
    },
    size: (d) => g.resize(SIZES[SIZES.indexOf(g.size) + d] ?? g.size),
    /* одно касание ручки убирает графики и возвращает их на прежнюю высоту */
    fold() {
      if (g.size === 'low') return g.resize(g.folded ?? 'mid');
      g.folded = g.size;
      g.resize('low');
    },
    solo(id) {
      solo(id);
      g.draw();
    },
    /* панель едет за пальцем, а отпущенная встаёт на ближайшую из трёх высот. Смахнул: на следующую по ходу */
    pull(up, first) {
      if (first) {
        g.held = panelOf(g.session, g.boring.live, g.size, g.buttons).height;
        g.hud.look.show(null);
      }
      g.free = Math.max(0, g.held + up);
      g.hud.peek(g.state());
    },
    drop(flick) {
      const tall = (q: Size) => panelOf(g.session, g.boring.live, q, g.buttons).height,
        near = nearest({ low: tall('low'), mid: tall('mid'), tall: tall('tall') }, g.free ?? 0),
        to = flick ? SIZES[SIZES.indexOf(g.size) + flick] : near;
      g.free = null;
      g.size = to ?? near;
      g.draw();
    },
  };
};
