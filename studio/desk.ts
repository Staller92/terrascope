/* стол роли: папка, в которой лежит ровно то, что ей нужно знать. Дальше этой папки роль не видит */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { CRITERIA } from './config.ts';
import type { Measure } from './measure/index.ts';
import { worth } from './inspection.ts';
import type { Critique, Score, Task } from './schemas.ts';

export const desk = (dir: string) => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const d = {
    dir,
    copy(from: string, to: string) {
      if (!existsSync(from)) return d;
      mkdirSync(dirname(join(dir, to)), { recursive: true });
      cpSync(from, join(dir, to), { recursive: true, dereference: true });
      return d;
    },
    write(name: string, text: string) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
      return d;
    },
    /* снимки с понятными именами: по имени видно сцену и карту */
    shots(
      from: string,
      m: Measure,
      to = 'shots',
      pick: (scene: string, control: boolean) => boolean = () => true,
    ) {
      for (const s of m.browser.shots.filter((s) => pick(s.scene, s.control)))
        d.copy(join(from, `${s.file}.jpg`), `${to}/${s.id}${s.control ? '-control' : ''}.jpg`);
      return d;
    },
  };
  return d;
};
const pc = (v: number) => `${Math.round(v * 100)} %`;
export const playersTable = (m: Measure) =>
  [
    '# Виртуальные игроки',
    '',
    '| Игрок | карт | решил | с первой скважины | прибыль, $ | на приборы, $ | съёмок | скважин | промахов | поломок |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...(['players', 'hidden'] as const).flatMap((k) =>
      Object.entries(m[k])
        .filter(([n]) => !n.startsWith('Expert без'))
        .map(
          ([n, r]) =>
            `| ${n}${k === 'hidden' ? ' (контроль)' : ''} | ${r.n} | ${pc(r.win)} | ${pc(r.first)} | ${Math.round(r.profit)} | ${Math.round(r.spent)} | ${r.readings.toFixed(1)} | ${r.holes.toFixed(1)} | ${r.misses.toFixed(1)} | ${r.broke.toFixed(2)} |`,
        ),
    ),
    '',
    'По рудам, Expert: ' +
      Object.entries(m.players.Expert?.by ?? {})
        .map(([o, v]) => `${o} ${pc(v.win)}`)
        .join(', '),
    '',
    ...(worth(m).length
      ? [
          'Без прибора Expert решает хуже на столько пунктов:',
          ...worth(m).map(
            (w) =>
              `- ${w.name}: ${Math.round(w.all * 100)}, нужнее всего ${w.ore} (${Math.round(w.best * 100)}). Вывод: ${w.say}`,
          ),
          '',
        ]
      : []),
    'Рабочих дней в игре нет, поэтому их не считаем.',
  ].join('\n');
export const checksTable = (m: Measure) =>
  [
    '# Проверки программы',
    '',
    `- Типы, тесты, замки: ${m.check.ok ? 'да' : 'НЕТ'}, ${m.check.note}`,
    `- Сборка: ${m.build.ok ? 'да' : 'НЕТ'}, ${m.build.note}, ${m.build.mb} МБ`,
    ...m.browser.scenarios.map((s) => `- ${s.name}: ${s.ok ? 'да' : 'НЕТ'}, ${s.note}`),
    m.browser.speed
      ? `- Скорость: ${m.browser.speed.software ? 'без видеокарты, кадры не считаем' : `${m.browser.speed.fps} кадров/с`}, вызовов ${m.browser.speed.calls}, треугольников ${m.browser.speed.triangles}`
      : '- Скорость: не измерена',
  ].join('\n');
export const scoresTable = (s: Score[]) =>
  [
    '| Оценка | Балл | Доказательство |',
    '|---|---:|---|',
    ...s.map(
      (q) =>
        `| ${CRITERIA[q.criterion]} (${q.criterion}) | ${q.score} | ${q.evidence.replace(/\|/g, '/')} |`,
    ),
  ].join('\n');
export const critiqueText = (all: Record<string, Critique>) =>
  Object.entries(all)
    .map(([role, c]) =>
      [
        `## ${role}`,
        ...c.good.map((g) => `- ХОРОШО, СОХРАНИТЬ: ${g.what}. ${g.evidence}`),
        ...c.issues.map(
          (i) =>
            `- **${i.title}** (${i.weight}, ${i.criterion}). ${i.detail} Приводит к: ${i.leads}. Где: ${i.where}. Доказательство: ${i.evidence}. Исправить: ${i.fix}`,
        ),
      ].join('\n'),
    )
    .join('\n\n');
export const taskText = (t: Task) => {
  const list = (name: string, l: string[] = []) =>
    l.length ? `\n## ${name}\n${l.map((s) => `- ${s}`).join('\n')}\n` : '';
  return `# ${t.title}

Подход: \`${t.approach}\`. Оценка, ради которой делаем: ${CRITERIA[t.criterion]}.

## Проблема
${t.problem}

## Доказательство
${t.evidence}

## Что должно получиться
${t.goal}
${t.visual ? `\n## Что будет видно\n${t.visual}\n` : ''}${list('Можно менять', t.allow)}${list('Можно удалить', t.remove)}${list('Сохранить', t.keep)}${list('Ограничения', t.limits)}${list('Условия приёмки', t.accept)}${list('Проверки', t.tests)}
## Какие кадры изменятся
${t.scenes.length ? t.scenes.join(', ') : 'никакие: картинка должна остаться прежней'}

Баланс ${t.balance ? 'менять можно' : 'не меняется'}.
`;
};
/* что есть в проекте: директор выбирает файлы по этому списку, а не по памяти */
export const fileList = (dir: string) => {
  const out: string[] = [];
  const walk = (at: string) => {
    for (const f of readdirSync(join(dir, at), { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const p = at ? `${at}/${f.name}` : f.name;
      if (f.isDirectory()) walk(p);
      else if (/\.(ts|css|html|py|json)$/.test(f.name))
        out.push(`${p} ${readFileSync(join(dir, p), 'utf8').split('\n').length} строк`);
      else out.push(`${p} ${Math.round(statSync(join(dir, p)).size / 1024)} КБ`);
    }
  };
  for (const top of ['src', 'art/blender', 'public', 'tests'])
    if (existsSync(join(dir, top))) walk(top);
  return out.join('\n');
};
/* вся база исследований одним текстом: чтобы не искать найденное */
export const readAll = (dir: string): string =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((f) =>
      f.isDirectory()
        ? [readAll(join(dir, f.name))]
        : f.name.endsWith('.md')
          ? [`<!-- ${f.name} -->\n${readFileSync(join(dir, f.name), 'utf8')}`]
          : [],
    )
    .join('\n\n');
