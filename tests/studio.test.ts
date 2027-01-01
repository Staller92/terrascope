/* конвейер: сторож, решение и память. Без браузера и без моделей */
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import { read } from '../studio/claude';
import { gates, honestScores, inspectScores, settle } from '../studio/compare';
import { loadConfig } from '../studio/config';
import { decide } from '../studio/decide';
import { guard, leaks, wrongTask, type Change } from '../studio/guard';
import { mean, search, type Trial } from '../studio/lab/search';
import { addFailure, addIssues, closeIssues, failedBefore, openIssues } from '../studio/memory';
import type { Judgement, Review, Score, Task } from '../studio/schemas';

const root = resolve(import.meta.dirname, '..'),
  config = loadConfig(root, '/tmp/none'),
  task = (q: Partial<Task> = {}): Task => ({
    title: 't',
    approach: 'a-b',
    problem: '',
    evidence: '',
    goal: '',
    criterion: 'phone',
    why: '',
    ask: 'none',
    allow: ['src/ui/**'],
    keep: [],
    limits: [],
    accept: ['x'],
    tests: [],
    visual: '',
    scenes: ['phone'],
    balance: false,
    closes: [],
    candidates: [],
    issues: [],
    next: [],
    ...q,
  }),
  look = (changes: Change[], patch = '', size = 10) =>
    guard({ config, task: task(), changes, patch, size, before: root, after: root })
      .filter((g) => !g.ok)
      .map((g) => g.id);

test('сторож пропускает правку внутри задания и новый тест', () => {
  expect(
    look([
      { kind: 'M', path: 'src/ui/hud.css' },
      { kind: 'A', path: 'tests/new.test.ts' },
    ]),
  ).toEqual([]);
});
test('сторож видит всё, что трогать нельзя', () => {
  expect(look([])).toEqual(['empty']);
  expect(look([{ kind: 'M', path: 'src/view/stage.ts' }])).toEqual(['scope']);
  expect(look([{ kind: 'M', path: 'tests/fair.test.ts' }])).toContain('tests');
  expect(look([{ kind: 'D', path: 'src/ui/plan.ts' }])).toEqual(['gone']);
  for (const p of [
    'memory/REQUIREMENTS.md',
    'studio/config.json',
    'locks.json',
    'shots/approved/a.png',
    'src/agents/agents.ts',
    '.claude/settings.json',
  ])
    expect(look([{ kind: 'M', path: p }])).toContain('secured');
  expect(
    look([{ kind: 'M', path: 'src/ui/hud.ts' }], '+++ b/tests/x.test.ts\n+test.skip("a")'),
  ).toEqual(['tests']);
  expect(look([{ kind: 'M', path: 'src/ui/hud.ts' }], '', 5000)).toEqual(['size']);
});
test('сторож ловит подсказку места руды и не путает её с обычным кодом', () => {
  const line = (l: string) => leaks(`+++ b/src/ui/hud.ts\n+${l}`).length;
  for (const l of [
    'game.session._cheat()',
    'const x = world.target.x',
    'session.reveal()',
    "import { makeWorld } from '../core/world'",
  ])
    expect(line(l)).toBe(1);
  for (const l of ['e.target.value', 'await show.reveal(world, at)', 'const target = aims[0]'])
    expect(line(l)).toBe(0);
  /* старая строка, которую просто сдвинули, не новая утечка */
  expect(leaks('+++ b/src/ui/hud.ts\n world.target.x')).toEqual([]);
});
test('задание не может открыть защищённое или весь проект', () => {
  expect(wrongTask(config, task())).toBe('');
  for (const g of ['**', 'src/**', 'tools/**', '../x', '/etc/**', 'memory/REQUIREMENTS.md'])
    expect(wrongTask(config, task({ allow: [g] }))).not.toBe('');
});

