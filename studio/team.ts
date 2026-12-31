/* команда: кому что положить на стол и о чём спросить. Каждая роль это отдельный разговор */
import { randomInt } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Answer, Ask, Speak } from './claude.ts';
import { stageOf, type Config, type Role } from './config.ts';
import { settle, type ShotDiff } from './compare.ts';
import {
  checksTable,
  critiqueText,
  desk,
  fileList,
  playersTable,
  scoresTable,
  taskText,
} from './desk.ts';
import type { Gate } from './guard.ts';
import type { Measure } from './measure/index.ts';
import { MISSING, SCENES } from './measure/scenes.ts';
import {
  SCHEMAS,
  type Critique,
  type Judgement,
  type Review,
  type Score,
  type Task,
} from './schemas.ts';
import type { Store } from './store.ts';

export class Blocked extends Error {}
export interface Room {
  config: Config;
  store: Store;
  speak: Speak;
  /* папка этого цикла */
  run: string;
  id: number;
  stable: string;
  say: (t: string) => void;
}
const LOOK = ['Read', 'Glob', 'Grep'];
/* спросить роль. Виновато окружение: останавливаемся. Виновата роль: вернём null */
export const askRole = async <T>(
  r: Room,
  a: Omit<Ask, 'deny' | 'allow' | 'tools'> & Partial<Pick<Ask, 'deny' | 'allow' | 'tools'>>,
): Promise<(Answer & { data: T }) | null> => {
  r.store.set('active', a.role);
  r.say(`${NAMES[a.role]} работает`);
  const q = await r.speak({ tools: LOOK, allow: [], deny: [], ...a });
  r.store.call({
    iteration: r.id,
    role: a.role,
    model: q.model,
    seconds: q.seconds,
    cost: q.cost,
    tokens: q.tokens,
    ok: +q.ok,
    note: q.error || q.session,
  });
  r.store.set('active', null);
  if (q.blocked) throw new Blocked(q.error);
  if (!q.ok) {
    r.say(`${NAMES[a.role]}: ${q.error}`);
    return null;
  }
  return q as Answer & { data: T };
};
export const NAMES: Record<Role, string> = {
  art: 'Арт-директор',
  design: 'Геймдизайнер',
  geology: 'Геолог',
  ux: 'UX',
  newcomer: 'Новичок',
  research: 'Исследователь',
  director: 'Директор',
  developer: 'Разработчик',
  qa: 'QA',
  judge: 'Слепой судья',
  reviewer: 'Приёмка',
};
/* какие оценки ставит каждый критик */
const JUDGES: Partial<Record<Role, string[]>> = {
  art: ['landscape', 'realism', 'style'],
  design: ['play', 'thrill'],
  geology: ['geology', 'science'],
  ux: ['phone'],
  newcomer: ['play'],
};
const memo = (r: Room, name: string) => join(r.stable, 'memory', name);

