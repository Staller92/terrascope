/* виртуальные игроки: пять характеров на одних и тех же картах.
   Правила берутся из проверяемой версии, роботы защищены от правки.
   node studio/measure/players.ts <задание.json>  → пишет ответ в job.out */
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

export interface PlayersJob {
  root: string;
  out: string;
  cache: string;
  /* первое зерно и сколько карт на каждую руду */
  from: number;
  maps: number;
  /* правки чисел игры для опытов: «tool.price» → 1.2 */
  change?: Record<string, number>;
  /* каких приборов лишить геолога, чтобы увидеть их пользу */
  ban?: string[];
  only?: string[];
}
export interface PlayerRow {
  n: number;
  win: number;
  first: number;
  profit: number;
  spent: number;
  readings: number;
  holes: number;
  misses: number;
  broke: number;
  /* сколько долларов прибыли на доллар, отданный за приборы */
  use: number;
}
export interface OreRow {
  win: number;
  first: number;
  profit: number;
}
/* Oracle знает недра и нужен только как потолок */
export const CAST: [string, string][] = [
  ['Random', 'random'],
  ['Beginner', 'signs'],
  ['Explorer', 'all'],
  ['Expert', 'geo'],
  ['Oracle', 'oracle'],
];
const main = async (job: PlayersJob) => {
  const s = await createServer({
    root: job.root,
    configFile: false,
    cacheDir: job.cache,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  const { playOne } = await s.ssrLoadModule('/src/lab/arena.ts'),
    { cloneConfig, setParam } = await s.ssrLoadModule('/src/core/config.ts'),
    { ORES } = await s.ssrLoadModule('/src/content/ores.ts');
  const cfg = cloneConfig();
  for (const [k, v] of Object.entries(job.change ?? {})) setParam(cfg, k, v);
  const cast = [
    ...CAST.map(([name, brain]) => ({ name, brain, opt: undefined as any })),
    ...(job.ban ?? []).map((id) => ({
      name: `Expert без ${id}`,
      brain: 'geo',
      opt: { ban: [id] },
    })),
  ].filter((q) => !job.only || job.only.includes(q.name) || q.opt);
  const out: Record<string, PlayerRow & { by: Record<string, OreRow> }> = {};
  for (const { name, brain, opt } of cast) {
    const L: any[] = [],
      by: Record<string, OreRow> = {};
    for (const ore of Object.keys(ORES)) {
      const l: any[] = [];
      for (let i = 0; i < job.maps; i++) l.push(playOne(brain, ore, job.from + i, cfg, opt, true));
      const part = (f: (q: any) => number) => l.reduce((a, q) => a + f(q), 0) / job.maps;
      by[ore] = {
        win: part((q) => q.win),
        first: part((q) => q.first),
        profit: part((q) => q.profit),
      };
      L.push(...l);
    }
    const m = (f: (q: any) => number) => L.reduce((a, q) => a + f(q), 0) / L.length,
      spent = m((q) => q.tools);
    out[name] = {
      n: L.length,
      win: m((q) => q.win),
      first: m((q) => q.first),
      profit: m((q) => q.profit),
      spent,
      readings: m((q) => Object.values(q.n as Record<string, number>).reduce((a, b) => a + b, 0)),
      holes: m((q) => q.holes),
      misses: m((q) => q.holes - q.win),
      broke: m((q) => q.broke),
      use: spent ? m((q) => q.profit) / spent : 0,
      by,
    };
  }
  await s.close();
  writeFileSync(job.out, JSON.stringify(out, null, 1));
};
if (process.argv[1]?.endsWith('players.ts'))
  main(JSON.parse(readFileSync(process.argv[2], 'utf8'))).then(
    () => process.exit(0),
    (e) => {
      console.error(e);
      process.exit(2);
    },
  );