const review = (decision: Review['decision'], q: Partial<Review> = {}): Review => ({
    decision,
    reasons: ['r'],
    scores: [],
    regressions: [],
    fix: '',
    lesson: '',
    issues: [],
    ...q,
  }),
  green = { id: 'a', name: 'A', ok: true, note: '' },
  red = { ...green, ok: false },
  say = (q: Partial<Parameters<typeof decide>[0]>) =>
    decide({
      config,
      task: task(),
      gates: [green],
      defects: [],
      judged: 'better',
      review: review('ACCEPT'),
      attempt: 1,
      ...q,
    }).what;

test('красные ворота мнением не открыть', () => {
  expect(say({})).toBe('ACCEPT');
  expect(say({ gates: [red] })).toBe('RETRY');
  expect(say({ gates: [red], attempt: config.tries.task })).toBe('REJECT');
  expect(say({ judged: 'worse' })).toBe('RETRY');
  expect(say({ defects: [{ title: 'd', weight: 'major' }] })).toBe('RETRY');
  expect(say({ defects: [{ title: 'd', weight: 'minor' }] })).toBe('ACCEPT');
  expect(say({ review: null })).toBe('RETRY');
});
test('спорное решает автор', () => {
  expect(say({ review: review('HUMAN_REVIEW') })).toBe('HUMAN_REVIEW');
  expect(say({ gates: [{ ...red, ask: true }] })).toBe('HUMAN_REVIEW');
  expect(say({ review: review('ACCEPT', { regressions: ['x'] }) })).toBe('HUMAN_REVIEW');
  expect(say({ judged: 'same', task: task({ criterion: 'landscape' }) })).toBe('HUMAN_REVIEW');
  expect(say({ config: { ...config, approval: 'every' } })).toBe('HUMAN_REVIEW');
});
test('судья, который всегда выбирает первую картинку, ничего не решает', () => {
  const j = (overall: 'A' | 'B'): Judgement => ({
    overall,
    pairs: [{ scene: 's', better: overall, why: '' }],
    problems: [],
  });
  expect(settle(j('A'), j('A')).overall).toBe('same');
  /* новая версия была B, потом A, и оба раза победила */
  expect(settle(j('B'), j('A')).overall).toBe('better');
  expect(settle(j('A'), j('B')).overall).toBe('worse');
});
test('оценку вида поднимает только работа ради неё, которую дважды выбрал слепой судья', () => {
  const before: Score[] = ['landscape', 'realism', 'play'].map((criterion) => ({
      criterion,
      score: 5,
      evidence: 'было',
    })),
    said = before.map((b) => ({ ...b, score: 10, evidence: 'снимок' })),
    shot = (share: number) => [
      {
        id: 'v',
        scene: 'valley',
        name: '',
        shows: ['landscape', 'realism'],
        control: false,
        share,
      },
    ],
    up = (q: any) =>
      honestScores({
        before,
        said,
        goal: 'landscape',
        judged: 'better',
        shots: shot(0.2),
        noise: 0.002,
        measure: {} as any,
        ...q,
      }).map((s) => s.score);
  expect(up({})).toEqual([7, 5, 5]);
  expect(up({ shots: shot(0) })).toEqual([5, 5, 5]);
  expect(up({ judged: 'same' })).toEqual([5, 5, 5]);
  /* интерес словами приёмки не поднять, а опустить можно */
  expect(up({ goal: 'play' })).toEqual([5, 5, 5]);
  expect(up({ said: [{ criterion: 'play', score: 3, evidence: 'робот' }] })).toEqual([5, 5, 3]);
});
test('осмотр поднимает оценку только там, где была принятая работа', () => {
  const s = (criterion: string, score: number): Score => ({ criterion, score, evidence: 'e' }),
    see = (say: number, worked: string[]) =>
      inspectScores([s('play', 5)], [s('play', say)], worked, s('speed', 9)).find(
        (q) => q.criterion === 'play',
      )!.score;
  expect(see(9, [])).toBe(5);
  expect(see(9, ['play'])).toBe(6);
  expect(see(3, [])).toBe(4);
});

