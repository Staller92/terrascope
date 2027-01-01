/* полный замер одной версии игры. Делает только программа: сборка, тесты, сценарии, снимки, роботы, скорость */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { cleanEnv } from '../claude.ts';
import type { Config } from '../config.ts';
import type { BrowserResult, Job } from './browser.ts';
import type { PlayerRow, PlayersJob } from './players.ts';

export type Players = Record<
  string,
  PlayerRow & { by: Record<string, { win: number; profit: number; first: number }> }
>;
export interface Measure {
  at: string;
  tree: string;
  quick: boolean;
  check: { ok: boolean; note: string };
  build: { ok: boolean; note: string; mb: number };
  browser: BrowserResult;
  players: Players;
  /* те же игроки на картах, которых разработчик не видел */
  hidden: Players;
  /* замер не состоялся: виновато окружение */
  blocked: string;
}
export interface Maps {
  work: { seed: number; ore: string }[];
  control: { seed: number; ore: string }[];
  /* с какого зерна играют роботы: рабочие и контрольные карты */
  robots: [number, number];
}
export const shell = (
  cmd: string,
  args: string[],
  cwd: string,
  minutes: number,
  stopping: () => boolean = () => false,
) =>
  new Promise<{ code: number; out: string; late: boolean }>((done) => {
    const c = spawn(cmd, args, {
      cwd,
      env: { ...cleanEnv(), CI: '1' } as any,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '',
      late = false;
    const t = setTimeout(() => ((late = true), c.kill('SIGKILL')), minutes * 60000),
      s = setInterval(() => stopping() && c.kill('SIGKILL'), 1500);
    const add = (d: Buffer) => (out = (out + d).slice(-20000));
    c.stdout.on('data', add);
    c.stderr.on('data', add);
    const end = (code: number, more = '') => {
      clearTimeout(t);
      clearInterval(s);
      done({ code, out: out + more, late });
    };
    c.on('error', (e) => end(127, e.message));
    c.on('close', (code) => end(code ?? 1));
  });
const weigh = (dir: string): number =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).reduce(
        (n, f) =>
          n + (f.isDirectory() ? weigh(join(dir, f.name)) : statSync(join(dir, f.name)).size),
        0,
      )
    : 0;
const NODE = ['--no-warnings'];
/* последние осмысленные строки вывода: по ним видно, что упало */
export const gist = (out: string) => {
  const l = out
      .replace(/\u001b\[[0-9;]*m/g, '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean),
    bad = l.filter((s) => /error|fail|✗|×|expected|TS\d+/i.test(s));
  return (bad.length ? bad : l).slice(0, 6).join(' · ').slice(0, 500);
};

export const measure = async (q: {
  config: Config;
  maps: Maps;
  dir: string;
  tree: string;
  out: string;
  quick: boolean;
  stopping: () => boolean;
  say: (t: string) => void;
}): Promise<Measure> => {
  const { config: c, dir, out, maps } = q,
    cache = join(tmpdir(), 'terra-cache', q.tree),
    here = import.meta.dirname;
  mkdirSync(out, { recursive: true });
  const m: Measure = {
    at: new Date().toISOString(),
    tree: q.tree,
    quick: q.quick,
    check: { ok: false, note: 'не дошли' },
    build: { ok: false, note: 'не дошли', mb: 0 },
    browser: { scenarios: [], shots: [], speed: null, faults: [] },
    players: {},
    hidden: {},
    blocked: '',
  };
  const save = () => (writeFileSync(join(out, 'measure.json'), JSON.stringify(m, null, 1)), m);

  q.say('типы, тесты, замки');
  const check = await shell('npm', ['run', '-s', 'check'], dir, 8, q.stopping);
  m.check = {
    ok: check.code === 0,
    note:
      check.code === 0
        ? (check.out.match(/Tests\s+(\d+ passed)/)?.[1].replace('passed', 'тестов') ?? 'зелёные')
        : gist(check.out),
  };
  if (check.code === 127) return ((m.blocked = `npm не запустился: ${gist(check.out)}`), save());
  /* красное уже есть: дальше мерить нечего, время дороже */
  if (!check.code) q.say('сборка');
  else return save();
  const build = await shell('npm', ['run', '-s', 'build'], dir, 5, q.stopping);
  m.build = {
    ok: build.code === 0,
    note: build.code === 0 ? 'собралась' : gist(build.out),
    mb: Math.round((weigh(join(dir, 'dist')) / 1e6) * 100) / 100,
  };
  /* не собралась: смотреть в браузере нечего, это поломка версии */
  if (!m.build.ok) return save();

  q.say('роботы');
  for (const [key, from] of [
    ['players', maps.robots[0]],
    ['hidden', maps.robots[1]],
  ] as const) {
    const job: PlayersJob = {
      root: dir,
      out: join(out, `${key}.json`),
      cache: `${cache}-lab`,
      from,
      maps: q.quick ? 8 : c.players.maps,
      /* на рабочих картах заодно меряем пользу каждого прибора */
      ban: key === 'players' && !q.quick ? ['mag', 'grav', 'soil', 'rad', 'cur', 'ip', 'snd'] : [],
    };
    writeFileSync(join(out, `${key}-job.json`), JSON.stringify(job));
    const r = await shell(
      'node',
      [...NODE, resolve(here, 'players.ts'), join(out, `${key}-job.json`)],
      resolve(here, '../..'),
      15,
      q.stopping,
    );
    if (r.code)
      m.browser.scenarios.push({
        id: `robots-${key}`,
        name: 'Роботы играют',
        ok: false,
        note: gist(r.out),
      });
    else m[key] = JSON.parse(readFileSync(job.out, 'utf8'));
  }
  save();

  q.say('браузер: сценарии и снимки');
  const job: Job = {
    root: dir,
    out,
    cache,
    quick: q.quick,
    dist: true,
    maps: [
      ...maps.work.slice(0, q.quick ? 1 : undefined).map((s) => ({ ...s, control: false })),
      ...maps.control.slice(0, q.quick ? 1 : undefined).map((s) => ({ ...s, control: true })),
    ],
  };
  writeFileSync(join(out, 'browser-job.json'), JSON.stringify(job));
  const b = await shell(
      'node',
      [...NODE, resolve(here, 'browser.ts'), join(out, 'browser-job.json')],
      resolve(here, '../..'),
      40,
      q.stopping,
    ),
    file = join(out, 'browser.json');
  if (existsSync(file)) {
    const seen: BrowserResult = JSON.parse(readFileSync(file, 'utf8'));
    m.browser = { ...seen, scenarios: [...m.browser.scenarios, ...seen.scenarios] };
  }
  /* не открылся сам браузер: судить версию нельзя */
  if (b.code && !m.browser.scenarios.some((s) => s.id === 'start'))
    m.blocked = `браузер не запустился: ${gist(b.out)}`;
  else if (b.code)
    m.browser.scenarios.push({
      id: 'browser',
      name: 'Проверка в браузере',
      ok: false,
      note: b.late ? 'не уложилась во время' : gist(b.out),
    });
  return save();
};
export const readMeasure = (dir: string): Measure | null => {
  try {
    return JSON.parse(readFileSync(join(dir, 'measure.json'), 'utf8'));
  } catch {
    return null;
  }
};