/* партия по порядку: так её увидел бы человек */
const STORY = [
  'valley',
  'aim',
  'gear-mag',
  'gear-snd',
  'panel',
  'plan',
  'bore',
  'found',
  'phone-panel',
];
export const critique = async (
  r: Room,
  role: Role,
  m: Measure,
  shots: string,
  last: string,
): Promise<Critique | null> => {
  const d = desk(join(r.run, 'desk', role)),
    near = (l: string[]) => (scene: string) =>
      SCENES.find((s) => s.id === scene)!.shows.some((k) => l.includes(k));
  if (role === 'newcomer') {
    /* новичку ни правил, ни документов: игра обязана объяснить себя сама */
    const seen = STORY.flatMap((id) =>
      m.browser.shots.filter((s) => s.scene === id && !s.control).slice(0, 1),
    );
    seen.forEach((s, i) => d.copy(join(shots, `${s.file}.jpg`), `shots/${i + 1}-${s.scene}.jpg`));
    d.write(
      'screen-text.md',
      seen.map((s, i) => `## ${i + 1}-${s.scene}\n${s.text ?? ''}`).join('\n\n'),
    );
  } else {
    d.copy(memo(r, 'REQUIREMENTS.md'), 'REQUIREMENTS.md').copy(
      memo(r, 'KNOWN_ISSUES.md'),
      'KNOWN_ISSUES.md',
    );
    d.write('checks.md', checksTable(m));
    if (last) d.write('past-inspection.md', last);
  }
  if (role === 'art') {
    d.copy(memo(r, 'ART_DIRECTION.md'), 'ART_DIRECTION.md').shots(
      shots,
      m,
      'shots',
      near(['landscape', 'realism', 'style']),
    );
    for (const f of [
      'approved.jpg',
      'concept-fleet.jpg',
      'concept-section.jpg',
      'concept-block.jpg',
    ])
      d.copy(join(r.stable, 'art/refs', f), `refs/${f}`);
  }
  if (role === 'design')
    d.copy(memo(r, 'GAME_DESIGN.md'), 'GAME_DESIGN.md')
      .copy(join(r.stable, 'docs/drilling.md'), 'drilling.md')
      .copy(join(r.stable, 'docs/instruments.md'), 'instruments.md')
      .copy(join(r.stable, 'src/core/config.ts'), 'numbers.ts')
      .copy(join(r.stable, 'src/content/tasks.ts'), 'tasks.ts')
      .write('players.md', playersTable(m))
      .shots(
        shots,
        m,
        'shots',
        (s, c) => !c && ['valley', 'panel', 'plan', 'bore', 'found'].includes(s),
      );
  if (role === 'geology')
    d.copy(memo(r, 'GEOLOGY_RULES.md'), 'GEOLOGY_RULES.md')
      .copy(join(r.stable, 'src/core/world.ts'), 'world.ts')
      .copy(join(r.stable, 'src/content/ores.ts'), 'ores.ts')
      .copy(join(r.stable, 'docs/instruments.md'), 'instruments.md')
      .shots(shots, m, 'shots', (s) => ['found', 'rocks', 'panel', 'gear-snd'].includes(s));
  if (role === 'ux')
    d.shots(
      shots,
      m,
      'shots',
      (s) => s.startsWith('phone') || ['valley', 'panel', 'plan', 'aim'].includes(s),
    );
  const a = await askRole<Critique>(r, {
    role,
    cwd: d.dir,
    schema: SCHEMAS.critique,
    prompt:
      role === 'newcomer'
        ? `Пройди партию по снимкам в shots/ по порядку. В thoughts запиши мысль у каждого снимка. Потом скажи, что хорошо (good) и что улучшить (issues, не больше шести), и поставь оценку play: насколько тебе самому хочется рассуждать и играть дальше. Поле progress оставь пустым.`
        : `Проведи осмотр нынешней версии игры. Файлы лежат в этой папке, снимки в shots/. Снимки с пометкой control сделаны на картах, которых разработчик не видел.
Сначала то, что хорошо и должно остаться (good), каждое с доказательством. Потом до шести проблем (issues), начиная с самой вредной для игрока: в leads напиши, к чему она приводит.
Поставь оценки только по этим меркам: ${JUDGES[role]!.join(', ')}.
${last ? 'Прошлый осмотр в past-inspection.md. В progress скажи про его замечания твоей части: исправлено, осталось или стало хуже. И посмотри туда, куда в прошлый раз не смотрели.' : 'Это первый осмотр, progress оставь пустым.'}
Неполадки из KNOWN_ISSUES.md уже известны: повторяй их, только если они самые важные.${role === 'art' ? ` Этого в игре пока нет, поэтому и снимков нет: ${MISSING.join(', ')}.` : ''}`,
  });
  return a?.data ?? null;
};

