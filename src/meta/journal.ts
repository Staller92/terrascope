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
  /* какие контракты сезона выполнены: их номера на доске. Порядок выбирает игрок */
  done: number[];
  /* сколько контрактов выполнено всего: после шестого это номер участка свободной разведки */
  stage: number;
  /* находок подряд после сезона: от серии растёт сложность участков */
  streak: number;
  /* счёт экспедиции: прибыль выполненных контрактов */
  cash: number;
}
const KEY = 'terrascope.journal',
  EMPTY: Journal = { xp: 0, wins: 0, tasks: 0, relics: {}, done: [], stage: 0, streak: 0, cash: 0 };
const blank = (): Journal => ({ ...EMPTY, relics: {}, done: [] });
/* запись старой версии или испорченная: чего нет, то ноль */
const counts = (q: any) =>
  Object.fromEntries(
    (['xp', 'wins', 'tasks', 'stage', 'streak', 'cash'] as const).map((k) => [
      k,
      Number.isFinite(q[k]) && q[k] > 0 ? Math.min(Math.floor(q[k]), 1e12) : 0,
    ]),
  );
const trophies = (q: unknown): Journal['relics'] =>
  q && typeof q === 'object'
    ? Object.fromEntries(Object.entries(q).filter(([, n]) => Number.isInteger(n) && n > 0))
    : {};
/* до 1 января 2027 контракты шли по порядку, и запись хранила только их число: три значит первые три на доске.
   Так же дополняется запись, в которой старая версия игры на другом устройстве засчитала ещё один контракт */
const settle = (list: unknown, stage: number): Pick<Journal, 'done' | 'stage'> => {
  const done = [...new Set(Array.isArray(list) ? list : [])].filter(
    (n) => Number.isInteger(n) && n >= 0 && n < SEASON_LENGTH,
  );
  for (let n = 0; done.length < Math.min(stage, SEASON_LENGTH); n++)
    if (!done.includes(n)) done.push(n);
  return {
    done: done.sort((a, b) => a - b),
    stage: done.length < SEASON_LENGTH ? done.length : Math.max(SEASON_LENGTH, stage),
  };
};
/* запись из хранилища или из облака. Чужая или битая: null */
export const parseJournal = (text: string | null | undefined): Journal | null => {
  try {
    const q = JSON.parse(text ?? 'null');
    if (!q || !Number.isFinite(q.xp)) return null;
    const n = counts(q);
    return { ...EMPTY, ...q, ...n, ...settle(q.done, n.stage), relics: trophies(q.relics) };
  } catch {
    return null;
  }
};
/* игра открыта ещё в одной вкладке: что выполнено там, выполнено и здесь. Иначе последняя запись стёрла бы чужую */
export const shareJournal = (j: Journal, done: () => void = () => {}) =>
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const far = parseJournal(e.newValue);
    if (!far) return;
    Object.assign(j, mergeJournals(j, far));
    done();
  });
/* хранилища может не быть или в нём чужая запись: тогда начинаем с чистого листа */
export const readJournal = (): Journal => {
  try {
    return parseJournal(localStorage.getItem(KEY)) ?? blank();
  } catch {
    return blank();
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
  const top = (k: 'xp' | 'wins' | 'tasks' | 'cash') => Math.max(a[k], b[k]),
    relics: Journal['relics'] = { ...a.relics };
  for (const [id, n] of Object.entries(b.relics) as [RelicId, number][])
    relics[id] = Math.max(relics[id] ?? 0, n);
  return {
    xp: top('xp'),
    wins: top('wins'),
    tasks: top('tasks'),
    ...settle([...a.done, ...b.done], Math.max(a.stage, b.stage)),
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
/* первый невыполненный контракт сезона, а когда закрыты все шесть, участок свободной разведки */
export const nextTask = (j: Journal) => {
  for (let n = 0; n < SEASON_LENGTH; n++) if (!j.done.includes(n)) return n;
  return Math.max(SEASON_LENGTH, j.stage);
};
/* можно ли за этот контракт взяться: сезонный ещё не выполнен, свободная разведка открывается после шестого */
export const isOpen = (j: Journal, task: number) =>
  task < SEASON_LENGTH ? task >= 0 && !j.done.includes(task) : task === nextTask(j);
/* опыт за задачу: нашёл, нашёл с первой скважины, прошёл через середину.
   Контракт выполнен: прибыль идёт на счёт, на доске отметка. Сорван: убыток покрывает заказчик, контракт остаётся */
export const addTask = (
  j: Journal,
  won: boolean,
  holes: Hole[],
  profit = 0,
  /* какой это контракт. Без номера: первый невыполненный */
  task = nextTask(j),
) => {
  const last = holes[holes.length - 1],
    gain = won ? 3 + +(holes.length === 1) + +(last.acc > 0.75) : 0;
  j.tasks++;
  j.wins += +won;
  j.xp += gain;
  if (won) {
    /* серия считается только в свободной разведке: в сезоне участки заданы списком */
    const free = task >= SEASON_LENGTH;
    j.streak = free ? j.streak + 1 : 0;
    if (free) j.stage++;
    else if (!j.done.includes(task)) {
      j.done = [...j.done, task].sort((a, b) => a - b);
      j.stage++;
    }
    j.cash += Math.max(0, Math.round(profit));
  } else j.streak = 0;
  return gain;
};
/* сезон только что закрыт этим контрактом */
export const seasonDone = (j: Journal) => j.stage === SEASON_LENGTH;
