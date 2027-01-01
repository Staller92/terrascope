/* ═══ БУРОВАЯ: СОБЫТИЯ ═══ что сказать и что предложить, когда долото что-то встретило */
import type { BoreEvent, RelicId } from '../../core/types';
import { ORES } from '../../content/ores';
import { cash, digits, metres } from '../../content/scale';
import { addRelic, writeJournal } from '../../meta/journal';
import { skin } from '../../skins/skin';
import { TRACE, type Met } from '../story';
import type { Forks } from './forks';
import type { Ctx } from './run';

export const createEvents = (
  c: Ctx,
  f: Forks,
  ends: { triumph: () => Promise<void>; finish: () => Promise<void> },
) => {
  const { d, st, show, S } = c,
    { button, go, toll, trim, ask, settle, ahead, onward, note } = f,
    { triumph, finish } = ends;
  const on = (e: BoreEvent) => {
    trim();
    const ore = ORES[S().mineral];
    switch (e.k) {
      case 'ping': {
        skin().sting.ping(e.v!);
        show.bore.ping();
        const how = e.v! > 0.8 ? 'громкое' : e.v! > 0.5 ? 'ясное' : 'слабое';
        return ask(
          `Впереди ${how} эхо, до него ${digits(metres(e.d!, 25))} м. Руда или помеха?`,
          onward(),
          ahead(e.d! + 10),
        );
      }
      case 'hard': {
        skin().sting.hard();
        show.bore.knock();
        note('hard');
        const { slab, meter } = S().cfg.drill;
        return ask(
          'Базальт. Можно грызть насквозь, но толщина неизвестна',
          button(
            'through',
            'Насквозь',
            `${cash(Math.round((40 * meter * slab) / 10) * 10)} за 100 м`,
            () => {
              if (st.B!.through() !== null) go(null);
            },
            { main: true },
          ),
          ahead(16),
        );
      }
      case 'water':
        skin().sting.water();
        show.bore.drown();
        note('water');
        return ask(
          `Пласт воды. Скважину залило, откачка ${cash(e.paid ?? 0)}`,
          button(
            'through',
            'Закрыть трубой',
            cash(S().cfg.drill.casing),
            () => {
              if (st.B!.through() !== null) {
                show.bore.turn(false);
                go(null);
              }
            },
            { main: true, disabled: S().money < S().cfg.drill.casing + 100 },
          ),
          ahead(14),
        );
      case 'void':
        skin().sting.fall();
        show.bore.fall();
        note('void');
        return ask(`Пустота. Бур сорвался, новый стоит ${cash(e.paid ?? 0)}`, null, ahead(14));
      case 'dud':
        skin().sting.dud();
        note(e.what as Met['k']);
        return ask(
          e.what === 'graphite'
            ? 'Графит. Ток проводит, блестит, но это не то'
            : 'Гранит с торием. Светит, но это не уран',
          onward(),
          null,
        );
      case 'ore':
        skin().sting.relic();
        show.bore.gleam();
        st.hold = 1.4;
        d.message(`Попутно нашли: ${(ORES as any)[e.what!].what}, +${cash(e.paid ?? 0)}`);
        return d.draw();
      case 'relic': {
        const id = e.what as RelicId,
          fresh = addRelic(d.journal, id);
        writeJournal(d.journal);
        skin().sting.relic();
        show.bore.gleam();
        show.take(id, st.B!.tip.x);
        st.hold = 2.1;
        d.relic(id, fresh, e.paid ?? 0);
        return d.draw();
      }
      case 'hit':
        return void triumph();
      case 'broke':
        d.message('Деньги кончились');
        return void finish();
      case 'end': {
        /* где в керне было гуще всего: это и есть подсказка, куда уходить вбок */
        const best = st.B!.signs.reduce((a, q) => (q.ore > a.ore ? q : a), {
            s: 0,
            ore: 0,
            wet: 0,
          }),
          /* следов нет совсем: тогда вбок уходим прямо отсюда */
          late = best.ore < TRACE || best.s > st.B!.s - 40;
        skin().sting.dud();
        const down = { x: ahead(110).x, y: Math.min(S().D - 14, ahead(110).y) };
        const deeper = st.B!.plan([down]);
        const at = st.B!.tip,
          more = deeper.ok && down.y > at.y + 30,
          t = toll(deeper);
        ask(
          best.ore < TRACE
            ? 'План пройден, руды нет и следов её нет'
            : late
              ? `План пройден. В керне вкрапления: ${ore.what} где-то рядом`
              : `План пройден. Гуще всего вкрапления были на ${digits(metres(best.s))} м`,
          button(
            'go',
            more ? `Ещё ${digits(metres(deeper.len))} м` : 'Глубже',
            more ? t.price : 'дно карты',
            () => go([down]),
            {
              ...t.state,
              main: true,
              disabled: !more || t.state.disabled,
            },
          ),
          null,
        );
        const near = [-1, 1].map((side) => {
          const next = [{ x: at.x + side * 85, y: (late ? at.y : at.y - (st.B!.s - best.s)) + 4 }],
            t = toll(st.B!.plan(next));
          return button(
            side < 0 ? 'left' : 'right',
            side < 0 ? 'Вбок левее' : 'Вбок правее',
            t.price,
            () => go(next),
            t.state,
          );
        });
        st.asks.splice(1, 0, ...near);
        settle();
        return d.draw();
      }
    }
  };

  return on;
};
