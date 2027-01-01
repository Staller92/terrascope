/* контракты, бюджеты и счёт: сезон из шести ископаемых, деньги на каждое свои, победа записывается в журнал */
import { beforeEach, expect, test } from 'vitest';
import { ORES } from '../src/content/ores';
import { BUDGET, contractAt, SEASON } from '../src/content/tasks';
import { TOOLS } from '../src/content/tools';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { Hole } from '../src/core/types';
import { playOne, summarize } from '../src/lab/arena';
import { addTask, readJournal, seasonDone, type Journal } from '../src/meta/journal';

const fresh = (): Journal => ({
  xp: 0,
  wins: 0,
  tasks: 0,
  relics: {},
  stage: 0,
  streak: 0,
  cash: 0,
});
const hole = (acc = 1) => [{ acc } as Hole];
const open = (i: number, seed: number, streak = 0) => {
  const c = contractAt(i, streak),
    cfg = cloneConfig();
  Object.assign(cfg.map, c.c);
  cfg.money.budget = c.budget;
  return { c, cfg, s: createSession({ seed, mineral: c.m, cfg }) };
};

test('сезон: шесть контрактов, каждое ископаемое по разу', () => {
  expect(SEASON.map((c) => c.m).sort()).toEqual(Object.keys(ORES).sort());
  for (const c of SEASON) expect(c.budget, c.m).toBe(BUDGET[c.m]);
});
test('бюджета хватает пробурить прямо до руды и ещё на три дешёвых прибора', () => {
  const cheap = Object.entries(TOOLS)
    .filter(([id]) => id !== 'log')
    .map(([, t]) => t.price)
    .sort((a, b) => a - b)
    .slice(0, 3)
    .reduce((a, b) => a + b, 0);
  SEASON.forEach((_, i) => {
    for (let seed = 1; seed <= 40; seed++) {
      const { c, s } = open(i, seed),
        t = (s as any)._cheat().target,
        cost = s.plan({ x0: t.x, end: { x: t.x, y: t.y } } as any).cost;
      expect(s.money, c.m).toBe(c.budget);
      expect(cost + cheap, `${c.m}, карта ${seed}`).toBeLessThanOrEqual(c.budget);
    }
  });
});
test('после сезона ископаемые идут по кругу, а участок труднее с каждой находкой подряд', () => {
  const seen = new Set<string>();
  for (let i = 0; i < SEASON.length; i++) seen.add(contractAt(SEASON.length + i, 0).m);
  expect(seen.size).toBe(SEASON.length);
  const easy = contractAt(SEASON.length, 0),
    hard = contractAt(SEASON.length, 6);
  expect(hard.m).toBe(easy.m);
  expect(hard.budget).toBe(BUDGET[easy.m]);
  expect(hard.c.size!).toBeLessThan(easy.c.size!);
  expect(hard.c.decoys!).toBeGreaterThan(easy.c.decoys!);
});
test('контракт выполнен: прибыль на счёт и следующий контракт. Сорван: счёт цел, контракт тот же', () => {
  const j = fresh();
  addTask(j, false, hole(0), -5800);
  expect([j.stage, j.cash, j.tasks, j.wins]).toEqual([0, 0, 1, 0]);
  addTask(j, true, hole(), 4100);
  expect([j.stage, j.cash, j.wins]).toEqual([1, 4100, 1]);
  /* нашёл, но истратил больше, чем нашёл: убыток покрывает заказчик */
  addTask(j, true, hole(), -900);
  expect([j.stage, j.cash]).toEqual([2, 4100]);
});
test('сезон закрывается шестой находкой и ровно один раз', () => {
  const j = fresh(),
    closed: number[] = [];
  for (let i = 1; i <= 8; i++) {
    addTask(j, true, hole(), 1000);
    if (seasonDone(j)) closed.push(i);
  }
  expect(closed).toEqual([SEASON.length]);
});
test('серия считается только в свободной разведке и обрывается промахом', () => {
  const j = fresh();
  for (let i = 0; i < SEASON.length; i++) addTask(j, true, hole(), 1000);
  expect(j.streak).toBe(0);
  addTask(j, true, hole(), 1000);
  addTask(j, true, hole(), 1000);
  expect(j.streak).toBe(2);
  addTask(j, false, hole(0));
  expect([j.streak, j.stage]).toEqual([0, SEASON.length + 2]);
});

/* журнал живёт в браузере игрока: запись прежней версии не должна сломать новую */
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  };
});
test('журнал прежней версии читается: сезон начинается с первого контракта, находки целы', () => {
  store.set(
    'terrascope.journal',
    JSON.stringify({ xp: 12, wins: 3, tasks: 4, relics: { fern: 2 } }),
  );
  expect(readJournal()).toEqual({
    xp: 12,
    wins: 3,
    tasks: 4,
    relics: { fern: 2 },
    stage: 0,
    streak: 0,
    cash: 0,
  });
});
test('испорченные числа в журнале не ломают игру', () => {
  store.set(
    'terrascope.journal',
    JSON.stringify({ xp: 5, stage: 'x', cash: -40, streak: 2.7, relics: {} }),
  );
  const j = readJournal();
  expect([j.stage, j.cash, j.streak]).toEqual([0, 0, 2]);
});

/* правило автора: баланс проверяют роботы. Геолог с приборами должен справляться с каждым контрактом сезона */
test('робот-геолог на бюджет контракта находит руду не реже чем в 40 % участков', () => {
  SEASON.forEach((c, i) => {
    const { cfg } = open(i, 1),
      games = [];
    for (let seed = 1; seed <= 30; seed++)
      games.push(playOne('geo', c.m, seed + 9000, cfg, undefined, true));
    expect(summarize(games).win, `контракт ${i + 1}, ${c.m}`).toBeGreaterThanOrEqual(0.4);
  });
}, 60_000);
