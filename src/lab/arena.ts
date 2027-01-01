/* ═══ ПОЛИГОН ═══ одни и те же карты для всех роботов, итог по каждому правилу */
import { AGENTS } from '../agents/agents';
import { driller } from '../agents/driller';
import { HAZARDS } from '../content/hazards';
import { ORES } from '../content/ores';
import { TOOLS } from '../content/tools';
import { createRng } from '../core/math';
import { createSession } from '../core/session';
import { listenTo } from '../signal/signal';

const KIT = Object.keys(TOOLS).filter((id) => id !== 'log') as any;

/* live: как в настоящей игре: размытый сигнал, без каротажа, скважину ведут по шагам.
   Без live считается старая точная модель, её держит эталон tests/golden-core.json */
export const playOne = (who, mineral, seed, cfg, opt, live = false) => {
  const G = live
      ? listenTo(createSession({ seed, mineral, cfg, tools: KIT }))
      : createSession({ seed, mineral, cfg }),
    r = createRng(seed * 7 + 3);
  if (live && who !== 'oracle') driller.play(G, r, { ...opt, brain: who });
  else AGENTS[who].play(G, r, opt);
  const n = {};
  for (const o of G.readings) n[o.id] = (n[o.id] || 0) + 1;
  const h = G.holes;
  return {
    win: G.state === 'won' ? 1 : 0,
    profit: G.profit(),
    first: G.state === 'won' && h.length === 1 ? 1 : 0,
    holes: h.length,
    tools: G.readings.reduce((a, o) => a + G.price(o.id), 0),
    n,
    broke: h.filter((q) => HAZARDS[q.end]).length,
    bent: h.filter((q) => q.end === 'hit').length,
    acc: G.state === 'won' ? h[h.length - 1].acc : null,
  };
};
export const summarize = (L) => {
  const m = (f) => (L.length ? L.reduce((a, q) => a + f(q), 0) / L.length : 0),
    w = L.filter((q) => q.win);
  return {
    n: L.length,
    win: m((q) => q.win),
    first: m((q) => q.first),
    profit: m((q) => q.profit),
    holes: m((q) => q.holes),
    tools: m((q) => q.tools),
    broke: m((q) => q.broke),
    acc: w.length ? w.reduce((a, q) => a + q.acc, 0) / w.length : 0,
  };
};
/* план прогона: список коротких заданий, чтобы страница не замирала */
export const labJobs = (cfg, n) => {
  const J = [],
    M = Object.keys(ORES);
  for (let s = 1; s <= n; s++)
    for (const m of M)
      for (const w of ['random', 'signs', 'one', 'all', 'geo', 'oracle']) J.push({ k: w, w, m, s });
  for (let s = 1; s <= Math.ceil(n * 0.6); s++)
    for (const m of M) {
      J.push({ k: 'straight', w: 'geo', m, s, o: { straight: true } });
      for (const id of KIT) J.push({ k: 'no_' + id, w: 'geo', m, s, o: { ban: [id] } });
    }
  return J;
};
export const labReport = (R) => {
  /* R[ключ][руда] = список партий */
  const out: any = { who: {}, by: {}, tool: {}, notes: [] },
    M = Object.keys(ORES),
    all = (k: string, lim?: number) =>
      M.flatMap((m) => ((R[k] && R[k][m]) || []).slice(0, lim || 1e9));
  for (const k in R) {
    out.who[k] = summarize(all(k));
    out.by[k] = {};
    for (const m of M) out.by[k][m] = summarize(R[k][m] || []);
  }
  const lim = R.no_mag ? (R.no_mag[M[0]] || []).length : 0,
    base = summarize(all('geo', lim));
  for (const id in TOOLS)
    if (R['no_' + id]) {
      const q = summarize(all('no_' + id));
      out.tool[id] = {
        d: base.win - q.win,
        p: base.profit - q.profit,
        by: Object.fromEntries(
          M.map((m) => [
            m,
            summarize((R.geo[m] || []).slice(0, lim)).win - summarize(R['no_' + id][m]).win,
          ]),
        ),
      };
    }
  if (R.straight)
    out.bend = {
      d: base.win - summarize(all('straight')).win,
      p: base.profit - summarize(all('straight')).profit,
    };
  const g = out.who.geo,
    pc = (v) => Math.round(v * 100) + '\u00a0%',
    N = (bad, t) => out.notes.push([bad, t]);
  if (!g) return out;
  if (g.win < 0.45) N(1, `Геолог справляется только в ${pc(g.win)} задач: слишком трудно`);
  else if (g.win > 0.9) N(1, `Геолог решает ${pc(g.win)} задач: слишком легко`);
  else N(0, `Геолог решает ${pc(g.win)} задач`);
  const lk = Math.max(out.who.random.win, out.who.signs.win);
  if (lk > 0.3) N(1, `Удача решает ${pc(lk)} задач: приборы почти не нужны`);
  else N(0, `Наугад выходит только ${pc(lk)}`);
  if (g.win - out.who.one.win < 0.15)
    N(1, 'Один прибор почти не хуже всех: сочетать показания незачем');
  else N(0, `Сочетание приборов даёт +${pc(g.win - out.who.one.win)} к одному прибору`);
  for (const id in out.tool) {
    const q = out.tool[id],
      bm = (Object.entries(q.by) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
    if (id === 'log' && q.d < 0.05)
      N(
        0,
        `Каротаж нужен только после промаха: роботу он добавляет ${pc(Math.max(0, q.d))}, больше всего там, где ищут ${ORES[bm[0]].what}`,
      );
    else if (q.d < 0.02 && bm[1] < 0.08)
      N(1, `Без прибора «${TOOLS[id].n}» выходит так же: он лишний или слишком дорогой`);
    else N(0, `Без прибора «${TOOLS[id].n}» ${ORES[bm[0]].what} находят на ${pc(bm[1])} реже`);
  }
  if (out.bend)
    out.bend.d < 0.05
      ? N(1, 'Изгиб трубы почти ничего не даёт: препятствия не мешают')
      : N(0, `Обход препятствий даёт +${pc(out.bend.d)} успеха`);
  for (const m of M) {
    const v = out.by.geo[m];
    if (!v.n) continue;
    if (v.win < 0.35) N(1, `${ORES[m].n}: находят лишь в ${pc(v.win)}`);
    if (v.win > 0.93) N(1, `${ORES[m].n}: находят почти всегда, ${pc(v.win)}`);
  }
  if (g.profit < 0) N(1, `В среднем геолог теряет ${Math.round(-g.profit)} $: искать невыгодно`);
  return out;
};
