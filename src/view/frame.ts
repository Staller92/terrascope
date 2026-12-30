/* сколько метров карты влезает в окно и куда смотрит камера. Чистый счёт, без Three.js.
   Окно бывает нулевым: панель с игрой открывается с высоты 0. Отсюда не должно выйти ни NaN, ни минуса */
export const SKY = 430;

export interface View {
  wide: number;
  tall: number;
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
/* камера не выезжает за карту и всегда стоит в понятном месте */
export const keepInside = (x: number, width: number, wide: number) => {
  const free = Math.max(0, width - wide) / 2,
    v = Number.isFinite(x) ? x : width / 2;
  return Math.min(width / 2 + free, Math.max(width / 2 - free, v));
};
