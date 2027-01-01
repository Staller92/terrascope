/* сколько метров карты влезает в окно и куда смотрит камера. Чистый счёт, без Three.js.
   Окно бывает нулевым: панель с игрой открывается с высоты 0. Отсюда не должно выйти ни NaN, ни минуса */
export const SKY = 430;
export const ZOOM = 4;
/* столько неба остаётся, когда всё сразу не помещается: земля важнее */
const LEAST_SKY = 235;

export interface View {
  wide: number;
  tall: number;
}
/* x середина кадра, top верх кадра в метрах над нулём, z приближение */
export interface Eye {
  x: number;
  top: number;
  z: number;
}
/* null значит окна ещё нет: ждём следующего размера */
export const viewOf = (
  width: number,
  depth: number,
  footer: number,
  w: number,
  h: number,
): View | null => {
  if (!(w >= 40 && h >= 40)) return null;
  /* кнопки не съедают больше 60 % маленького окна */
  const share = Math.min(0.6, Math.max(0, footer / h || 0)),
    tall = (SKY + depth) / (1 - share),
    wide = (tall * w) / h;
  /* очень широкий экран: карта во всю ширину */
  return wide > width ? { wide: width, tall: (width * h) / w } : { wide, tall };
};
/* верх кадра в покое. Весь участок влезает: видно и горы, и дно. Не влезает: небо уступает место земле */
export const restTop = (v: View, depth: number, clear: number) =>
  SKY - Math.min(SKY - LEAST_SKY, Math.max(0, SKY + depth - v.tall * clear));
const between = (v: number, a: number, b: number) => Math.min(Math.max(a, b), Math.max(a, v));
/* камера не выезжает за карту и всегда стоит в понятном месте */
export const keepInside = (e: Eye, width: number, depth: number, v: View, clear: number): Eye => {
  const z = Number.isFinite(e.z) ? between(e.z, 1, ZOOM) : 1,
    free = Math.max(0, width - v.wide / z) / 2,
    /* clear: доля окна над кнопками. Дно карты видно всегда, пустоты под ним нет */
    low = SKY - Math.max(0, SKY + depth - (v.tall * clear) / z);
  return {
    z,
    x: between(Number.isFinite(e.x) ? e.x : width / 2, width / 2 - free, width / 2 + free),
    top: between(Number.isFinite(e.top) ? e.top : SKY, low, SKY),
  };
};
/* приблизить так, чтобы точка под пальцем осталась под пальцем. px, py доли окна */
export const zoomAt = (e: Eye, v: View, k: number, px: number, py: number): Eye => {
  const z = between(e.z * k, 1, ZOOM),
    x = e.x + (px - 0.5) * (v.wide / e.z - v.wide / z),
    top = e.top - py * (v.tall / e.z - v.tall / z);
  return { x, top, z };
};
