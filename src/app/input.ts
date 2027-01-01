/* мышь и пальцы: короткое нажатие ставит прицел, долгое рассматривает то, что под пальцем, протяжка двигает карту или сам прицел, колесо и щипок приближают */
import type { Stage } from '../view/stage';

export const listen = (
  canvas: HTMLCanvasElement,
  stage: Stage,
  on: {
    tap: (px: number, py: number, touch: boolean) => void;
    /* второе нажатие подряд в то же место. false: обычное нажатие */
    twice: (px: number, py: number) => boolean;
    /* палец лежит на месте: пора показать подробности */
    press: (px: number, py: number) => void;
    hover: (at: { x: number; y: number } | null) => void;
    /* палец или кнопка мыши прижаты к земле */
    hold: (v: boolean) => void;
    /* взялся ли игрок за прицел: тогда он едет за пальцем, а карта стоит */
    grab: (px: number, py: number) => boolean;
    /* долину листают */
    pan: () => void;
    carry: (px: number, py: number) => void;
  },
) => {
  const fingers = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number } | null = null,
    moved = false,
    held = false,
    gap = 0,
    timer = 0,
    /* как быстро палец вёл долину в последний миг */
    rush = 0,
    when = 0;
  const LONG = 380,
    AGAIN = 360;
  let finger = false;
  /* время берём у самого касания: на медленном кадре обработка опаздывает, а палец нет */
  let last = { t: -1e9, x: 0, y: 0 };
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  };
  canvas.onpointerdown = (e) => {
    finger = e.pointerType !== 'mouse';
    on.hold(true);
    stage.glide(0);
    rush = 0;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    if (fingers.size === 1) {
      start = { x: e.clientX, y: e.clientY };
      moved = false;
      held = on.grab(e.clientX, e.clientY);
      const { clientX: x, clientY: y } = e;
      if (e.pointerType === 'touch')
        timer = window.setTimeout(() => {
          if (!start || moved) return;
          /* дальше это уже не касание: палец поднимется, и ничего не случится */
          start = null;
          on.press(x, y);
        }, LONG);
    } else {
      clearTimeout(timer);
      on.hover(null);
      moved = true;
      held = false;
      gap = spread();
    }
  };
  canvas.onpointermove = (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return on.hover(e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY });
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()],
        next = spread();
      stage.zoom(next / gap, (a.x + b.x) / 2, (a.y + b.y) / 2);
      stage.drag((e.clientX - was.x) / 2, (e.clientY - was.y) / 2);
      gap = next;
    } else if (start) {
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        moved = true;
        clearTimeout(timer);
        on.hover(null);
      }
      if (moved && held) on.carry(e.clientX, e.clientY);
      else if (moved) {
        stage.drag(e.clientX - was.x, e.clientY - was.y);
        const gone = Math.max(4, e.timeStamp - when) / 1000;
        rush += ((e.clientX - was.x) / gone - rush) * Math.min(1, gone * 22);
        on.pan();
      }
      when = e.timeStamp;
    }
    stage.render();
  };
  const up = (e: PointerEvent, act: boolean) => {
    clearTimeout(timer);
    fingers.delete(e.pointerId);
    if (!fingers.size) on.hold(false);
    /* палец постоял и только потом поднялся: скользить нечему */
    if (act && moved && !held && !fingers.size && e.timeStamp - when < 70) stage.glide(rush);
    if (act && start && !moved) {
      const { clientX: x, clientY: y, timeStamp: t } = e,
        again =
          e.pointerType !== 'mouse' &&
          t - last.t < AGAIN &&
          Math.hypot(x - last.x, y - last.y) < 34;
      last = { t, x, y };
      if (again && on.twice(x, y)) last.t = -1e9;
      else on.tap(x, y, e.pointerType === 'touch');
    }
    if (!fingers.size) start = null;
  };
  canvas.onpointerup = (e) => up(e, true);
  /* у мыши двойное нажатие считает сама система: у каждого своя скорость */
  canvas.ondblclick = (e) => !finger && on.twice(e.clientX, e.clientY);
  canvas.onpointercancel = (e) => up(e, false);
  canvas.onpointerleave = () => !fingers.size && on.hover(null);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      /* тачпад вбок двигает, колесо и щипок приближают */
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stage.drag(-e.deltaX, 0);
      else stage.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)), e.clientX, e.clientY);
      stage.render();
    },
    { passive: false },
  );
  addEventListener('keydown', (e) => {
    const step = innerWidth * 0.12;
    if (e.key === 'ArrowLeft') stage.drag(step, 0);
    else if (e.key === 'ArrowRight') stage.drag(-step, 0);
    else if (e.key === '+' || e.key === '=') stage.zoom(1.3, innerWidth / 2, innerHeight / 3);
    else if (e.key === '-') stage.zoom(1 / 1.3, innerWidth / 2, innerHeight / 3);
    else return;
    stage.render();
  });
};
