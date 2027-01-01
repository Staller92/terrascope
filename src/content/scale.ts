/* сколько настоящих метров в одной единице карты. Слово автора: карта глубиной 2–3 км.
   Правила считают в единицах, игрок везде видит метры */
export const METRE = 2.5;
export const metres = (u: number, round = 10) => Math.round((u * METRE) / round) * round;
/* 1240 → «1 240 м» с узким пробелом */
export const digits = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
export const say = (u: number, round = 10) => `${digits(metres(u, round))}\u00a0м`;
/* место вдоль участка: «3,6 км» */
export const place = (u: number) => `${((u * METRE) / 1000).toFixed(1).replace('.', ',')}\u00a0км`;
export const cash = (v: number) => `$${digits(v)}`;
