/* ═══ ЖУРНАЛ ГЕОЛОГА ═══ звание, опыт, копилка находок, счёт экспедиции и место в сезоне.
   Живёт в браузере игрока, на правила задачи не влияет */
import { SEASON } from '../content/tasks';
import type { Hole, RelicId } from '../core/types';

const SEASON_LENGTH = SEASON.length;

export const RANKS: [number, string][] = [
  [0, 'Практикант'],
  [3, 'Коллектор'],
  [9, 'Техник-геолог'],
  [18, 'Геолог'],
  [32, 'Старший геолог'],
  [52, 'Главный геолог'],
  [80, 'Легенда разведки'],
];
export interface Journal {
  xp: number;
  wins: number;
  tasks: number;
  relics: Partial<Record<RelicId, number>>;
  /* сколько контрактов выполнено подряд по списку: по нему выдаётся следующий */
  stage: number;
  /* находок подряд после сезона: от серии растёт сложность участков */
  streak: number;
  /* счёт экспедиции: прибыль выполненных контрактов */
  cash: number;
}
const KEY = 'terrascope.journal',
  EMPTY: Journal = { xp: 0, wins: 0, tasks: 0, relics: {}, stage: 0, streak: 0, cash: 0 };
/* запись старой версии или испорченная: чего нет, то ноль */
const counts = (q: any) =>
  Object.fromEntries(
    (['stage', 'streak', 'cash'] as const).map((k) => [
      k,
      Number.isFinite(q[k]) && q[k] > 0 ? Math.floor(q[k]) : 0,
    ]),
  );
/* запись из хранилища или из облака. Чужая или битая: null */
export const parseJournal = (text: string | null | undefined): Journal | null => {
  try {
    const q = JSON.parse(text ?? 'null');
    return q && Number.isFinite(q.xp)
      ? { ...EMPTY, ...q, ...counts(q), relics: { ...q.relics } }
      : null;
  } catch {
    return null;
  }
};
/* хранилища может не быть или в нём чужая запись: тогда начинаем с чистого листа */
export const readJournal = (): Journal => {
  try {
    return parseJournal(localStorage.getItem(KEY)) ?? { ...EMPTY, relics: {} };
  } catch {
    return { ...EMPTY, relics: {} };
  }
};
/* кто ещё хранит журнал: облако окна, в котором идёт игра */
let mirror: ((text: string) => void) | null = null;
export const mirrorJournal = (f: (text: string) => void) => (mirror = f);
export const writeJournal = (j: Journal) => {
  const text = JSON.stringify(j);
  try {
    localStorage.setItem(KEY, text);
  } catch {
    /* в этом окне сохранять нельзя: играем без памяти */
  }
  mirror?.(text);
};
/* журналы одного игрока с двух устройств: по каждому счёту берём того, кто ушёл дальше. Ничего не складываем:
   одна и та же находка записана в обоих */
export const mergeJournals = (a: Journal, b: Journal): Journal => {
  const top = (k: 'xp' | 'wins' | 'tasks' | 'stage' | 'cash') => Math.max(a[k], b[k]),
    relics: Journal['relics'] = { ...a.relics };
  for (const [id, n] of Object.entries(b.relics) as [RelicId, number][])
    relics[id] = Math.max(relics[id] ?? 0, n);
  return {
    xp: top('xp'),
    wins: top('wins'),
    tasks: top('tasks'),
    stage: top('stage'),
    cash: top('cash'),
    streak: (a.tasks >= b.tasks ? a : b).streak,
    relics,
  };
};
export const rankOf = (xp: number) => {
  let i = RANKS.length - 1;
  while (i && xp < RANKS[i][0]) i--;
  const next = RANKS[i + 1];
  return {
    name: RANKS[i][1],
    level: i,
    next: next?.[1] ?? null,
    left: next ? next[0] - xp : 0,
    part: next ? (xp - RANKS[i][0]) / (next[0] - RANKS[i][0]) : 1,
  };
};
/* новая находка дороже повторной */
export const addRelic = (j: Journal, id: RelicId) => {
  const fresh = !j.relics[id];
  j.relics[id] = (j.relics[id] ?? 0) + 1;
  j.xp += fresh ? 2 : 1;
  return fresh;
};
/* опыт за задачу: нашёл, нашёл с первой скважины, прошёл через середину.
   Контракт выполнен: прибыль идёт на счёт, выдаётся следующий. Сорван: убыток покрывает заказчик, контракт остаётся */
export const addTask = (j: Journal, won: boolean, holes: Hole[], profit = 0) => {
  const last = holes[holes.length - 1],
    gain = won ? 3 + +(holes.length === 1) + +(last.acc > 0.75) : 0;
  j.tasks++;
  j.wins += +won;
  j.xp += gain;
  if (won) {
    /* серия считается только в свободной разведке: в сезоне участки заданы списком */
    j.streak = j.stage >= SEASON_LENGTH ? j.streak + 1 : 0;
    j.stage++;
    j.cash += Math.max(0, Math.round(profit));
  } else j.streak = 0;
  return gain;
};
/* сезон только что закрыт этим контрактом */
export const seasonDone = (j: Journal) => j.stage === SEASON_LENGTH;
