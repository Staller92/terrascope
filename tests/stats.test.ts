/* анонимная статистика: игра шлёт только счёт событий, сборщик принимает только известное, сводка считается верно */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { createStats } from '../src/app/stats';
/* сборщик написан на чистом JS: он едет на Cloudflare как есть */
import worker, { clean } from '../server/stats/worker.js';

const ABOUT = { place: 'telegram', lang: 'ru', screen: 'phone', played: 3 };

test('адреса сборщика нет: игра ничего никуда не шлёт', () => {
  const sent: string[] = [],
    s = createStats(undefined, ABOUT, { send: (_u, b) => sent.push(b), quiet: false });
  s.track('launch');
  s.flush();
  expect(sent).toEqual([]);
});
test('браузер просит не отслеживать: игра молчит', () => {
  const sent: string[] = [],
    s = createStats('https://x/e', ABOUT, { send: (_u, b) => sent.push(b), quiet: true });
  s.track('launch');
  s.flush();
  expect(sent).toEqual([]);
});
test('события уходят пачкой, в пачке только счёт и случайный номер запуска', () => {
  const sent: [string, any][] = [];
  let clock = 1000;
  const s = createStats('https://x/e', ABOUT, {
    send: (u, b) => sent.push([u, JSON.parse(b)]),
    now: () => clock,
    quiet: false,
  });
  s.track('launch');
  clock += 42_000;
  s.track('survey', { tool: 'mag', ore: 'iron', stage: 0, n: 1, money: 5900 });
  expect(sent).toEqual([]);
  s.flush();
  s.flush();
  expect(sent.length).toBe(1);
  const [url, body] = sent[0];
  expect(url).toBe('https://x/e');
  expect(Object.keys(body).sort()).toEqual([
    'events',
    'lang',
    'place',
    'played',
    'screen',
    'sid',
    'v',
  ]);
  expect(body.sid).toMatch(/^[a-z0-9]{4,10}$/);
  expect(body.events).toEqual([
    { e: 'launch', t: 0 },
    { e: 'survey', t: 42, tool: 'mag', ore: 'iron', stage: 0, n: 1, money: 5900 },
  ]);
});
test('двадцать событий уходят сами, не дожидаясь таймера', () => {
  const sent: string[] = [],
    s = createStats('https://x/e', ABOUT, { send: (_u, b) => sent.push(b), quiet: false });
  for (let i = 0; i < 20; i++) s.track('survey', { n: i });
  expect(sent.length).toBe(1);
});

test('сборщик берёт только известные события, короткие слова и числа', () => {
  const rows = clean(
    {
      sid: 'abc123',
      place: 'telegram',
      lang: 'ru',
      screen: 'phone',
      played: 3.7,
      name: 'Иван',
      events: [
        {
          e: 'hole',
          t: 61.4,
          ore: 'copper',
          stage: 1,
          result: 'hit',
          n: 1,
          depth: 1250,
          cost: 2040,
          met: 'water+void',
        },
        { e: 'steal', t: 1 },
        {
          e: 'end',
          ore: '<script>alert(1)</script>',
          won: true,
          holes: 2,
          surveys: 5,
          spent: 3100,
          profit: 4200,
        },
        null,
        'x',
      ],
    },
    Date.UTC(2027, 0, 2, 10),
  );
  expect(rows.length).toBe(2);
  expect(rows[0]).toMatchObject({
    day: '2027-01-02',
    sid: 'abc123',
    place: 'telegram',
    played: 4,
    e: 'hole',
    t: 61,
    ore: 'copper',
    result: 'hit',
    spent: 2040,
    depth: 1250,
    met: 'water+void',
  });
  expect(rows[1]).toMatchObject({ e: 'end', ore: '', won: 1, holes: 2, profit: 4200 });
  expect('name' in rows[0]).toBe(false);
  expect(clean({ events: Array(100).fill({ e: 'launch' }) }, 0).length).toBe(40);
  expect(clean('мусор', 0)).toEqual([]);
  expect(clean({ events: 'мусор' }, 0)).toEqual([]);
});

