/* ═══ БУРОВАЯ: РАЗВИЛКА ═══ спуск встал, игрок выбирает: дальше, в обход слева или справа, поднять.
   Здесь кнопки развилки и их цены. Сами правила поворота в session */
import type { BoreRoute, Point } from '../../core/types';
import { skin } from '../../skins/skin';
import { about } from '../estimate';
import { richer, type Met } from '../story';
import type { Ctx, Tool } from './run';

export const createForks = (c: Ctx, finish: () => void) => {
  const { d, st, show, S, depth } = c;
  const button = (
    id: string,
    name: string,
    price: string,
    run: () => void,
    o: Partial<Tool> = {},
  ): Tool => {
    st.deeds.set(id, run);
    return { id, name, price, pressed: false, disabled: false, ...o };
  };

  const go = (next: Point[] | null) => {
    if (!st.B) return;
    if (next) {
      st.rich = richer(st.rich, st.B.signs);
      const before = st.B.s,
        r = st.B.steer(next);
      if (!r) return;
      st.aims = next;
      show.bore.turn(r.kick < before - 1);
      if (r.kick < before - 1) {
        skin().sting.window();
        st.hold = 0.5;
      }
    }
    st.changed = false;
    st.phase = 'run';
    st.pace = 0.2;
    show.bore.mood('run');
    d.message('');
    d.draw();
  };
  /* обход точки сбоку: сперва с возвратом к цели, если не выходит, то просто мимо */
  const bypass = (at: Point, side: number) => {
    const goal = st.aims[st.aims.length - 1];
    for (const w of [125, 100])
      for (const tail of [[goal], [{ x: goal.x + side * 60, y: goal.y }], []] as Point[][]) {
        const next = [{ x: at.x + side * w, y: at.y }, ...tail.filter((q) => q.y > at.y + 40)],
          r = st.B!.plan(next);
        if (r.ok) return { next, r };
      }
    return null;
  };
  /* цена поворота. Правила не дают свернуть, если денег меньше этой суммы: кнопка тогда гаснет и говорит почему */
  const toll = (r: BoreRoute | undefined) => {
    const broke = S().money < S().cfg.drill.window;
    return {
      price: !r?.ok ? 'не повернуть' : broke ? 'нет денег' : about(r.cost),
      state: { disabled: !r?.ok || broke, dear: !!r?.ok && !broke && r.cost > S().money },
    };
  };
  const sides = (at: Point) =>
    [-1, 1].map((side) => {
      const q = bypass(at, side),
        t = toll(q?.r);
      return button(
        side < 0 ? 'left' : 'right',
        side < 0 ? 'Левее' : 'Правее',
        t.price,
        () => q && go(q.next),
        t.state,
      );
    });
  const lift = () => button('lift', 'Поднять', 'насовсем', () => void finish());
  /* изгибы, которые уже прошли, больше не часть плана */
  const trim = () => {
    while (st.aims.length > 1 && st.aims[0].y < st.B!.tip.y + 14) st.aims = st.aims.slice(1);
  };
  const rest = () => {
    const r = st.B!.plan(st.aims);
    return r.ok ? about(r.cost) : '';
  };
  const ask = (text: string, first: Tool | null, at: Point | null) => {
    st.phase = 'ask';
    st.changed = false;
    st.route = null;
    st.title = text;
    st.asks = [...(first ? [first] : []), ...(at ? sides(at) : []), lift()];
    settle();
    if (st.B!.stuck !== 'hard') show.bore.mood('wait');
    d.message(text);
    d.draw();
  };
  /* если больше ничего нельзя, главной становится «Поднять» */
  const settle = () => {
    if (st.asks.every((a) => a.disabled || a.id === 'lift'))
      st.asks = st.asks.map((a) => ({ ...a, main: a.id === 'lift' }));
  };
  const ahead = (n: number): Point => ({
    x: st.B!.tip.x + Math.sin(st.B!.tip.t) * n,
    y: st.B!.tip.y + Math.cos(st.B!.tip.t) * n,
  });
  const onward = () => {
    const r = st.B!.plan(st.aims);
    return button('go', 'Дальше', rest(), () => go(null), {
      main: true,
      dear: r.ok && r.cost > S().money,
    });
  };
  const note = (k: Met['k']) => st.met.push({ k, deep: depth() });
  return { button, go, toll, lift, trim, ask, settle, ahead, onward, note };
};
export type Forks = ReturnType<typeof createForks>;