export const direct = async (
  r: Room,
  q: {
    m: Measure;
    shots: string;
    critique: Record<string, Critique>;
    scores: Score[];
    accepted: number;
    wishes: string[];
    past: string;
    refuse: string;
  },
): Promise<Task | null> => {
  const d = desk(join(r.run, 'desk/director')),
    stage = stageOf(r.config, q.accepted);
  for (const f of [
    'REQUIREMENTS',
    'ACCEPTANCE_CRITERIA',
    'GAME_DESIGN',
    'ART_DIRECTION',
    'GEOLOGY_RULES',
    'ARCHITECTURE',
    'KNOWN_ISSUES',
    'BACKLOG',
    'FAILED_APPROACHES',
    'CHANGELOG',
    'DECISIONS',
  ])
    d.copy(memo(r, `${f}.md`), `${f}.md`);
  for (const f of [
    'BEST_SOLUTIONS',
    'COMPETITOR_ANALYSIS',
    'ALGORITHM_REGISTRY',
    'EXPERIMENT_RESULTS',
    'REUSABLE_COMPONENTS',
    'FAILED_EXPERIMENTS',
    'INNOVATION_BACKLOG',
    'LICENSE_REGISTRY',
  ])
    d.copy(join(r.stable, 'research', `${f}.md`), `research/${f}.md`);
  d.write('critique.md', critiqueText(q.critique))
    .write('scores.md', scoresTable(q.scores))
    .write('checks.md', checksTable(q.m))
    .write('players.md', playersTable(q.m))
    .write('files.txt', fileList(r.stable))
    .write('scenes.md', SCENES.map((s) => `- ${s.id}: ${s.name}`).join('\n'))
    .write('past.md', q.past || 'Циклов ещё не было.')
    .shots(
      q.shots,
      q.m,
      'shots',
      (s, c) => !c && ['valley', 'found', 'panel', 'phone-panel'].includes(s),
    );
  const a = await askRole<Task>(r, {
    role: 'director',
    cwd: d.dir,
    schema: SCHEMAS.task,
    prompt: `Выбери одну задачу на этот цикл и напиши задание.
Принято циклов: ${q.accepted}. Этап: «${stage.name}» (${stage.about}).
${q.wishes.length ? `Слова автора, они важнее критики:\n${q.wishes.map((w, i) => `W${i + 1}. ${w}`).join('\n')}\nЗакрываешь пожелание, поставь его номер в closes.` : 'Новых пожеланий автора нет.'}
Начни с critique.md, KNOWN_ISSUES.md, FAILED_APPROACHES.md и past.md. Список файлов проекта в files.txt, имена сцен в scenes.md.
Защищено, в allow не ставить: ${r.config.protected.join(', ')}.${q.refuse ? `\n\nПрошлый ответ не принят: ${q.refuse}. Исправь это.` : ''}`,
  });
  return a?.data ?? null;
};