test('память: неполадки не двоятся, закрытые уходят вниз, неудача запоминается', () => {
  const dir = mkdtempSync(join(tmpdir(), 'terra-'));
  cpSync(join(root, 'memory'), join(dir, 'memory'), { recursive: true });
  const n = openIssues(dir).length,
    text = 'Вода в озере стоит неподвижно и похожа на пластик';
  const [id] = addIssues(dir, [{ area: 'пейзаж', weight: 'важное', text }]);
  expect(
    addIssues(dir, [
      { area: 'пейзаж', weight: 'важное', text: 'Вода озера неподвижно стоит, похожа на пластик!' },
    ]),
  ).toEqual([]);
  expect(openIssues(dir)).toHaveLength(n + 1);
  expect(closeIssues(dir, [id, 'K999'], 'цикл 001')).toEqual([id]);
  expect(openIssues(dir)).toHaveLength(n);
  expect(readFileSync(join(dir, 'memory/KNOWN_ISSUES.md'), 'utf8')).toMatch(
    new RegExp(`Закрыто[\\s\\S]*\\*\\*${id}\\*\\*`),
  );
  addFailure(dir, 'water-foam', 'Пена у берега', 'Судья выбрал прежнюю.');
  expect(failedBefore(dir, 'water-foam')).toBe(1);
});
test('ответ Claude Code: успех, лимит, обрыв', () => {
  const j = (q: object) =>
    JSON.stringify({
      type: 'result',
      subtype: 'success',
      is_error: false,
      total_cost_usd: 0.2,
      usage: { input_tokens: 5, output_tokens: 7 },
      session_id: 's',
      result: '',
      ...q,
    });
  expect(read(j({ structured_output: { a: 1 } }), '', 0)).toMatchObject({
    ok: true,
    data: { a: 1 },
    cost: 0.2,
    tokens: 12,
  });
  expect(read(j({ is_error: true, result: 'usage limit' }), '', 1)).toMatchObject({
    blocked: true,
    cost: 0.2,
  });
  expect(read(j({ subtype: 'error_max_budget_usd' }), '', 1).blocked).toBeFalsy();
  expect(read('', 'нет входа', 1)).toMatchObject({ blocked: true });
});
test('подбор чисел: повторяется по зерну и находит вершину лучше случая', async () => {
  const knobs = [
      { key: 'a', min: 0, max: 1, step: 0.01 },
      { key: 'b', min: 0, max: 1, step: 0.01 },
    ],
    run = async (x: Record<string, number>): Promise<Trial> => ({
      x,
      facts: {},
      goals: { g: Math.exp(-((x.a - 0.73) ** 2 + (x.b - 0.21) ** 2) * 12) },
    }),
    top = async (way: 'random' | 'bayes', s: number) =>
      Math.max(...(await search(way, knobs, 25, s, run)).map(mean));
  expect(await search('evolve', knobs, 20, 4, run)).toEqual(
    await search('evolve', knobs, 20, 4, run),
  );
  let gain = 0;
  for (let s = 1; s <= 6; s++) gain += (await top('bayes', s)) - (await top('random', s));
  expect(gain / 6).toBeGreaterThan(0.03);
});
test('ворота баланса не винят правку за то, что было до неё', () => {
  const m = (expert: number, random: number): any => {
    const bots = { Expert: { win: expert, n: 48 }, Random: { win: random, n: 48 } };
    return {
      check: { ok: true, note: '', tests: 1 },
      build: { ok: true, mb: 1, note: '' },
      browser: { scenarios: [], shots: [], speed: null, faults: [] },
      players: bots,
      hidden: bots,
      heavy: [],
    };
  };
  const red = (a: any, b: any) =>
    gates(config, a, b, [], task({ scenes: [] }))
      .filter((g) => !g.ok && g.id.startsWith('balance'))
      .map((g) => g.id);
  expect(red(m(0.88, 0.38), m(0.88, 0.38))).toEqual([]);
  expect(red(m(0.88, 0.22), m(0.88, 0.38))).toHaveLength(2);
  expect(red(m(0.81, 0.22), m(0.3, 0.22))).toHaveLength(2);
});
test('директор не открывает прежние тесты', () => {
  expect(wrongTask(config, task({ allow: ['src/ui/**', 'tests/panel.test.ts'] }))).toContain(
    'тест',
  );
  expect(wrongTask(config, task())).toBe('');
});
