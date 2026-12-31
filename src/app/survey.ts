/* ═══ РАЗВЕДКА ═══ что можно заказать там, где стоит прицел, и что покажет предпросмотр. Сама ничего не покупает */
import { cash } from '../content/scale';
import type { Session } from '../core/types';
import type { SightView } from '../ui/sight';
import type { Show } from '../view/show';
import type { Choice, Cursor } from './state';

export const createSurvey = (d: {
  show: Show;
  session: () => Session;
  tool: () => Choice;
  at: () => Cursor | null;
}) => {
  /* здесь этим прибором уже снимали: второй раз он ответит то же самое */
  const taken = (id: Choice, x: number) =>
    d.session().readings.some((o) => o.id === id && Math.abs(o.x - x) < 60);
  return {
    /* пока прибор выбран, под прицелом видно, какой участок он возьмёт */
    preview() {
      const t = d.tool(),
        id = t === 'drill' ? null : t,
        x = d.at()?.x ?? null,
        /* место уже снято: предпросмотр не мешает смотреть на ответ */
        free = x !== null && id !== null && !taken(id, x);
      d.show.aim(
        free && d.session().state === 'play' && !d.show.working()
          ? { id, x: Math.round(x / 10) * 10 }
          : null,
      );
    },
    /* кнопка у прицела. Уже снятое место второй раз не продаём */
    order(): SightView['order'] {
      const t = d.tool(),
        at = d.at(),
        s = d.session();
      if (!t || t === 'drill' || !at || s.state !== 'play') return null;
      if (taken(t, at.x))
        return d.show.working() ? null : { text: 'Здесь уже измерено', price: '', off: true };
      const c = s.price(t);
      return s.money < c
        ? { text: 'Не хватает денег', price: cash(c), off: true }
        : { text: 'Измерить', price: cash(c), off: false };
    },
  };
};
