/* ═══ СБОРЩИК СТАТИСТИКИ ═══ Cloudflare Worker с базой D1. Принимает пачки анонимных событий игры и отдаёт сводку.
   Кто игрок, не знает: имени, адреса и данных Telegram сюда не приходит, адрес запроса не записывается.
   Как поставить и как смотреть: README.md рядом. Что шлёт игра: src/app/stats.ts */

const EVENTS = new Set(['launch', 'contract', 'survey', 'hole', 'end', 'season']);
const WORD = /^[a-z0-9_+.-]{0,24}$/i;
const word = (v) => (typeof v === 'string' && WORD.test(v) ? v : '');
const num = (v) => (typeof v === 'boolean' ? +v : Number.isFinite(v) ? Math.round(v) : null);
const MAX_EVENTS = 40;

/* чистит пачку: только известные события, короткие слова и числа. Всё остальное отбрасывается */
export const clean = (body, now) => {
  if (!body || typeof body !== 'object' || !Array.isArray(body.events)) return [];
  const day = new Date(now).toISOString().slice(0, 10),
    base = {
      sid: word(body.sid),
      place: word(body.place),
      lang: word(body.lang),
      screen: word(body.screen),
      played: num(body.played),
    };
  return body.events
    .slice(0, MAX_EVENTS)
    .filter((q) => q && typeof q === 'object' && EVENTS.has(q.e))
    .map((q) => ({
      ts: now,
      day,
      ...base,
      e: q.e,
      t: num(q.t),
      ore: word(q.ore),
      stage: num(q.stage),
      tool: word(q.tool),
      result: word(q.result),
      n: num(q.n),
      won: num(q.won),
      holes: num(q.holes),
      surveys: num(q.surveys),
      spent: num(q.spent ?? q.cost),
      profit: num(q.profit),
      depth: num(q.depth),
      met: word(q.met),
    }));
};
const COLUMNS = [
  'ts',
  'day',
  'sid',
  'place',
  'lang',
  'screen',
  'played',
  'e',
  't',
  'ore',
  'stage',
  'tool',
  'result',
  'n',
  'won',
  'holes',
  'surveys',
  'spent',
  'profit',
  'depth',
  'met',
];
const INSERT = `INSERT INTO events (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`;
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data, null, 1), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

/* сводка за последние дни: сколько запусков, контрактов, замеров и скважин и чем они кончились */
const summary = async (db, days) => {
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10),
    all = (sql) =>
      db
        .prepare(sql)
        .bind(since)
        .all()
        .then((r) => r.results);
  const [byDay, tools, ores, holes] = await Promise.all([
    all(`SELECT day,
           COUNT(DISTINCT sid) AS launches,
           SUM(e = 'contract') AS contracts, SUM(e = 'survey') AS surveys, SUM(e = 'hole') AS holes,
           SUM(e = 'end' AND won = 1) AS found, SUM(e = 'end' AND won = 0) AS missed,
           SUM(e = 'season') AS seasons,
           COUNT(DISTINCT CASE WHEN place = 'telegram' THEN sid END) AS from_telegram
         FROM events WHERE day >= ? GROUP BY day ORDER BY day DESC`),
    all(
      `SELECT tool, COUNT(*) AS bought FROM events WHERE day >= ? AND e = 'survey' GROUP BY tool ORDER BY bought DESC`,
    ),
    all(`SELECT ore, stage, SUM(won = 1) AS found, SUM(won = 0) AS missed,
           ROUND(AVG(holes), 2) AS holes, ROUND(AVG(surveys), 1) AS surveys, ROUND(AVG(profit)) AS profit
         FROM events WHERE day >= ? AND e = 'end' GROUP BY ore, stage ORDER BY stage, ore`),
    all(`SELECT result, COUNT(*) AS holes, ROUND(AVG(depth)) AS depth FROM events
         WHERE day >= ? AND e = 'hole' GROUP BY result ORDER BY holes DESC`),
  ]);
  return { since, byDay, tools, contracts: ores, holes };
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method === 'POST' && url.pathname === '/e') {
      const text = await request.text();
      if (text.length > 16000) return new Response(null, { status: 413, headers: CORS });
      let rows = [];
      try {
        rows = clean(JSON.parse(text), Date.now());
      } catch {
        /* не JSON: молча отбрасываем */
      }
      if (rows.length) {
        const add = env.DB.prepare(INSERT);
        await env.DB.batch(rows.map((r) => add.bind(...COLUMNS.map((k) => r[k]))));
      }
      return new Response(null, { status: 204, headers: CORS });
    }
    if (request.method === 'GET' && url.pathname === '/stats') {
      /* сводку видит только автор: ключ задаётся командой wrangler secret put STATS_KEY */
      if (!env.STATS_KEY || url.searchParams.get('key') !== env.STATS_KEY)
        return json({ error: 'нужен ключ' }, 403);
      const days = Math.min(90, Math.max(1, +(url.searchParams.get('days') ?? 14) || 14));
      return json(await summary(env.DB, days));
    }
    return new Response('Terrascope: сборщик статистики', { status: 404 });
  },
};
