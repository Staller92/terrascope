/* полоска на верхнем крае графиков: коснулся, графики убрались или вернулись, потянул, встали на одну из трёх высот.
   С клавиатуры то же самое стрелками */
export const createHandle = (on: {
  step: (d: 1 | -1) => void;
  /* насколько подняли ручку с того места, где взялись */
  drag: (up: number, first: boolean) => void;
  fold: () => void;
}) => {
  const root = document.createElement('button');
  let from: number | null = null,
    moved = false;
  root.append(document.createElement('i'));
  root.className = 'handle';
  root.title = 'Убрать графики или вернуть их';
  root.setAttribute('aria-label', root.title);
  root.onpointerdown = (e) => {
    from = e.clientY;
    moved = false;
    root.setPointerCapture(e.pointerId);
  };
  root.onpointermove = (e) => {
    if (from === null || (!moved && Math.abs(e.clientY - from) < 7)) return;
    on.drag(from - e.clientY, !moved);
    moved = true;
  };
  root.onpointerup = root.onpointercancel = () => (from = null);
  root.onclick = () => {
    if (!moved) on.fold();
    moved = false;
  };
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
