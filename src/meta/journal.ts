/* ═══ ЖУРНАЛ ГЕОЛОГА ═══ звание, опыт и копилка находок. Живёт в браузере игрока, на правила задачи не влияет */
import type { Hole, RelicId } from '../core/types';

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
}
const KEY = 'terrascope.journal',
  EMPTY: Journal = { xp: 0, wins: 0, tasks: 0, relics: {} };
/* хранилища может не быть или в нём чужая запись: тогда начинаем с чистого листа */
export const readJournal = (): Journal => {
  try {
    const q = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return q && Number.isFinite(q.xp)
      ? { ...EMPTY, ...q, relics: { ...q.relics } }
      : { ...EMPTY, relics: {} };
  } catch {
    return { ...EMPTY, relics: {} };
  }
};
export const writeJournal = (j: Journal) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(j));
  } catch {
    /* в этом окне сохранять нельзя: играем без памяти */
  }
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
/* опыт за задачу: нашёл, нашёл с первой скважины, прошёл через середину */
export const addTask = (j: Journal, won: boolean, holes: Hole[]) => {
  const last = holes[holes.length - 1],
    gain = won ? 3 + +(holes.length === 1) + +(last.acc > 0.75) : 0;
  j.tasks++;
  j.wins += +won;
  j.xp += gain;
  return gain;
};
