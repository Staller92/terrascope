/* отчёт: всё, что известно о работе, в одном виде. Из него собираются панель, страница без сервера и текст */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { total, type ShotDiff } from './compare.ts';
import { CRITERIA, type Config } from './config.ts';
import { nameOf, STABLE, tryGit, type Repo } from './git.ts';
import type { Gate } from './guard.ts';
import { WHO, worth } from './inspection.ts';
import { openIssues } from './memory.ts';
import type { Score, Task } from './schemas.ts';
import type { Iteration, Store } from './store.ts';

interface Base {
  root: string;
  config: Config;
  store: Store;
  repo: Repo;
}
const load = <T>(path: string): T | null =>
  existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
const STATUS: Record<string, string> = {
  run: 'идёт',
  wait: 'ждёт тебя',
  accepted: 'принято',
  rejected: 'отклонено',
  blocked: 'не идёт',
  stopped: 'остановлено',
};
const STEPS: [string, string][] = [
  ['baseline', 'Замер'],
  ['critique', 'Осмотр'],
  ['choose', 'Задание'],
  ['build', 'Работа'],
  ['test', 'Проверки'],
  ['compare', 'Сравнение'],
  ['review', 'Приёмка'],
  ['done', 'Память'],
];
const one = (s: Base, it: Iteration) => {
  const run = join(s.config.home, 'runs', nameOf(it.id)),
    n = [3, 2, 1].find((k) => existsSync(join(run, `gates-${k}.json`))) ?? 1,
    task = load<Task>(join(run, 'task.json')),
    place = (f: string) => {
      const at = load<{ at: string }>(join(run, f))?.at;
      return at ? `measures/${basename(at)}` : '';
    },
    b = place('before.json'),
    a = place('after.json'),
    cost = s.store.spent(it.id),
    calls = s.store.calls(it.id);
  return {
    id: it.id,
    name: nameOf(it.id),
    status: it.status,
    word: STATUS[it.status],
    step: it.step,
    title: it.title || 'Задача ещё не выбрана',
    criterion: CRITERIA[it.criterion] ?? '',
    reason: it.reason,
    started: it.started,
    ended: it.ended,
    tries: it.tries + 1,
    cost: cost.cost,
    tokens: cost.tokens,
    calls: calls.map((c) => ({
      role: c.role,
      model: c.model,
      cost: c.cost,
      seconds: c.seconds,
      ok: !!c.ok,
      note: c.ok ? '' : c.note,
    })),
    critique: Object.entries(load<Record<string, any>>(join(run, 'critique.json')) ?? {}).map(
      ([role, c]) => ({
        who: WHO[role] ?? role,
        good: c.good,
        issues: c.issues,
        thoughts: c.thoughts ?? [],
        progress: c.progress ?? [],
      }),
    ),
    worth: b ? worth(load<any>(join(s.config.home, b, 'measure.json')) ?? { players: {} }) : [],
    next: task?.next ?? [],
    task: task && {
      problem: task.problem,
      evidence: task.evidence,
      goal: task.goal,
      accept: task.accept,
      allow: task.allow,
      ask: task.ask,
      why: task.why,
    },
    work: load<any>(join(run, `work-${n}.json`)),
    gates: load<Gate[]>(join(run, `gates-${n}.json`)) ?? [],
    qa: load<any>(join(run, `qa-${n}.json`)),
    judge: load<any>(join(run, `judge-${n}.json`)),
    contest: load<any[]>(join(run, 'contest.json')),
    shots: (load<ShotDiff[]>(join(run, `shots-${n}.json`)) ?? [])
      .filter((q) => q.share > s.config.limits.shotNoise)
      .sort((x, y) => y.share - x.share)
      .map((q) => ({
        id: q.id,
        name: q.name,
        control: q.control,
        share: q.share,
        before: `${b}/shots/${q.id}.jpg`,
        after: `${a}/shots/${q.id}.jpg`,
      })),
    before: it.before ? total(s.config, JSON.parse(it.before)) : null,
    after: it.after ? total(s.config, JSON.parse(it.after)) : null,
  };
};
export const state = (s: Base) => {
  const its = s.store.iterations(),
    scores = JSON.parse(s.store.get('scores') ?? '[]') as Score[],
    done = its.filter((i) => i.status === 'accepted'),
    open = s.store.open(),
    last = done[done.length - 1];
  return {
    at: new Date().toISOString(),
    steps: STEPS,
    now: open ? open.id : null,
    role: s.store.get('active') ?? '',
    working: !!s.store.get('pid'),
    pause: s.store.get('pause') ?? '',
    stable: {
      mark: last ? `studio/ok-${nameOf(last.id)}` : 'studio/ok-000',
      commit: tryGit(s.root, 'rev-parse', '--short', STABLE) ?? '',
      title: last?.title ?? 'исходная версия',
    },
    money: {
      allowed: +(s.store.get('budget') ?? 0),
      spent: s.store.spent().cost,
      tokens: s.store.spent().tokens,
    },
    accepted: done.length,
    rejected: its.filter((i) => i.status === 'rejected').length,
    total: scores.length ? total(s.config, scores) : null,
    scores: scores.map((q) => ({
      ...q,
      name: CRITERIA[q.criterion],
      weight: s.config.weights[q.criterion],
    })),
    iterations: its.map((i) => one(s, i)).reverse(),
    issues: existsSync(s.repo.stable) ? openIssues(s.repo.stable) : [],
    wishes: JSON.parse(s.store.get('wishes') ?? '[]') as string[],
    events: s.store.events(40),
  };
};
export type State = ReturnType<typeof state>;