/* настоящая SQLite вместо D1: схема и запросы сводки должны работать как есть */
const d1 = async () => {
  const { DatabaseSync } = await import('node:sqlite'),
    db = new DatabaseSync(':memory:');
  db.exec(readFileSync('server/stats/schema.sql', 'utf8'));
  const prepare = (sql: string) => {
    const st = db.prepare(sql),
      bound = (args: unknown[]) => ({
        run: () => st.run(...(args as [])),
        all: async () => ({ results: st.all(...(args as [])) }),
      });
    return { bind: (...args: unknown[]) => bound(args) };
  };
  return { prepare, batch: async (list: { run: () => unknown }[]) => list.map((q) => q.run()) };
};
const post = (body: unknown) =>
  new Request('https://s/e', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

test('сборщик пишет события в базу и отдаёт сводку только по ключу', async () => {
  const env = { DB: await d1(), STATS_KEY: 'секрет' };
  const launch = (sid: string, place: string, events: object[]) =>
    worker.fetch(
      post({
        sid,
        place,
        lang: 'ru',
        screen: 'phone',
        played: 0,
        events: [{ e: 'launch', t: 0 }, ...events],
      }),
      env,
    );
  expect(
    (
      await launch('a1', 'telegram', [
        { e: 'contract', stage: 0, ore: 'iron', budget: 6000 },
        { e: 'survey', tool: 'mag', ore: 'iron', stage: 0, n: 1 },
        { e: 'survey', tool: 'grav', ore: 'iron', stage: 0, n: 2 },
        { e: 'hole', ore: 'iron', stage: 0, n: 1, result: 'hit', depth: 1600, cost: 2900 },
        {
          e: 'end',
          ore: 'iron',
          stage: 0,
          won: true,
          holes: 1,
          surveys: 2,
          spent: 3150,
          profit: 2400,
        },
      ])
    ).status,
  ).toBe(204);
  await launch('b2', 'web', [
    { e: 'contract', stage: 0, ore: 'iron', budget: 6000 },
    { e: 'survey', tool: 'mag', ore: 'iron', stage: 0, n: 1 },
    { e: 'hole', ore: 'iron', stage: 0, n: 1, result: 'end', depth: 900, cost: 2100 },
    { e: 'hole', ore: 'iron', stage: 0, n: 2, result: 'void', depth: 700, cost: 2600 },
    {
      e: 'end',
      ore: 'iron',
      stage: 0,
      won: false,
      holes: 2,
      surveys: 1,
      spent: 5900,
      profit: -5900,
    },
  ]);
  /* мусор и слишком длинное не роняют сборщик */
  expect((await worker.fetch(post('не json'), env)).status).toBe(204);
  expect((await worker.fetch(post('x'.repeat(20000)), env)).status).toBe(413);
  expect((await worker.fetch(new Request('https://s/stats'), env)).status).toBe(403);
  expect((await worker.fetch(new Request('https://s/stats?key=не тот'), env)).status).toBe(403);
  expect((await worker.fetch(new Request('https://s/e', { method: 'OPTIONS' }), env)).status).toBe(
    204,
  );

  const r = await worker.fetch(
      new Request(`https://s/stats?key=${encodeURIComponent('секрет')}&days=7`),
      env,
    ),
    sum = await r.json();
  expect(r.status).toBe(200);
  expect(sum.byDay.length).toBe(1);
  expect(sum.byDay[0]).toMatchObject({
    launches: 2,
    from_telegram: 1,
    contracts: 2,
    surveys: 3,
    holes: 3,
    found: 1,
    missed: 1,
    seasons: 0,
  });
  expect(sum.tools).toEqual([
    { tool: 'mag', bought: 2 },
    { tool: 'grav', bought: 1 },
  ]);
  expect(sum.contracts).toEqual([
    { ore: 'iron', stage: 0, found: 1, missed: 1, holes: 1.5, surveys: 1.5, profit: -1750 },
  ]);
  expect(sum.holes.map((h: any) => h.result).sort()).toEqual(['end', 'hit', 'void']);
});
test('без ключа в настройках сводку не видит никто', async () => {
  const env = { DB: await d1() };
  expect((await worker.fetch(new Request('https://s/stats?key='), env)).status).toBe(403);
  expect((await worker.fetch(new Request('https://s/stats?key=undefined'), env)).status).toBe(403);
});
