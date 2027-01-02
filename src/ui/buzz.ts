/* виброотклик на телефоне: короткий толчок вместе со звуком события. Где вибрации нет (iPhone, компьютер), молчит.
   Кнопка звука глушит и его: тихий режим значит тихий */
import { isMute } from './sound';

/* окно, в котором идёт игра, может толкнуть телефон лучше браузера: так делает Telegram, и на iPhone тоже */
let engine: ((kind: string) => boolean) | null = null;
export const setBuzzer = (f: (kind: string) => boolean) => (engine = f);
/* kind: имя события, по нему окно выбирает свой толчок */
export const buzz = (pulse: number | number[], kind = '') => {
  if (isMute() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (kind && engine?.(kind)) return;
  try {
    navigator.vibrate?.(pulse);
  } catch {
    /* браузер не дал: обойдёмся */
  }
};
/* толчок на каждое событие буровой. Ключ тот же, что у звука в `sting` */
export const PULSE: Record<string, number | number[]> = {
  hard: [30, 40, 30],
  layer: 12,
  crust: 26,
  water: 45,
  fall: [20, 30, 70],
  dud: 25,
  relic: 18,
  ping: 10,
  win: [30, 50, 30, 50, 100],
};
/* к звукам буровой добавляет толчки */
export const shaken = <T extends object>(sting: T, pulse: Record<string, number | number[]>): T =>
  Object.fromEntries(
    Object.entries(sting).map(([k, f]) => [
      k,
      typeof f !== 'function'
        ? f
        : (...a: unknown[]) => {
            if (pulse[k]) buzz(pulse[k], k);
            return f(...a);
          },
    ]),
  ) as T;