export const develop = async (
  r: Room,
  q: { dir: string; task: Task; way?: string; fix: string; begun?: boolean },
) =>
  askRole<{
    done: boolean;
    summary: string;
    changed: string[];
    checked: string[];
    doubts: string[];
  }>(r, {
    role: 'developer',
    cwd: q.dir,
    schema: SCHEMAS.work,
    tools: ['Read', 'Edit', 'Write', 'Bash', 'Glob', 'Grep'],
    allow: [
      ...q.task.allow.map((g) => `Edit(/${g})`),
      'Edit(/tests/**)',
      ...[
        'npm run check',
        'npm run types',
        'npm test',
        'npm run build',
        'npm run lab',
        'npm run world',
        'npx prettier --write',
        'python3 art/blender/',
      ].map((c) => `Bash(${c}${c.endsWith('/') ? '*' : ' *'})`),
    ],
    deny: r.config.protected.map((g) => `Edit(${g})`),
    prompt: `${taskText(q.task)}${q.way ? `\n## Твой путь\nЗадачу делают несколькими способами и сравнят. Твой способ: ${q.way}\n` : ''}${q.fix ? `\n## Это исправление\nРабота уже начата в этой папке. Не прошло:\n${q.fix}\nИсправь только это.\n` : q.begun ? '\nРабота в этой папке уже начата и прервана. Посмотри git diff и доведи до конца.\n' : ''}
Прочитай CLAUDE.md и начни.`,
  });

export const inspect = async (
  r: Room,
  q: {
    task: Task;
    patch: string;
    gates: Gate[];
    before: Measure;
    beforeDir: string;
    after: Measure;
    afterDir: string;
    shots: ShotDiff[];
    claim: string;
  },
) => {
  const d = desk(join(r.run, 'desk/qa')),
    moved = new Set(q.shots.filter((s) => s.share > r.config.limits.shotNoise).map((s) => s.scene));
  d.write('task.md', taskText(q.task))
    .write('change.patch', q.patch.slice(0, 200_000))
    .write('gates.md', gatesText(q.gates))
    .write('checks.md', checksTable(q.after))
    .write('players-before.md', playersTable(q.before))
    .write('players-after.md', playersTable(q.after))
    .copy(memo(r, 'REQUIREMENTS.md'), 'REQUIREMENTS.md')
    .shots(q.beforeDir, q.before, 'before', (s) => moved.has(s))
    .shots(
      q.afterDir,
      q.after,
      'after',
      (s) => moved.has(s) || ['phone', 'phone-panel'].includes(s),
    );
  const a = await askRole<{
    verdict: string;
    defects: { title: string; evidence: string; weight: string; repeat: string }[];
    untested: string[];
  }>(r, {
    role: 'qa',
    cwd: d.dir,
    schema: SCHEMAS.qa,
    prompt: `Проверь работу. Разработчик говорит: «${q.claim}». Проверь каждое условие приёмки из task.md по файлам этой папки.`,
  });
  return a?.data ?? null;
};

/* пары для слепого судьи: сперва то, что изменилось сильнее, и обязательно контрольные карты */
export const pickPairs = (shots: ShotDiff[], noise: number, max = 8) => {
  const moved = shots.filter((s) => s.share > noise).sort((a, b) => b.share - a.share),
    hidden = moved.filter((s) => s.control).slice(0, Math.ceil(max / 3));
  return [...hidden, ...moved.filter((s) => !hidden.includes(s))].slice(0, max);
};
export const judge = async (
  r: Room,
  q: { shots: ShotDiff[]; beforeDir: string; afterDir: string },
) => {
  const pairs = pickPairs(q.shots, r.config.limits.shotNoise);
  if (!pairs.length) return { overall: 'none' as const, pairs: [], problems: [] as string[] };
  const seen: Judgement[] = [];
  /* первый показ: новая версия B. Второй: A. Какой показ идёт первым, решает жребий */
  const order = randomInt(2) ? ['B', 'A'] : ['A', 'B'],
    got: Record<string, Judgement> = {};
  for (const fresh of order) {
    const d = desk(join(r.run, 'desk', `judge-${randomInt(1e6)}`));
    d.copy(memo(r, 'ART_DIRECTION.md'), 'ART_DIRECTION.md');
    for (const p of pairs) {
      const [a, b] = fresh === 'B' ? [q.beforeDir, q.afterDir] : [q.afterDir, q.beforeDir];
      d.copy(join(a, 'shots', `${p.id}.jpg`), `${p.id}/A.jpg`).copy(
        join(b, 'shots', `${p.id}.jpg`),
        `${p.id}/B.jpg`,
      );
    }
    const a = await askRole<Judgement>(r, {
      role: 'judge',
      cwd: d.dir,
      schema: SCHEMAS.judge,
      prompt: `Сравни пары. Папки: ${pairs.map((p) => `${p.id} (${p.name})`).join(', ')}. В поле scene пиши имя папки.`,
    });
    if (!a) return null;
    got[fresh] = a.data;
    seen.push(a.data);
  }
  const s = settle(got.B, got.A);
  return {
    ...s,
    problems: [
      ...got.B.problems.filter((p) => p.side === 'B'),
      ...got.A.problems.filter((p) => p.side === 'A'),
    ].map((p) => `${p.scene}: ${p.text}`),
  };
};
export const gatesText = (g: Gate[]) =>
  [
    '# Ворота',
    '',
    ...g.map((x) => `- ${x.name}: ${x.ok ? 'да' : x.ask ? 'ВОПРОС АВТОРУ' : 'НЕТ'}, ${x.note}`),
  ].join('\n');

export const review = async (
  r: Room,
  q: {
    task: Task;
    gates: Gate[];
    qa: any;
    judged: any;
    scores: Score[];
    before: Measure;
    after: Measure;
    afterDir: string;
    beforeDir: string;
    shots: ShotDiff[];
  },
) => {
  const d = desk(join(r.run, 'desk/reviewer')),
    moved = new Set(pickPairs(q.shots, r.config.limits.shotNoise, 5).map((s) => s.id));
  d.write('task.md', taskText(q.task))
    .write('gates.md', gatesText(q.gates))
    .write('qa.json', JSON.stringify(q.qa, null, 1))
    .write('judge.json', JSON.stringify(q.judged, null, 1))
    .write('scores.md', scoresTable(q.scores))
    .write('players-before.md', playersTable(q.before))
    .write('players-after.md', playersTable(q.after))
    .copy(memo(r, 'ACCEPTANCE_CRITERIA.md'), 'ACCEPTANCE_CRITERIA.md')
    .copy(memo(r, 'REQUIREMENTS.md'), 'REQUIREMENTS.md');
  for (const id of moved)
    d.copy(join(q.beforeDir, 'shots', `${id}.jpg`), `before/${id}.jpg`).copy(
      join(q.afterDir, 'shots', `${id}.jpg`),
      `after/${id}.jpg`,
    );
  const a = await askRole<Review>(r, {
    role: 'reviewer',
    cwd: d.dir,
    schema: SCHEMAS.review,
    prompt:
      'Прими решение по этой работе. Сначала ACCEPTANCE_CRITERIA.md, потом task.md и gates.md. В scores верни только те оценки, которые должны измениться, с доказательством.',
  });
  return a?.data ?? null;
};
export const saveJson = (path: string, v: unknown) =>
  writeFileSync(path, JSON.stringify(v, null, 1));
export const loadJson = <T>(path: string): T | null =>
  existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
