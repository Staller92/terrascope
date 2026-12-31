/* осмотр: разбор игры на каждом цикле. Что проверено, что хорошо, что мешает, что нужно дальше.
   Числа ставит программа, мнения критики, и у каждого мнения есть доказательство */
import { CRITERIA } from './config.ts';
import type { Measure } from './measure/index.ts';
import type { Critique, Score, Task } from './schemas.ts';

const pc = (v: number) => `${Math.round(v * 100)} %`,
  usd = (v: number) => `${v < 0 ? '−' : '+'}$${Math.abs(Math.round(v)).toLocaleString('ru')}`,
  cell = (s: string) => s.replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
export const WHO: Record<string, string> = {
  newcomer: 'новичок',
  design: 'геймдизайнер',
  art: 'арт-директор',
  geology: 'геолог',
  ux: 'UX',
};
export const ORE_NAMES: Record<string, string> = {
  iron: 'Железо',
  copper: 'Медь',
  oil: 'Нефть',
  gold: 'Золото',
  diamond: 'Алмазы',
  uranium: 'Уран',
};
const TOOL_NAMES: Record<string, string> = {
  mag: 'Магнитка',
  grav: 'Гравика',
  soil: 'Геохимия',
  rad: 'Радиометрия',
  cur: 'ERT',
  ip: 'IP',
  snd: 'Сейсмика',
};
const WEIGHT: Record<string, string> = { blocker: 'ломает игру', major: 'важное', minor: 'мелкое' };

