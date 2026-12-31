/* лаборатория чисел: ./terra lab <опыт>. Роботы играют тысячи партий, моделей и денег не нужно */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { shell } from '../measure/index.ts';
import type { PlayerRow, PlayersJob } from '../measure/players.ts';
import { ROOT } from '../studio.ts';
import { front, mean, search, type Knob, type Trial, type Way } from './search.ts';

export interface Spec {
  name: string;
  question: string;
  knobs: Knob[];
  /* что считаем хорошим. aim: up, down или коридор [от, до] */
  goals: { name: string; value: string; aim: 'up' | 'down' | [number, number]; scale: number }[];
  ban?: string[];
  way: Way;
  tries: number;
  maps: number;
  seed: number;
}
const DIR = resolve(import.meta.dirname, 'specs');
type Rows = Record<string, PlayerRow>;
/* «Expert.win - Explorer.win»: ссылки на игроков и вычитание, ничего больше */
export const value = (rows: Rows, expr: string) =>
  expr.split(' - ').reduce((sum, part, i) => {
    const at = part.trim().lastIndexOf('.'),
      v = (rows[part.trim().slice(0, at)] as any)?.[part.trim().slice(at + 1)];
    if (typeof v !== 'number') throw new Error(`В опыте нет числа «${part.trim()}»`);
    return i ? sum - v : v;
  }, 0);
export const mark = (v: number, g: Spec['goals'][number]) => {
  const q =
    g.aim === 'up'
      ? v / g.scale
      : g.aim === 'down'
        ? 1 - v / g.scale
        : v < g.aim[0]
          ? 1 - (g.aim[0] - v) / g.scale
          : v > g.aim[1]
            ? 1 - (v - g.aim[1]) / g.scale
            : 1;
  return Math.max(0, Math.min(1, q));
};
const pc = (v: number) =>
  Math.abs(v) <= 1.0001 ? `${Math.round(v * 100)} %` : String(Math.round(v));

