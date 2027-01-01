/* ═══ СТАТИСТИКА ═══ анонимный счёт: сколько запусков, контрактов, замеров и скважин и чем они кончились.
   Кто игрок, не знает и она: ни имени, ни номера, ни данных Telegram, ни постоянной метки устройства. У запуска есть
   случайный номер, он живёт до закрытия окна и нигде не хранится. Адрес сборщика задаётся при сборке (VITE_STATS_URL):
   нет адреса, никуда ничего не уходит. Браузер с просьбой «не отслеживать» тоже ничего не шлёт. Сборщик: server/stats */
export type Fact = Record<string, string | number | boolean>;
export type Track = (event: string, data?: Fact) => void;

const EVERY = 5000,
  FULL = 20;
/* уходит тихо и не ждёт ответа: игра от сборщика не зависит */
const beacon = (url: string, body: string) => {
  try {
    const sent = navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }));
    if (!sent)
      void fetch(url, { method: 'POST', body, keepalive: true, mode: 'no-cors' }).catch(() => {});
  } catch {
    /* не ушло: обойдёмся */
  }
};
const shy = () => {
  try {
    return navigator.doNotTrack === '1';
  } catch {
    return false;
  }
};
const launchId = () => Math.random().toString(36).slice(2, 10);

export const createStats = (
  url: string | undefined,
  /* что известно о запуске: окно, язык, размер экрана, сколько контрактов уже сыграно */
  about: Fact,
  o: { send?: typeof beacon; now?: () => number; quiet?: boolean } = {},
): { track: Track; flush: () => void } => {
  if (!url || (o.quiet ?? shy())) return { track() {}, flush() {} };
  const send = o.send ?? beacon,
    now = o.now ?? Date.now,
    sid = launchId(),
    began = now();
  let queue: Fact[] = [];
  const flush = () => {
    if (!queue.length) return;
    send(url, JSON.stringify({ v: 1, sid, ...about, events: queue }));
    queue = [];
  };
  if (typeof document !== 'undefined') {
    setInterval(flush, EVERY);
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => document.hidden && flush());
  }
  return {
    track(event, data = {}) {
      queue.push({ e: event, t: Math.round((now() - began) / 1000), ...data });
      if (queue.length >= FULL) flush();
    },
    flush,
  };
};