/* польза прибора: насколько хуже геологу без него, и какой руде он нужнее всего */
export const worth = (m: Measure) => {
  const E = m.players.Expert;
  if (!E) return [];
  const each = E.n / Math.max(1, Object.keys(E.by).length),
    spread = (a: number, b: number, n: number) => 2 * Math.sqrt((a * (1 - a) + b * (1 - b)) / n);
  return Object.entries(TOOL_NAMES).flatMap(([id, name]) => {
    const no = m.players[`Expert без ${id}`];
    if (!no) return [];
    const all = E.win - no.win,
      by = Object.keys(E.by)
        .map((o) => ({
          ore: ORE_NAMES[o] ?? o,
          d: E.by[o].win - no.by[o].win,
          /* разница больше случайного разброса */
          sure: Math.abs(E.by[o].win - no.by[o].win) > spread(E.by[o].win, no.by[o].win, each),
        }))
        .sort((a, b) => b.d - a.d),
      helps = by.filter((q) => q.sure && q.d > 0),
      hurts = by.filter((q) => q.sure && q.d < 0),
      say = helps.length
        ? hurts.length
          ? 'одним помогает, другим мешает'
          : helps.length > 1
            ? 'нужен'
            : 'нужен одной руде'
        : hurts.length
          ? 'мешает'
          : 'пользы не видно';
    return [
      {
        id,
        name,
        all,
        ore: by[0].ore,
        best: by[0].d,
        worst: by[by.length - 1],
        helps,
        hurts,
        money: E.profit - no.profit,
        say,
      },
    ];
  });
};
export const inspectionText = (q: {
  id: string;
  day: string;
  m: Measure;
  critique: Record<string, Critique>;
  scores: Score[];
  total: number;
  task: Task | null;
}) => {
  const { m, critique: c } = q,
    all = Object.entries(c),
    ok = m.browser.scenarios.filter((s) => s.ok).length,
    bad = m.browser.scenarios.filter((s) => !s.ok),
    games = [...Object.values(m.players), ...Object.values(m.hidden)].reduce((n, p) => n + p.n, 0),
    fresh = m.browser.shots.filter((s) => s.control).length,
    who = (r: string) => WHO[r] ?? r,
    order = { blocker: 0, major: 1, minor: 2 };
  const L: string[] = [
    `# Осмотр ${q.id}`,
    '',
    `${q.day.replace(/\.$/, '')}. Общая оценка ${q.total} из 10.`,
    '',
  ];
  L.push(
    '## Что проверено',
    `Сценариев пройдено ${ok} из ${m.browser.scenarios.length}, партий роботов ${games}, снимков настоящей игры ${m.browser.shots.length}${fresh ? `, из них ${fresh} на картах, которых разработчик не видел` : ''}.`,
  );
  if (bad.length) L.push('', 'Не прошло:', ...bad.map((s) => `- ${s.name}: ${s.note}`));
  L.push(
    '',
    '## Что хорошо и должно остаться',
    ...all.flatMap(([r, k]) =>
      k.good.map((g) => `- **${cell(g.what)}** ${cell(g.evidence)} (${who(r)})`),
    ),
  );
  L.push(
    '',
    '## Что улучшить',
    '| Проблема | К чему приводит | Как исправить | Вес | Кто заметил |',
    '|---|---|---|---|---|',
    ...all
      .flatMap(([r, k]) => k.issues.map((i) => ({ r, i })))
      .sort((a, b) => order[a.i.weight] - order[b.i.weight])
      .map(
        ({ r, i }) =>
          `| **${cell(i.title)}**. ${cell(i.where)} | ${cell(i.leads)} | ${cell(i.fix)} | ${WEIGHT[i.weight]} | ${who(r)} |`,
      ),
  );
  const t = c.newcomer?.thoughts ?? [];
  if (t.length)
    L.push(
      '',
      '## Что думает новичок',
      ...t.map((x) => `- ${cell(x.shot)}: «${cell(x.thought).replace(/^«|»$/g, '')}»`),
    );
  const P = m.players,
    names = ['Expert', 'Explorer', 'Beginner', 'Random'].filter((n) => P[n]);
  if (names.length) {
    const title: Record<string, string> = {
      Expert: 'Думает',
      Explorer: 'Скупает всё',
      Beginner: 'Верит приметам',
      Random: 'Наугад',
    };
    L.push(
      '',
      '## Каждая руда как головоломка',
      'Доля решённых задач и средний итог в деньгах.',
      '',
      `| Руда | ${names.map((n) => title[n]).join(' | ')} |`,
      `|---|${names.map(() => '---:|').join('')}`,
      ...Object.keys(P.Expert.by).map(
        (o) =>
          `| ${ORE_NAMES[o] ?? o} | ${names.map((n) => `${pc(P[n].by[o].win)}, ${usd(P[n].by[o].profit)}`).join(' | ')} |`,
      ),
    );
  }
  const w = worth(m);
  if (w.length)
    L.push(
      '',
      '## Польза каждого прибора',
      'Сколько теряет вдумчивый игрок, если прибор отнять. Плюс значит, что без прибора стало лучше.',
      '',
      '| Прибор | Успех без него | Деньги без него | Кому помогает | Кому мешает | Вывод |',
      '|---|---:|---:|---|---|---|',
      ...w.map((x) => {
        const list = (l: { ore: string; d: number }[]) =>
          l.map((q) => `${q.ore.toLowerCase()} ${Math.abs(Math.round(q.d * 100))} п.`).join(', ') ||
          'никому заметно';
        return `| ${x.name} | ${x.all > 0 ? '−' : '+'}${Math.abs(Math.round(x.all * 100))} п. | ${usd(-x.money)} | ${list(x.helps)} | ${list(x.hurts)} | ${x.say} |`;
      }),
    );
  const pr = all.flatMap(([r, k]) => k.progress.map((x) => ({ r, x })));
  if (pr.length)
    L.push(
      '',
      '## Что стало с прошлыми замечаниями',
      ...pr.map(
        ({ x }) =>
          `- ${x.state === 'исправлено' ? '✓' : x.state === 'хуже' ? '✗' : '·'} ${cell(x.what)}: ${x.state}. ${cell(x.evidence)}`,
      ),
    );
  L.push(
    '',
    '## Оценки',
    '| Что | Балл | Доказательство |',
    '|---|---:|---|',
    ...q.scores.map((s) => `| ${CRITERIA[s.criterion]} | ${s.score} | ${cell(s.evidence)} |`),
  );
  if (q.task) {
    L.push('', '## Что делаем сейчас', `**${cell(q.task.title)}**. ${cell(q.task.why)}`);
    if (q.task.next?.length)
      L.push(
        '',
        '## Что потом',
        '| | Задача | Зачем |',
        '|---|---|---|',
        ...[...q.task.next]
          .sort((a, b) => a.rank.localeCompare(b.rank))
          .map((n) => `| ${n.rank} | ${cell(n.title)} | ${cell(n.why)} |`),
      );
  }
  /* номера ставим в конце: пустые разделы не оставляют дыр */
  let n = 0;
  return L.map((l) => (l.startsWith('## ') ? `## ${++n}. ${l.slice(3)}` : l)).join('\n') + '\n';
};
