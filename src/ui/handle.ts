/* верхний край графиков ведёт себя как карточка в картах: тянешь, и она едет за пальцем, отпустил, встала на одну
   из трёх высот. Взяться можно за полоску и за весь ряд значков. Коснулся полоски, графики убрались или вернулись.
   С клавиатуры то же самое стрелками */
export const createHandle = (
  on: {
    step: (d: 1 | -1) => void;
    /* насколько подняли край с того места, где взялись */
    drag: (up: number, first: boolean) => void;
    /* отпустили. flick: смахнули вверх (1), вниз (-1) или просто отпустили (0) */
    drop: (flick: number) => void;
    fold: () => void;
  },
  /* ряд под полоской: за него тоже можно тянуть */
  bar: HTMLElement,
) => {
  const root = document.createElement('button');
  let from: { x: number; y: number } | null = null,
    moved = false,
    trail: { y: number; t: number }[] = [];
  root.append(document.createElement('i'));
  root.className = 'handle';
  root.title = 'Убрать графики или вернуть их';
  root.setAttribute('aria-label', root.title);
  for (const e of [root, bar]) {
    e.addEventListener('pointerdown', (p) => {
      from = { x: p.clientX, y: p.clientY };
      trail = [];
      moved = false;
    });
    e.addEventListener('pointermove', (p) => {
      if (!from) return;
      const up = from.y - p.clientY;
      if (!moved && (Math.abs(up) < 7 || Math.abs(up) < Math.abs(p.clientX - from.x))) return;
      /* палец уходит с узкого края: дальше держим его здесь. До этого нельзя, иначе не нажмутся значки */
      if (!moved) e.setPointerCapture(p.pointerId);
      on.drag(up, !moved);
      moved = true;
      trail = [...trail, { y: p.clientY, t: performance.now() }].slice(-5);
    });
    const end = () => {
      if (from && moved) {
        const a = trail[0],
          b = trail[trail.length - 1],
          v = a && b.t > a.t && performance.now() - b.t < 80 ? (a.y - b.y) / (b.t - a.t) : 0;
        on.drop(Math.abs(v) > 0.45 ? Math.sign(v) : 0);
      }
      from = null;
      /* нажатие, если оно было, придёт сразу за этим. Следующее уже настоящее */
      setTimeout(() => (moved = false));
    };
    e.addEventListener('pointerup', end);
    e.addEventListener('pointercancel', end);
    /* потянули за значок: это не нажатие на него */
    e.addEventListener(
      'click',
      (p) => {
        if (moved) p.stopPropagation();
        else if (e === root) on.fold();
        moved = false;
      },
      true,
    );
  }
  root.onkeydown = (e) => {
    const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    on.step(d as 1 | -1);
  };
  return {
    root,
    draw(shown: boolean) {
      root.hidden = !shown;
    },
  };
};
