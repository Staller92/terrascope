/* решение о приёмке. Программа держит ворота, модель даёт мнение: красные ворота мнением не открыть */
import type { Config } from './config.ts';
import type { Gate } from './guard.ts';
import type { Review, Task } from './schemas.ts';

export interface Evidence {
  config: Config;
  task: Task;
  gates: Gate[];
  /* QA нашёл дефекты, которые мешают игроку */
  defects: { title: string; weight: string }[];
  judged: 'better' | 'worse' | 'same' | 'none';
  review: Review | null;
  /* какая это попытка, с единицы */
  attempt: number;
}
export interface Decision {
  what: 'ACCEPT' | 'REJECT' | 'RETRY' | 'HUMAN_REVIEW';
  reasons: string[];
}
export const decide = (e: Evidence): Decision => {
  const more = e.attempt < e.config.tries.task,
    again = (reasons: string[]): Decision => ({ what: more ? 'RETRY' : 'REJECT', reasons }),
    red = e.gates.filter((g) => !g.ok && !g.ask);
  if (red.length) return again(red.map((g) => `Не прошло «${g.name}»: ${g.note}`));
  const bad = e.defects.filter((d) => d.weight !== 'minor');
  if (bad.length) return again(bad.map((d) => `QA: ${d.title}`));
  if (e.judged === 'worse') return again(['Слепое сравнение выбрало прежнюю версию']);
  if (!e.review) return again(['Приёмка не дала ответа']);
  const r = e.review;
  if (r.decision === 'REJECT') return { what: 'REJECT', reasons: r.reasons };
  if (r.decision === 'RETRY') return again(r.reasons);
  if (r.decision === 'HUMAN_REVIEW') return { what: 'HUMAN_REVIEW', reasons: r.reasons };
  /* дальше приёмка согласна. Осталось проверить, не спрашивает ли это слова автора */
  const ask = [
    ...e.gates.filter((g) => !g.ok && g.ask).map((g) => `${g.name}: ${g.note}`),
    ...(e.config.approval === 'every' ? ['Включено подтверждение каждой правки'] : []),
    ...(r.regressions.length ? r.regressions.map((s) => `Приёмка видит ухудшение: ${s}`) : []),
    ...(e.task.scenes.length &&
    ['landscape', 'realism', 'style'].includes(e.task.criterion) &&
    e.judged !== 'better'
      ? ['Задача про вид, а слепое сравнение не увидело разницы в лучшую сторону']
      : []),
  ];
  return ask.length
    ? { what: 'HUMAN_REVIEW', reasons: ask }
    : { what: 'ACCEPT', reasons: r.reasons };
};