export const lab = async (args: string[]) => {
  const names = readdirSync(DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5));
  if (!args[0]) {
    console.log('Опыты:');
    for (const n of names)
      console.log(
        `  ./terra lab ${n}   ${JSON.parse(readFileSync(join(DIR, `${n}.json`), 'utf8')).question}`,
      );
    console.log('Новый опыт это файл в studio/lab/specs');
    return;
  }
  if (!names.includes(args[0])) throw new Error(`Нет опыта ${args[0]}. Есть: ${names.join(', ')}`);
  const spec: Spec = {
      ...JSON.parse(readFileSync(join(DIR, `${args[0]}.json`), 'utf8')),
      ...Object.fromEntries(
        args
          .slice(1)
          .map((a) => a.split('='))
          .map(([k, v]) => [k, isNaN(+v) ? v : +v]),
      ),
    },
    tmp = join(tmpdir(), 'terra-lab');
  mkdirSync(tmp, { recursive: true });
  let n = 0;
  const play = async (x: Record<string, number>, from: number, maps: number): Promise<Trial> => {
    const id = join(tmp, `${process.pid}-${n++}`),
      job: PlayersJob = {
        root: ROOT,
        out: `${id}.out.json`,
        cache: join(tmp, 'cache'),
        from,
        maps,
        change: x,
        ban: spec.ban,
        only: ['Random', 'Explorer', 'Expert'],
      };
    writeFileSync(`${id}.json`, JSON.stringify(job));
    const r = await shell(
      'node',
      ['--no-warnings', resolve(import.meta.dirname, '../measure/players.ts'), `${id}.json`],
      ROOT,
      20,
    );
    if (r.code) throw new Error(`Роботы не доиграли: ${r.out.slice(-400)}`);
    const rows: Rows = JSON.parse(readFileSync(job.out, 'utf8')),
      facts = Object.fromEntries(spec.goals.map((g) => [g.name, value(rows, g.value)]));
    return {
      x,
      facts,
      goals: Object.fromEntries(spec.goals.map((g) => [g.name, mark(facts[g.name], g)])),
    };
  };
  const { DEFAULT_CONFIG } = (await import('vite').then(async ({ createServer }) => {
      const s = await createServer({
          root: ROOT,
          configFile: false,
          appType: 'custom',
          logLevel: 'error',
          cacheDir: join(tmp, 'cache'),
          server: { middlewareMode: true, watch: null, hmr: false },
          optimizeDeps: { noDiscovery: true },
        }),
        m = await s.ssrLoadModule('/src/core/config.ts');
      await s.close();
      return m;
    })) as any,
    now = Object.fromEntries(
      spec.knobs.map((k) => [k.key, k.key.split('.').reduce((o: any, q) => o[q], DEFAULT_CONFIG)]),
    );
  console.log(
    `${spec.question}\nСпособ ${spec.way}, попыток ${spec.tries}, карт на руду ${spec.maps}, ядер ${cpus().length}`,
  );
  const t0 = Date.now(),
    show = (t: Trial) =>
      `${spec.knobs.map((k) => `${k.key}=${t.x[k.key]}`).join(' ')}  →  ${spec.goals.map((g) => `${g.name} ${pc(t.facts[g.name])}`).join(', ')}`;
  const all = await search(
    spec.way,
    spec.knobs,
    spec.tries,
    spec.seed,
    async (x) => {
      const t = await play(x, 1, spec.maps);
      console.log(`  ${String(n).padStart(3)}  ${mean(t).toFixed(2)}  ${show(t)}`);
      return t;
    },
    now,
  );
  /* победителей и нынешние числа проверяем на картах, которых подбор не видел, и карт берём больше */
  const best = front(all)
      .sort((a, b) => mean(b) - mean(a))
      .slice(0, 4),
    from = 500_000 + spec.seed * 1000,
    base = await play(now, from, spec.maps * 3),
    proof: { was: Trial; now: Trial }[] = [];
  for (const t of best) proof.push({ was: t, now: await play(t.x, from, spec.maps * 3) });
  const games = spec.maps * 3 * 6,
    noise = 2 * Math.sqrt((2 * 0.8 * 0.2) / games),
    better = proof
      .filter((p) => mean(p.now) > mean(base) + 0.03)
      .sort((a, b) => mean(b.now) - mean(a.now));
  const verdict = better.length
    ? `На контрольных картах лучше нынешних: ${better.length} из ${proof.length}. Первая: ${show(better[0].now)}`
    : 'На контрольных картах ничего не лучше нынешних чисел: оставляем как есть';
  console.log(
    `\nНа контрольных картах (${games} партий, разброс ±${Math.round(noise * 100)} пунктов)\n  сейчас  ${mean(base).toFixed(2)}  ${show(base)}`,
  );
  for (const p of proof) console.log(`          ${mean(p.now).toFixed(2)}  ${show(p.now)}`);
  console.log(`\n${verdict}\n${((Date.now() - t0) / 1000).toFixed(0)} с`);
  const day = new Date().toLocaleDateString('sv-SE'),
    file = `${day}-${spec.name}.json`,
    dir = join(ROOT, 'research/experiments');
  writeFileSync(
    join(dir, file),
    JSON.stringify(
      { day, spec, now, control: { from, games, noise, base, proof }, trials: all, verdict },
      null,
      1,
    ) + '\n',
  );
  const book = join(
      ROOT,
      better.length ? 'research/EXPERIMENT_RESULTS.md' : 'research/FAILED_EXPERIMENTS.md',
    ),
    text = existsSync(book) ? readFileSync(book, 'utf8') : '# Опыты\n';
  writeFileSync(
    book,
    `${text.trimEnd()}\n\n## ${day}. ${spec.question}\nСпособ: ${spec.way}, ${all.length} попыток, контроль ${games} партий на игрока, разброс ±${Math.round(noise * 100)} пунктов.\n\n| | ${spec.knobs.map((k) => `\`${k.key}\``).join(' | ')} | ${spec.goals.map((g) => g.name).join(' | ')} | общая |\n|---|${spec.knobs.map(() => '---:|').join('')}${spec.goals.map(() => '---:|').join('')}---:|\n${[['сейчас', base] as const, ...proof.map((p, i) => [`вариант ${i + 1}`, p.now] as const)].map(([k, t]) => `| ${k} | ${spec.knobs.map((q) => t.x[q.key]).join(' | ')} | ${spec.goals.map((g) => pc(t.facts[g.name])).join(' | ')} | ${mean(t).toFixed(2)} |`).join('\n')}\n\n${verdict}. Данные: \`experiments/${file}\`.\n`,
  );
  console.log(`Записано: research/experiments/${file}`);
};
