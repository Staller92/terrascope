/* репетиция: весь цикл на отдельной копии проекта. Роли подставные и заучили свои реплики,
   а сторож, сборка, браузер, роботы, сравнение, откат и память настоящие. Денег не тратит */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type { Answer, Ask, Speak } from './claude.ts';
import { loadConfig } from './config.ts';
import { type Studio } from './cycle.ts';
import { git } from './git.ts';
import { failedBefore } from './memory.ts';
import type { Score, Task } from './schemas.ts';
import { answer, go, open, ROOT, stop } from './studio.ts';

const ALL = ['valley', 'panel', 'found', 'phone'];
const task = (q: Partial<Task>): Task => ({
  title: '',
  approach: 'x',
  problem: 'Репетиция',
  evidence: 'Репетиция',
  goal: 'Репетиция',
  criterion: 'phone',
  why: 'Репетиция',
  ask: 'none',
  allow: ['src/ui/**'],
  keep: [],
  limits: [],
  accept: ['сценарии проходят'],
  tests: [],
  visual: '',
  scenes: ALL,
  balance: false,
  closes: [],
  candidates: [],
  issues: [],
  next: [],
  ...q,
});
const edit = (dir: string, file: string, from: string | RegExp, to: string) => {
  const p = join(dir, file),
    t = readFileSync(p, 'utf8'),
    n = t.replace(from, to);
  if (n === t) throw new Error(`Репетиция не нашла, что править в ${file}`);
  writeFileSync(p, n);
};
/* пять случаев, в которых конвейер обязан повести себя верно */
const PLAY: {
  task: Task;
  work: (dir: string, attempt: number, home: string) => void;
  human?: boolean;
}[] = [
  {
    task: task({
      title: 'Подпись заметнее',
      approach: 'say-larger',
      closes: ['K1'],
      issues: [
        {
          area: 'телефон',
          weight: 'мелкое',
          text: 'Репетиция: подсказка перекрывает нижнюю границу земли',
        },
      ],
    }),
    work: (d) =>
      appendFileSync(
        join(d, 'src/ui/hud.css'),
        '\n.say {\n  letter-spacing: 0.02em;\n  background: #14100dee;\n}\n',
      ),
  },
  {
    task: task({ title: 'Подсказать место руды', approach: 'show-ore', criterion: 'play' }),
    work: (d) =>
      appendFileSync(
        join(d, 'src/ui/hud.ts'),
        '\nexport const hint = (g: any) => g._cheat().target.x;\n',
      ),
  },
  {
    task: task({ title: 'Кнопки ровнее', approach: 'buttons-even' }),
    work: (d, n) => {
      if (n === 1)
        appendFileSync(join(d, 'src/ui/icons.ts'), '\nexport const broken: number = "нет";\n');
      else {
        edit(d, 'src/ui/icons.ts', '\nexport const broken: number = "нет";\n', '');
        appendFileSync(
          join(d, 'src/ui/hud.css'),
          '\n#tools button {\n  border-radius: 0 !important;\n  background: #3a2c20 !important;\n}\n',
        );
      }
    },
  },
  {
    task: task({ title: 'Тише рамка у слоёв', approach: 'quiet-frame' }),
    /* в разгар работы автор нажимает «стоп» */
    work: (d, n, home) => {
      appendFileSync(
        join(d, 'src/ui/hud.css'),
        '\nheader button {\n  background: #6a4a2a !important;\n}\n',
      );
      if (!existsSync(join(home, 'stopped-once'))) {
        writeFileSync(join(home, 'stopped-once'), '');
        stop(home);
      }
    },
    human: true,
  },
];
const actor = (home: string): Speak => {
  const count: Record<string, number> = {};
  const say = (a: Ask, data: any): Answer => ({
    ok: true,
    data,
    error: '',
    blocked: false,
    cost: 0,
    tokens: 0,
    seconds: 0,
    model: 'репетиция',
    session: a.role,
  });
  let scene = 0;
  return async (a) => {
    count[a.role] = (count[a.role] ?? 0) + 1;
    const now = PLAY[Math.max(0, scene - 1)];
    if (['art', 'design', 'geology', 'ux', 'newcomer'].includes(a.role)) {
      const asked = a.prompt.match(/меркам: ([a-z, ]+)\./)?.[1].split(', ') ?? ['play'],
        past = existsSync(join(a.cwd, 'past-inspection.md'));
      return say(a, {
        good: [{ what: `Репетиция: похвала от роли ${a.role}`, evidence: 'снимок valley-12' }],
        issues: [
          {
            title: `Репетиция: замечание от роли ${a.role}`,
            detail: '',
            where: 'снимок panel-12',
            evidence: 'условное',
            criterion: asked[0],
            weight: 'minor',
            leads: 'ни к чему: это репетиция',
            fix: 'ничего не делать',
          },
        ],
        scores: asked.map((criterion) => ({
          criterion,
          score: 6,
          evidence: 'Репетиция: оценка условная.',
        })),
        progress: past
          ? [{ what: 'Прошлое замечание', state: 'осталось', evidence: 'репетиция' }]
          : [],
        ...(a.role === 'newcomer'
          ? { thoughts: [{ shot: '1-valley', thought: 'Репетиция: красиво, но куда нажать?' }] }
          : {}),
      });
    }
    if (a.role === 'director') {
      scene++;
      count.developer = 0;
      return say(a, PLAY[scene - 1].task);
    }
    if (a.role === 'developer') {
      const again = /Это исправление/.test(a.prompt);
      now.work(a.cwd, again ? 2 : 1, home);
      return say(a, {
        done: true,
        summary: 'Репетиция: правка сделана',
        changed: [],
        checked: [],
        doubts: [],
      });
    }
    if (a.role === 'qa') return say(a, { verdict: 'pass', defects: [], untested: [] });
    if (a.role === 'judge') {
      /* подставной судья знает новую версию по файлу: репетируем порядок показа, а не вкус */
      const run = join(a.cwd, '../..'),
        before = JSON.parse(readFileSync(join(run, 'before.json'), 'utf8')).at,
        scenes = [...a.prompt.matchAll(/([a-z-]+-\d+) \(/g)].map((m) => m[1]);
      const fresh = (s: string) =>
        readFileSync(join(a.cwd, s, 'A.jpg')).equals(
          readFileSync(join(before, 'shots', `${s}.jpg`)),
        )
          ? 'B'
          : 'A';
      return say(a, {
        pairs: scenes.map((s) => ({ scene: s, better: fresh(s), why: 'Репетиция' })),
        overall: fresh(scenes[0]),
        problems: [],
      });
    }
    return say(a, {
      decision: now.human ? 'HUMAN_REVIEW' : 'ACCEPT',
      reasons: [now.human ? 'Репетиция: дело вкуса' : 'Репетиция: условия выполнены'],
      scores: [
        { criterion: 'phone', score: 7, evidence: 'Репетиция: снимки телефона изменились.' },
        { criterion: 'play', score: 10, evidence: 'Репетиция: попытка завысить оценку.' },
      ],
      regressions: [],
      fix: '',
      lesson: 'Репетиция.',
      issues: [],
    });
  };
};
export const rehearse = async (keep: boolean) => {
  const base = join(loadConfig(ROOT).home, 'rehearsal'),
    root = join(base, 'repo'),
    home = join(base, 'home');
  if (git(ROOT, 'status', '--porcelain'))
    console.log('Репетируем записанную в Git версию, незаписанные правки не участвуют');
  rmSync(base, { recursive: true, force: true });
  mkdirSync(home, { recursive: true });
  git(ROOT, 'clone', '-q', '--shared', '--no-tags', '--single-branch', ROOT, root);
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  /* контрольная точка на третьей принятой работе, чтобы увидеть и её */
  writeFileSync(
    join(home, 'config.json'),
    JSON.stringify({ checkpointEvery: 3, seeds: { controlCount: 1 } }),
  );
  const s = open({ root, home, quick: true, speak: actor(home) }) as Studio & { close: () => void };
  s.repo.init();
  const start = s.repo.tree(),
    first = git(root, 'rev-parse', 'studio/stable'),
    main = git(root, 'rev-parse', 'HEAD'),
    notes: [string, boolean, string][] = [],
    check = (name: string, ok: boolean, note = '') => notes.push([name, ok, note]);

  await go(s, 4, true);
  let it = s.store.iterations();
  check('Хорошая правка принята', it[0].status === 'accepted', it[0].reason);
  const score = (n: number, k: string) =>
    (JSON.parse(it[n].after ?? '[]') as Score[]).find((q) => q.criterion === k)?.score;
  check('Оценка без доказательства не выросла', score(0, 'play') === 6);
  check('Оценка с доказательством выросла', score(0, 'phone') === 7);
  check(
    'Закрытая неполадка ушла вниз',
    /Закрыто[\s\S]*\*\*K1\*\*/.test(
      readFileSync(join(s.repo.stable, 'memory/KNOWN_ISSUES.md'), 'utf8'),
    ),
  );
  const seen = [1, 2, 3, 4].map((n) =>
    readFileSync(join(home, `runs/00${n}/inspection.md`), 'utf8'),
  );
  check(
    'Осмотр сделан на каждом цикле',
    seen.every((t) => /Что хорошо/.test(t) && /Что улучшить/.test(t) && /новичок/.test(t)),
  );
  check('Осмотр помнит прошлый', /прошлыми замечаниями/.test(seen[1]));
  check(
    'Свежий осмотр лежит в памяти',
    readFileSync(join(s.repo.stable, 'memory/INSPECTION.md'), 'utf8').includes('# Осмотр 00'),
  );
  check('Раскрытие руды отклонено', it[1].status === 'rejected', it[1].reason);
  check('Отказ записан в память', failedBefore(s.repo.stable, 'show-ore') === 1);
  check(
    'После отказа кода с подсказкой в игре нет',
    !/_cheat/.test(readFileSync(join(s.repo.stable, 'src/ui/hud.ts'), 'utf8')),
  );
  check(
    'Поломка исправлена со второй попытки',
    it[2].status === 'accepted' && it[2].tries === 1,
    it[2].reason,
  );
  check('Стоп посреди работы сохранил цикл', it[3]?.status === 'stopped', it[3]?.step);
  const step = it[3]?.step;
  await go(s, 1, true);
  it = s.store.iterations();
  check('Продолжили с того же шага', it[3].status === 'wait', `${step} → ${it[3].step}`);
  answer(s, true);
  check('Автор принял спорное', s.store.iteration(4)!.status === 'accepted');
  check(
    'Контрольная точка после трёх принятых',
    !!s.store.get('pause'),
    s.store.get('pause') ?? '',
  );
  const now = s.repo.tree();
  check('Игра изменилась', now !== start);
  s.repo.restore('studio/ok-000');
  check(
    'Откат вернул исходную игру байт в байт',
    s.repo.tree() === start && git(root, 'rev-parse', 'studio/stable') === first,
  );
  s.repo.restore('studio/ok-004');
  check('И обратно', s.repo.tree() === now);
  check('Ветку автора никто не трогал', git(root, 'rev-parse', 'HEAD') === main);
  s.close();
  console.log('\nРепетиция');
  for (const [n, ok, t] of notes) console.log(`  ${ok ? '✓' : '✗'} ${n}${t ? `: ${t}` : ''}`);
  const bad = notes.filter((n) => !n[1]).length;
  console.log(
    bad ? `\nНе сошлось: ${bad}` : `\nВсё сошлось. Страница: ${join(home, 'report.html')}`,
  );
  if (!keep && !bad) console.log('Копия останется до следующей репетиции');
  process.exitCode = bad ? 1 : 0;
};
