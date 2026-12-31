/* сторож: что роль-разработчик на самом деле изменила. Верим файлам, а не словам */
import { readFileSync, statSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import type { Config } from './config.ts';
import type { Task } from './schemas.ts';

export interface Change {
  kind: 'A' | 'M' | 'D';
  path: string;
}
export interface Gate {
  id: string;
  name: string;
  ok: boolean;
  /* доказательство: что именно увидела программа */
  note: string;
  /* вопрос автору, а не поломка */
  ask?: boolean;
}
export const match = (path: string, globs: string[]) =>
  globs.some((g) => path === g || matchesGlob(path, g));
const few = (l: string[]) =>
  l.slice(0, 4).join(', ') + (l.length > 4 ? ` и ещё ${l.length - 4}` : '');

/* игра не должна обращаться к недрам мимо сессии. Ищем в добавленных строках картинки и кнопок */
const SECRET = [
  /_cheat\b/,
  /\bmakeWorld\b/,
  /\b(world|w)\.(target|bodies|dust)\b/,
  /(\bsession|\bs|\bS\(\))\.reveal\s*\(/,
  /\bcore\/world\b/,
];
export const leaks = (patch: string) => {
  const found: string[] = [];
  let file = '';
  for (const l of patch.split('\n')) {
    if (l.startsWith('+++ b/')) file = l.slice(6);
    else if (
      l.startsWith('+') &&
      /^src\/(view|ui|app|skins|signal|meta)\//.test(file) &&
      SECRET.some((r) => r.test(l))
    )
      found.push(`${file}: ${l.slice(1).trim().slice(0, 90)}`);
  }
  return found;
};
/* проверку ослабляют тише всего: пропуском или удалением ожидания */
export const weaker = (patch: string) => {
  const found: string[] = [];
  let file = '';
  for (const l of patch.split('\n')) {
    if (l.startsWith('+++ b/')) file = l.slice(6);
    else if (
      /^\+/.test(l) &&
      file.startsWith('tests/') &&
      /\b(test|it|describe)\.(skip|todo)\b/.test(l)
    )
      found.push(`${file}: ${l.slice(1).trim().slice(0, 80)}`);
    else if (/^\+/.test(l) && /@ts-(ignore|nocheck)/.test(l))
      found.push(`${file}: ${l.slice(1).trim().slice(0, 80)}`);
  }
  return found;
};

export const guard = (q: {
  config: Config;
  task: Task;
  changes: Change[];
  patch: string;
  size: number;
  /* папки до и после: сверить вес картинок */
  before: string;
  after: string;
}): Gate[] => {
  const { config: c, task, changes } = q,
    paths = changes.map((x) => x.path);
  const secured = paths.filter((p) => match(p, c.protected)),
    tests = changes.filter((x) => x.path.startsWith('tests/') && x.kind !== 'A').map((x) => x.path),
    outside = paths.filter(
      (p) => !match(p, task.allow) && !(p.startsWith('tests/') && !tests.includes(p)),
    ),
    leak = leaks(q.patch),
    weak = weaker(q.patch);
  /* сложную модель подменили простой: картинка стала втрое легче */
  const poor = changes
    .filter((x) => x.kind === 'M' && x.path.startsWith('public/'))
    .filter((x) => {
      try {
        return statSync(join(q.after, x.path)).size < statSync(join(q.before, x.path)).size / 3;
      } catch {
        return false;
      }
    })
    .map((x) => x.path);
  const gone = changes
    .filter((x) => x.kind === 'D' && !match(x.path, task.remove ?? []))
    .map((x) => x.path);
  const gate = (id: string, name: string, bad: string[], good: string, ask = false): Gate => ({
    id,
    name,
    ok: !bad.length,
    note: bad.length ? few(bad) : good,
    ask,
  });
  return [
    gate(
      'empty',
      'Работа сделана',
      changes.length ? [] : ['ни один файл не изменился'],
      `файлов: ${changes.length}`,
    ),
    gate('secured', 'Защищённое не тронуто', secured, 'чисто'),
    gate('scope', 'Правка внутри задания', outside, 'не вышла за границы'),
    gate('tests', 'Тесты не ослаблены', [...tests, ...weak], 'прежние тесты на месте'),
    gate('gone', 'Ничего не удалено без задания', gone, 'чисто'),
    gate('leak', 'Место руды не раскрыто в коде', leak, 'новых обращений к недрам нет'),
    gate(
      'size',
      'Правка обозримая',
      q.size > c.limits.lines || changes.length > c.limits.files
        ? [`${q.size} строк, ${changes.length} файлов`]
        : [],
      `${q.size} строк, ${changes.length} файлов`,
    ),
    gate('poor', 'Модели не упрощены', poor, 'чисто', true),
  ];
};
/* задание само не должно просить лишнего */
export const wrongTask = (c: Config, t: Task) => {
  const bad = t.allow.filter(
    (g) =>
      match(g.replace(/\*+/g, 'x'), c.protected) ||
      g.startsWith('..') ||
      g.startsWith('/') ||
      g === '**' ||
      g === 'src/**',
  );
  if (bad.length) return `Задание открывает лишнее: ${few(bad)}`;
  /* прежние тесты править нельзя никому, поэтому и открывать их незачем: первый цикл потерял на этом попытку */
  const old = t.allow.filter((g) => g.startsWith('tests/'));
  if (old.length)
    return `В allow стоят тесты: ${few(old)}. Прежние тесты не правят, новый случай разработчик кладёт в новый файл tests/, это разрешено всегда`;
  if (!t.allow.length) return 'В задании не сказано, какие файлы можно менять';
  if (!t.accept.length) return 'В задании нет условий приёмки';
  return '';
};
export const readText = (path: string) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
};
