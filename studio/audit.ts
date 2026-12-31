/* осмотр: есть ли всё нужное и в каком состоянии игра. Денег не тратит */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { CLAUDE, cleanEnv } from './claude.ts';
import { measured, type Studio } from './cycle.ts';
import { checksTable, fileList, playersTable } from './desk.ts';
import { git, tryGit } from './git.ts';

const sh = (cmd: string, ...a: string[]) => {
  try {
    return execFileSync(cmd, a, {
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: cleanEnv() as any,
    }).trim();
  } catch (e: any) {
    return e.stdout && String(e.stdout).trim() ? String(e.stdout).trim() : null;
  }
};
const newer = (v: string, need: string) => {
  const a = v.split('.').map(Number),
    b = need.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== b[i]) return (a[i] ?? 0) > b[i];
  return true;
};
export interface Line {
  name: string;
  ok: boolean;
  note: string;
  /* без этого конвейер не поедет */
  need: boolean;
}
export const environment = (root: string): Line[] => {
  const l: Line[] = [],
    add = (name: string, ok: boolean, note: string, need = true) =>
      l.push({ name, ok, note, need });
  add(
    'Node.js',
    newer(process.versions.node, '22.18.0'),
    `${process.versions.node}, нужен 22.18 или новее`,
  );
  add('Git', !!sh('git', '--version'), sh('git', '--version') ?? 'не найден');
  add(
    'Зависимости игры',
    existsSync(join(root, 'node_modules/vite')),
    existsSync(join(root, 'node_modules/vite')) ? 'стоят' : 'запусти npm install',
  );
  const where = [
    process.env.CHROMIUM_PATH,
    chromium.executablePath(),
    '/opt/pw-browsers/chromium',
  ].find((p) => p && existsSync(p));
  add(
    'Браузер для проверок',
    !!where,
    where ? 'найден' : 'запусти npx playwright install chromium',
  );
  const v = sh(CLAUDE, '--version')?.match(/\d+\.\d+\.\d+/)?.[0];
  add(
    'Claude Code',
    !!v && newer(v, '2.1.259'),
    v ? `${v}, нужен 2.1.259 или новее` : 'не найден: https://code.claude.com/docs',
  );
  let auth: any = null;
  try {
    auth = v ? JSON.parse(sh(CLAUDE, 'auth', 'status') ?? 'null') : null;
  } catch {
    /* старая версия отвечает текстом */
  }
  const logged = auth && auth.authMethod !== 'none' && auth.loggedIn !== false;
  add('Вход в Claude', !!logged, logged ? `есть (${auth.authMethod})` : 'запусти claude и войди');
  add(
    'Песочница для команд',
    process.platform === 'darwin' || (!!sh('which', 'bwrap') && !!sh('which', 'socat')),
    process.platform === 'darwin'
      ? 'встроена в macOS'
      : 'на Linux нужны bubblewrap и socat, без них команды роли идут без песочницы',
    false,
  );
  const bpy = sh('python3', '-c', 'import bpy; print(bpy.app.version_string)');
  add(
    'Blender для картинок',
    !!bpy,
    bpy
      ? `модуль bpy ${bpy.split('\n').pop()}`
      : 'модуля bpy нет: задачи с моделями и породами не пойдут',
    false,
  );
  return l;
};
export const audit = async (s: Studio, play = true) => {
  const env = environment(s.root),
    dirty = git(s.root, 'status', '--porcelain'),
    from = tryGit(s.root, 'branch', '--show-current') ?? '';
  const out = [
    '# Осмотр проекта',
    '',
    new Date().toLocaleString('ru'),
    '',
    '## Окружение',
    ...env.map((e) => `- ${e.ok ? '✓' : e.need ? '✗' : '·'} ${e.name}: ${e.note}`),
  ];
  out.push(
    '',
    '## Исходники',
    `- Настоящие, ветка \`${from}\`, коммитов ${git(s.root, 'rev-list', '--count', 'HEAD')}${dirty ? `. Незаписанных правок: ${dirty.split('\n').length}` : ', всё записано'}`,
  );
  out.push(`- Принятая версия: \`${git(s.root, 'rev-parse', '--short', 'studio/stable')}\``);
  const files = fileList(s.repo.stable).split('\n'),
    long = files
      .map((f) => f.match(/^(src\/.+\.(?:ts|css)) (\d+) строк$/))
      .filter((m) => m && +m[2] > 300) as RegExpMatchArray[];
  out.push(
    `- Файлов игры: ${files.length}. Длиннее 300 строк: ${long.map((m) => `${m[1]} (${m[2]})`).join(', ') || 'нет'}`,
  );
  const bad = env.filter((e) => e.need && !e.ok && !/Claude/.test(e.name));
  if (play && !bad.length) {
    s.say('Проверяю саму игру. На Mac это пара минут, без видеокарты дольше');
    const { m, at } = await measured(s, s.repo.stable, s.repo.tree());
    out.push(
      '',
      checksTable(m).replace('# ', '## '),
      '',
      playersTable(m).replace('# ', '## '),
      '',
      `Снимков: ${m.browser.shots.length}, лежат в ${at}/shots`,
    );
  }
  mkdirSync(s.config.home, { recursive: true });
  const path = join(s.config.home, 'audit.md');
  writeFileSync(path, out.join('\n') + '\n');
  return { text: out.join('\n'), path, env };
};
