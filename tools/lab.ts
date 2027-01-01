/* ═══ ЛАБОРАТОРИЯ ═══ тысяча роботов за секунды.
   npm run lab                                    как сейчас
   npm run lab -- map.decoys=3 map.strays=8       сейчас против варианта, на одних и тех же картах
   npm run lab -- streak=8                        сложность, как на длинной серии
   npm run lab -- n=100                           больше карт, меньше разброс */
import { AGENTS } from '../src/agents/agents';
import { cloneConfig, getParam, setParam, TUNABLES } from '../src/core/config';
import type { Config, OreId } from '../src/core/types';
import { ORES } from '../src/content/ores';
import { levelForStreak } from '../src/content/tasks';
import { TOOLS } from '../src/content/tools';
import { labJobs, labReport, playOne } from '../src/lab/arena';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.includes('='))
    .map((a) => a.split('=')),
);
const n = +(args.n ?? 40);
const base = cloneConfig();
if (args.streak) Object.assign(base.map, levelForStreak(+args.streak));
const changes = Object.entries(args).filter(([k]) => k.includes('.'));
const variant = cloneConfig(base);
for (const [k, v] of changes) {
  if (!TUNABLES.some((t: any) => t[0] === k)) {
    console.error(`Нет такого числа: ${k}. Есть: ${TUNABLES.map((t: any) => t[0]).join(', ')}`);
    process.exit(1);
  }
  setParam(variant, k, +v);
}

const run = (cfg: Config) => {
  const results: Record<string, Record<string, any[]>> = {};
  for (const j of labJobs(cfg, n))
    ((results[j.k] ??= {})[j.m] ??= []).push(playOne(j.w, j.m, j.s + 5000, cfg, j.o, true));
  return labReport(results);
};
const pc = (v: number) => `${Math.round(v * 100)}%`.padStart(5);
const table = (r: any) => {
  const ores = Object.keys(ORES) as OreId[];
  console.log(
    ''.padEnd(26),
    'решает',
    '  прибыль',
    ores.map((m) => ORES[m].n.padStart(7)).join(''),
  );
  const names: Record<string, string> = { straight: 'Геолог, только прямо' };
  for (const k of ['random', 'signs', 'one', 'all', 'geo', 'straight', 'oracle'])
    console.log(
      (names[k] ?? (AGENTS as any)[k].n).padEnd(26),
      pc(r.who[k].win),
      String(Math.round(r.who[k].profit)).padStart(10),
      ores.map((m) => pc(r.by[k][m].win).padStart(7)).join(''),
    );
  console.log(
    'Без прибора геолог теряет:',
    Object.entries(r.tool)
      .map(([id, q]: any) => `${(TOOLS as any)[id].n} ${Math.round(q.d * 100)}`)
      .join(', '),
  );
};

const t0 = Date.now();
const now = run(base);
console.log(`\nКАК СЕЙЧАС${args.streak ? `, серия ${args.streak}` : ''}`);
table(now);
if (changes.length) {
  const next = run(variant);
  console.log('\nВАРИАНТ', changes.map(([k, v]) => `${k} ${getParam(base, k)} → ${v}`).join(', '));
  table(next);
  const a = now.who.geo.win,
    b = next.who.geo.win,
    games = now.who.geo.n,
    noise = 2 * Math.sqrt((a * (1 - a) + b * (1 - b)) / games);
  console.log(
    `\nГеолог: ${pc(a).trim()} → ${pc(b).trim()}. Разница ${Math.round((b - a) * 100)} пунктов, случайный разброс ±${Math.round(noise * 100)}. ${Math.abs(b - a) > noise ? 'Разница настоящая.' : 'Разница в пределах случайности, нужно больше карт.'}`,
  );
} else for (const [bad, t] of now.notes) console.log(bad ? '✗' : '✓', t);
console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)} с`);
