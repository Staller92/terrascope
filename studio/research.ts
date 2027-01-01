/* исследователь: один вопрос, до восьми обращений к сети, запись в базу знаний */
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Studio } from './cycle.ts';
import { desk, readAll } from './desk.ts';
import { SCHEMAS } from './schemas.ts';
import { askRole } from './team.ts';

const LAT: Record<string, string> = Object.fromEntries(
  'а-a,б-b,в-v,г-g,д-d,е-e,ё-e,ж-zh,з-z,и-i,й-y,к-k,л-l,м-m,н-n,о-o,п-p,р-r,с-s,т-t,у-u,ф-f,х-h,ц-c,ч-ch,ш-sh,щ-sh,ъ-,ы-y,ь-,э-e,ю-yu,я-ya'
    .split(',')
    .map((q) => q.split('-') as [string, string]),
);
const slug = (s: string) =>
  [...s.toLowerCase()]
    .map((c) => LAT[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

export const research = async (s: Studio, topic: string) => {
  const base = join(s.repo.stable, 'research'),
    run = join(s.config.home, 'research'),
    d = desk(join(run, 'desk'));
  d.write('known.md', readAll(base)).copy(
    join(s.repo.stable, 'memory/GAME_DESIGN.md'),
    'GAME_DESIGN.md',
  );
  const a = await askRole<any>(
    {
      config: s.config,
      store: s.store,
      speak: s.speak,
      run,
      id: 0,
      stable: s.repo.stable,
      say: s.say,
    },
    {
      role: 'research',
      cwd: d.dir,
      schema: SCHEMAS.research,
      tools: ['Read', 'Grep', 'WebSearch', 'WebFetch'],
      allow: ['WebSearch', 'WebFetch'],
      prompt: `Вопрос: ${topic}\nСначала known.md. Верни до десяти находок и идеи для игры.`,
    },
  );
  if (!a) return 'Исследователь не ответил, запись не сделана';
  const day = new Date().toLocaleDateString('sv-SE'),
    name = `${day}-${slug(topic)}.md`,
    cell = (t: string) => t.replace(/\|/g, '/').replace(/\s+/g, ' ');
  writeFileSync(
    join(base, 'knowledge-base', name),
    [
      `# ${topic}`,
      '',
      `${day}. Перепроверить: ${a.data.recheck}`,
      '',
      ...a.data.findings.flatMap((f: any) => [
        `## [${f.name}](${f.url})`,
        `${f.kind}. ${f.solves}`,
        '',
        `- Как: ${f.how}`,
        `- Плюсы: ${f.pros}`,
        `- Минусы: ${f.cons}`,
        `- Нам: ${f.use}`,
        `- Трудность: ${f.effort}. Скорость: ${f.speed}`,
        `- Лицензия: ${cell(f.license)}`,
        '',
      ]),
      '## Идеи',
      ...a.data.ideas.map((t: string) => `- ${t}`),
      '',
    ].join('\n'),
  );
  s.repo.commit(s.repo.stable, `Исследование: ${topic}`);
  return `Записано в research/knowledge-base/${name}: находок ${a.data.findings.length}. Всего записей ${readdirSync(join(base, 'knowledge-base')).length}`;
};
