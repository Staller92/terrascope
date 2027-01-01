/* ═══ ИГРА: КНОПКИ ═══ что делает каждая кнопка и каждый жест панели. Экран сообщает сюда, здесь решают */
import type { createHud } from '../ui/hud';
import { nearest, SIZES, type Size } from '../ui/panel/layout';
import { isMute, setMute, tick, wake } from '../ui/sound';
import { lessonOf, seasoned } from './advice';
import type { Game } from './game';
import { PICK, SOLO } from './screen';
import { KIT, panelOf, type Choice } from './state';
import { summaryOf } from './summary';

export const createControls = (g: Game): Parameters<typeof createHud>[1] => {
  const { stage, show, journal, pinned } = g;
  g.resize = (to: Size) => {
    if (to === g.size) return;
    g.size = to;
    g.hud.look.show(null);
    g.draw();
  };
  return {
    pick(id) {
      wake();
      tick();
      if (id === 'next') {
        /* выполнен: журнал выдаёт следующий. Сорван: тот же контракт на новом участке */
        g.task = pinned === null ? journal.stage : g.task + 1;
        return g.start();
      }
      if (id === 'back') {
        g.boring.plan(false);
        g.tool = null;
        g.message = PICK;
        return g.draw();
      }
      if (g.boring.phase !== 'off') return g.boring.press(id);
      g.brief.close();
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
    layer(id) {
      show.toggle(id);
      /* один раз подсказываем, что прибор можно оставить одного */
      if (!g.told && g.session.state === 'play' && !g.boring.live) g.message = SOLO;
      g.told = true;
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
      const done = g.session.readings.filter((o) => show.part(o) >= 1);
      g.message = '';
      const section = g.lanes().find((l) => l.id === 'section'),
        graph = g.hud.graph.getBoundingClientRect();
      g.hud.look.show(null);
      g.hud.digest.show(summaryOf(g.session, done, g.aimed.x, g.inspect.noticed(g.aimed.x)), {
        left: stage.toScreen(g.aimed.x, 0).x >= innerWidth / 2,
        /* на телефоне лист растёт снизу и не выше нижнего края томограммы */
        room: innerHeight - graph.top - (section ? section.top + section.height : 0) - 14,
      });
      g.draw();
    },
    size: (d) => g.resize(SIZES[SIZES.indexOf(g.size) + d] ?? g.size),
    /* одно касание ручки убирает графики и возвращает их на прежнюю высоту */
    fold() {
      if (g.size === 'low') return g.resize(g.folded ?? 'mid');
      g.folded = g.size;
      g.resize('low');
    },
    /* подержал подпись прибора: на графиках остался он один. Ещё раз: вернулись все */
    solo(id) {
      const all = KIT.filter((k) => g.session.readings.some((o) => o.id === k)),
        alone = all.every((k) => show.hidden.has(k) === (k !== id));
      for (const k of all) if (show.hidden.has(k) !== (!alone && k !== id)) show.toggle(k);
      g.draw();
    },
    /* панель тянут пальцем: она встаёт на ближайшую из трёх высот */
    pull(up, first) {
      const tall = (q: Size) => panelOf(g.session, g.boring.live, q, g.buttons).height;
      if (first) g.held = tall(g.size);
      g.resize(nearest({ low: tall('low'), mid: tall('mid'), tall: tall('tall') }, g.held + up));
    },
  };
};
