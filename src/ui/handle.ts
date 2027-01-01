/* ручка над графиками: тянешь её или жмёшь стрелки, и панель встаёт на одну из трёх высот.
   Касание самой полоски убирает графики разом и так же возвращает */
import { skin } from '../skins/skin';

const button = (icon: string, name: string, run: () => void) => {
  const b = document.createElement('button');
  b.innerHTML = skin().icon[icon] ?? '';
  b.setAttribute('aria-label', name);
  b.title = name;
  b.onclick = run;
  return b;
};
export const createHandle = (on: {
  step: (d: 1 | -1) => void;
  /* насколько подняли ручку с того места, где взялись */
  drag: (up: number, first: boolean) => void;
  fold: () => void;
}) => {
  const root = document.createElement('div'),
    grip = document.createElement('i');
  let from: number | null = null,
    moved = false;
  const step = (d: 1 | -1) => () => !moved && on.step(d),
    less = button('down', 'Меньше графиков, больше земли', step(-1)),
    more = button('up', 'Больше места графикам', step(1));
  grip.title = 'Убрать графики или вернуть их';
  root.className = 'handle';
  root.append(less, grip, more);
  root.onpointerdown = (e) => {
    from = e.clientY;
    moved = false;
    /* палец сразу уходит с узкой ручки: держим его за то, во что он попал, тогда и нажатие на стрелку живо */
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  root.onpointermove = (e) => {
    if (from === null || (!moved && Math.abs(e.clientY - from) < 7)) return;
    on.drag(from - e.clientY, !moved);
    moved = true;
  };
  root.onpointerup = (e) => {
    /* сама полоска тонкая: считаем всё место между стрелками */
    if (from !== null && !moved && !(e.target as Element).closest('button')) on.fold();
    from = null;
  };
  root.onpointercancel = () => (from = null);
  return {
    root,
    draw(v: { shown: boolean; least: boolean; most: boolean }) {
      root.hidden = !v.shown;
      less.disabled = v.least;
      more.disabled = v.most;
    },
  };
};
