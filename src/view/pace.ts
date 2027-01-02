/* ═══ ТЕМП ═══ слабому телефону картинка становится легче сама: меньше точек, те же формы.
   Меряем середину по кадрам, а не одну заминку. Стало не быстрее: значит, дело не в точках (телефон бережёт
   батарею или занят чужим), и чёткость возвращается навсегда */
const SLOW = 24 /* мс на кадр: реже 40 кадров в секунду уже видно глазом */,
  WINDOW = 45 /* кадров в одном замере */,
  LESS = 0.82,
  GAIN = 0.93,
  STALL = 250; /* окно свернули или собиралась сцена: это не темп */

export const createPace = (apply: (scale: number) => void, floor: () => number) => {
  let frames: number[] = [],
    scale = 1,
    before = 0,
    was = 1,
    done = false;
  const set = (v: number) => {
    scale = v;
    frames = [];
    apply(v);
  };
  return {
    get scale() {
      return scale;
    },
    /* кадр прошёл, мс. Вернёт true, если чёткость поменялась */
    frame(ms: number) {
      if (done || ms > STALL) return false;
      frames.push(ms);
      if (frames.length < WINDOW) return false;
      const mid = frames.sort((a, b) => a - b)[WINDOW >> 1];
      frames = [];
      if (before && mid > before * GAIN) {
        done = true;
        set(was);
        return true;
      }
      before = 0;
      if (mid <= SLOW) return false;
      const next = Math.max(floor(), scale * LESS);
      if (next > scale - 0.01) return false;
      before = mid;
      was = scale;
      set(next);
      return true;
    },
    /* сейчас кадры нарочно редкие или сцена меняется: начатый замер не в счёт */
    skip() {
      frames = [];
    },
  };
};
