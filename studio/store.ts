/* память хода работы: циклы, вызовы, расходы, события. Один файл SQLite, встроенный в Node */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/* wait: ждём автора. blocked: проверить нельзя, это не отказ */
export type Status = 'run' | 'wait' | 'accepted' | 'rejected' | 'blocked' | 'stopped';
export interface Iteration {
  id: number;
  status: Status;
  step: string;
  title: string;
  approach: string;
  criterion: string;
  base: string;
  head: string;
  tries: number;
  started: string;
  ended: string | null;
  reason: string;
  before: string | null;
  after: string | null;
}
export interface Call {
  iteration: number;
  role: string;
  model: string;
  at: string;
  seconds: number;
  cost: number;
  tokens: number;
  ok: number;
  note: string;
}

const now = () => new Date().toISOString();
export const openStore = (home: string) => {
  mkdirSync(home, { recursive: true });
  const db = new DatabaseSync(join(home, 'studio.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS iterations (
      id INTEGER PRIMARY KEY, status TEXT, step TEXT, title TEXT DEFAULT '', approach TEXT DEFAULT '',
      criterion TEXT DEFAULT '', base TEXT DEFAULT '', head TEXT DEFAULT '', tries INTEGER DEFAULT 0,
      started TEXT, ended TEXT, reason TEXT DEFAULT '', before TEXT, after TEXT);
    CREATE TABLE IF NOT EXISTS calls (
      id INTEGER PRIMARY KEY, iteration INTEGER, role TEXT, model TEXT, at TEXT, seconds REAL,
      cost REAL, tokens INTEGER, ok INTEGER, note TEXT);
    CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, iteration INTEGER, at TEXT, text TEXT);
  `);
  const all = <T>(q: string, ...a: any[]) => db.prepare(q).all(...a) as T[];
  const one = <T>(q: string, ...a: any[]) => db.prepare(q).get(...a) as T | undefined;
  return {
    get: (key: string) =>
      one<{ value: string }>('SELECT value FROM meta WHERE key = ?', key)?.value,
    set: (key: string, value: string | number | null) =>
      db
        .prepare(
          'INSERT INTO meta VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        )
        .run(key, value === null ? null : String(value)),
    begin(base: string): Iteration {
      const id = (one<{ n: number }>('SELECT MAX(id) n FROM iterations')?.n ?? 0) + 1;
      db.prepare(
        "INSERT INTO iterations (id, status, step, base, started) VALUES (?, 'run', 'baseline', ?, ?)",
      ).run(id, base, now());
      return this.iteration(id)!;
    },
    iteration: (id: number) => one<Iteration>('SELECT * FROM iterations WHERE id = ?', id),
    iterations: () => all<Iteration>('SELECT * FROM iterations ORDER BY id'),
    open: () =>
      one<Iteration>(
        "SELECT * FROM iterations WHERE status IN ('run','wait','stopped','blocked') ORDER BY id DESC LIMIT 1",
      ),
    update(id: number, patch: Partial<Iteration>) {
      const keys = Object.keys(patch);
      db.prepare(
        `UPDATE iterations SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
      ).run(...(keys.map((k) => (patch as any)[k]) as any[]), id);
      return this.iteration(id)!;
    },
    finish(id: number, status: Status, reason: string, more: Partial<Iteration> = {}) {
      return this.update(id, { status, reason, ended: now(), step: 'done', ...more });
    },
    call: (c: Omit<Call, 'at'>) =>
      db
        .prepare(
          'INSERT INTO calls (iteration, role, model, at, seconds, cost, tokens, ok, note) VALUES (?,?,?,?,?,?,?,?,?)',
        )
        .run(c.iteration, c.role, c.model, now(), c.seconds, c.cost, c.tokens, c.ok, c.note),
    calls: (id?: number) =>
      id === undefined
        ? all<Call>('SELECT * FROM calls ORDER BY id')
        : all<Call>('SELECT * FROM calls WHERE iteration = ? ORDER BY id', id),
    spent: (id?: number) =>
      (id === undefined
        ? one<{ cost: number; tokens: number }>(
            'SELECT COALESCE(SUM(cost),0) cost, COALESCE(SUM(tokens),0) tokens FROM calls',
          )
        : one<{ cost: number; tokens: number }>(
            'SELECT COALESCE(SUM(cost),0) cost, COALESCE(SUM(tokens),0) tokens FROM calls WHERE iteration = ?',
            id,
          ))!,
    log: (iteration: number, text: string) =>
      db
        .prepare('INSERT INTO events (iteration, at, text) VALUES (?,?,?)')
        .run(iteration, now(), text),
    events: (limit = 60) =>
      all<{ iteration: number; at: string; text: string }>(
        'SELECT * FROM events ORDER BY id DESC LIMIT ?',
        limit,
      ),
    close: () => db.close(),
  };
};
export type Store = ReturnType<typeof openStore>;