const PAGE = resolve(import.meta.dirname, 'web/index.html');
export const page = (data: State | null) =>
  readFileSync(PAGE, 'utf8').replace(
    '/*STATE*/',
    data ? `window.STATE = ${JSON.stringify(data).replace(/</g, '\\u003c')};` : '',
  );

export const text = (q: State['iterations'][number]) => {
  const l = [
    `# Цикл ${q.name}: ${q.title}`,
    '',
    `Итог: **${q.word}**. ${q.reason}`,
    `Попыток ${q.tries}, вызовов ${q.calls.length}, расход $${q.cost.toFixed(2)}, токенов ${q.tokens}.`,
  ];
  if (q.critique.length) l.push('', 'Полный осмотр: `inspection.md` рядом с этим файлом.');
  if (q.task)
    l.push(
      '',
      '## Задача',
      q.task.problem,
      '',
      `Доказательство: ${q.task.evidence}`,
      '',
      `Цель: ${q.task.goal}`,
      '',
      ...q.task.accept.map((a) => `- ${a}`),
    );
  if (q.work) l.push('', '## Что сделано', q.work.summary);
  if (q.gates.length)
    l.push(
      '',
      '## Ворота',
      ...q.gates.map((g) => `- ${g.ok ? '✓' : g.ask ? '?' : '✗'} ${g.name}: ${g.note}`),
    );
  if (q.qa)
    l.push(
      '',
      '## QA',
      ...(q.qa.defects.length
        ? q.qa.defects.map((d: any) => `- ${d.title} (${d.weight}): ${d.evidence}`)
        : ['Дефектов не нашёл.']),
    );
  if (q.judge)
    l.push(
      '',
      '## Слепое сравнение',
      {
        better: 'Новая версия лучше.',
        worse: 'Прежняя версия лучше.',
        same: 'Уверенной разницы нет.',
        none: 'Картинка не менялась.',
      }[q.judge.overall as string] ?? '',
    );
  if (q.shots.length)
    l.push(
      '',
      '## Что изменилось на экране',
      ...q.shots.map(
        (s) =>
          `- ${s.name}${s.control ? ' (контрольная карта)' : ''}: ${(s.share * 100).toFixed(1)} % точек`,
      ),
    );
  if (q.before !== null && q.after !== null) l.push('', `Общая оценка: ${q.before} → ${q.after}`);
  return l.join('\n') + '\n';
};
/* после каждого цикла: текст рядом с циклом и страница, которая открывается без сервера */
export const report = (s: Base, id: number) => {
  const data = state(s),
    q = data.iterations.find((i) => i.id === id);
  if (q) writeFileSync(join(s.config.home, 'runs', nameOf(id), 'report.md'), text(q));
  writeFileSync(join(s.config.home, 'report.html'), page(data));
};
