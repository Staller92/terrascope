/* скважина по шагам: считает честно, ничего не выдаёт и даёт выбор у каждого препятствия */
import { expect, test } from 'vitest';
import { drive } from '../src/agents/driller';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { Bore, BoreEvent, OreId, Session } from '../src/core/types';
import { FIRST_TASKS } from '../src/content/tasks';

const open = (seed: number, mineral: OreId, task = 2) => {
  const cfg = cloneConfig();
  Object.assign(cfg.map, FIRST_TASKS[task].c);
  return createSession({ seed, mineral, cfg });
};
const cheat = (s: Session) => (s as any)._cheat().target as { x: number; y: number };
const aimed = (s: Session, dx = 0): Bore => {
  const t = cheat(s);
  return s.spud({ x0: t.x + dx, aims: [{ x: t.x + dx, y: t.y }] })!;
};
/* бурить до события. ds разный: итог от частоты кадров не зависит */
const until = (b: Bore, k: string, ds = 7): BoreEvent | null => {
  for (let i = 0; i < 4000; i++) {
    const e = b.go(ds);
    if (e?.k === k) return e;
    if (e?.k === 'end' || b.stuck) return e;
  }
  return null;
};

test('прямо в цель: находка, премия, задача решена', () => {
  const s = open(1, 'copper', 0),
    b = aimed(s);
  expect(until(b, 'hit')?.k).toBe('hit');
  const h = b.lift();
  expect(h.end).toBe('hit');
  expect(h.acc).toBeGreaterThan(0.8);
  expect(s.state).toBe('won');
  expect(s.bore).toBeNull();
});

test('деньги уходят только на вышку, метры и решения, и не в долг', () => {
  const s = open(2, 'copper'),
    b = aimed(s);
  while (!b.go(9)) expect(s.money).toBe(6000 - b.spent);
  expect(s.money).toBeGreaterThan(0);
  s.money = 40;
  let e: BoreEvent | null = null;
  for (let i = 0; i < 500 && e?.k !== 'broke'; i++) e = b.go(5);
  expect(e?.k).toBe('broke');
  expect(s.money).toBeGreaterThanOrEqual(0);
});

test('базальт останавливает, но не ломает: можно насквозь, можно вбок', () => {
  const s = open(2, 'copper'),
    b = aimed(s);
  expect(until(b, 'hard')?.k).toBe('hard');
  const at = b.s,
    t = cheat(s);
  expect(b.go(20)).toBeNull();
  expect(b.s).toBe(at);
  const r = b.steer([{ x: t.x + 160, y: b.tip.y + 30 }])!;
  expect(r.kick).toBeLessThan(at - 20);
  expect(b.branches).toHaveLength(1);
  expect(b.s).toBeCloseTo(r.kick, 0);
});

test('вода стоит откачки, пустота уносит бур', () => {
  const s = open(1, 'copper'),
    b = aimed(s);
  expect(until(b, 'water')).toMatchObject({ k: 'water', paid: s.cfg.drill.flood });
  expect(b.through()).toBe(s.cfg.drill.casing);
  const q = open(3, 'copper'),
    v = aimed(q);
  expect(until(v, 'void')).toMatchObject({ k: 'void', paid: q.cfg.drill.lost });
  expect(v.through()).toBeNull();
});

test('керн светлеет к руде, а сторону не выдаёт', () => {
  const s = open(26, 'copper', 0),
    b = aimed(s, 150);
  until(b, 'end');
  const top = b.signs.reduce((a, q) => (q.ore > a.ore ? q : a));
  expect(top.ore).toBeGreaterThan(0.15);
  expect(top.ore).toBeLessThan(1);
  expect(Object.keys(top).sort()).toEqual(['ore', 's', 'wet']);
});

test('радар слышит недалеко и не называет породу', () => {
  const s = open(2, 'copper'),
    b = aimed(s);
  const e = until(b, 'ping')!;
  expect(e.d).toBeLessThanOrEqual(150);
  expect(e.what).toBeUndefined();
  for (const q of b.radar()) expect(Object.keys(q).sort()).toEqual(['v', 'x', 'y']);
  const words = JSON.stringify(b) + JSON.stringify({ ...s, bore: null });
  expect(words).not.toMatch(/target|bodies/);
});

test('одна карта даёт одни и те же события при любой частоте кадров', () => {
  const run = (ds: number) => {
    const b = aimed(open(2, 'copper')),
      log: string[] = [];
    for (let i = 0; i < 9000; i++) {
      const e = b.go(ds);
      if (!e) continue;
      log.push(`${e.k}:${Math.round(e.s / 12)}`);
      if (e.k === 'hit' || e.k === 'end') break;
      if (b.stuck && b.through() === null) break;
    }
    return log;
  };
  expect(run(1.1)).toEqual(run(14));
});

test('робот доводит скважину до конца теми же кнопками', () => {
  let won = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = open(seed, 'copper'),
      t = cheat(s),
      h = drive(s, { x0: t.x, end: { x: t.x, y: t.y } });
    won += +(h?.end === 'hit');
  }
  expect(won).toBeGreaterThan(15);
});
