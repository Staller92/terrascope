/* ═══ СВОДКА МЕСТА ═══ всё, что игрок уже узнал об одном месте, в одной карточке: что рассмотрел глазами и что сказал
   здесь каждый купленный прибор. Правило автора: сводка наводит порядок в наблюдениях, а загадку не решает.
   Объяснения она называет, пока их остаётся хотя бы два. Осталось одно: говорит, что ответы сошлись, а на чём, решает игрок.
   Тихие ответы («заряда нет») она только показывает: взвесить их против громких должен человек */
import { place } from '../content/scale';
import { TOOLS } from '../content/tools';
import type { OreId, Reading, Session, ToolId } from '../core/types';
import { skin } from '../skins/skin';
import type { Row, Seen } from '../ui/look';
import { say } from '../ui/profile';
import { KIT } from './state';
import { answerAt } from './versions';

/* сколько разных приборов уже мерили это место: со второго сводка имеет смысл */
export const measured = (done: Reading[], x: number) =>
  new Set(done.filter((o) => Math.abs(o.x - x) <= o.half).map((o) => o.id)).size;
/* кто умеет отвечать сразу на все громкие ответы. null: громких ответов нет */
export const fits = (keys: string[], mineral: OreId): string[] | null => {
  const lists = keys
    .map((k) => skin().who[k])
    .filter(Boolean)
    .map((l) => l.map((c) => (c === 'ORE' ? mineral : c)));
  return lists.length ? lists[0].filter((c) => lists.every((l) => l.includes(c))) : null;
};
/* «Магнитка» в перечислении пишем с малой, а ERT и IP остаются как есть */
const small = (t: string) => (t === t.toUpperCase() ? t : t.toLowerCase());
const listed = (a: string[]) =>
  a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} и ${a[a.length - 1]}`;
export const summaryOf = (s: Session, done: Reading[], x: number, seen: string[]): Seen => {
  const name = (id: ToolId) => skin().name[id] ?? TOOLS[id].n,
    heard = KIT.map((id) => ({ id, key: answerAt(done, id, x) })),
    here = heard.filter((h) => h.key !== null),
    loud = here.filter((h) => skin().who[h.key!]),
    rest = heard.filter((h) => h.key === null).map((h) => small(name(h.id))),
    left = fits(
      loud.map((h) => h.key!),
      s.mineral,
    ),
    rows: Row[] = [
      ...(seen.length ? [['Глазами', seen.join(', ').toLowerCase()] as Row] : []),
      ...here.map((h): Row => {
        const v = say(done, h.id, x),
          text = h.id === 'soil' ? `${skin().probe[s.mineral]}${v[0] === '×' ? '' : ':'} ${v}` : v;
        return loud.includes(h) ? [name(h.id), text, 'own'] : [name(h.id), text];
      }),
      ...(rest.length && here.length ? [['Не мерили', rest.join(', '), 'off'] as Row] : []),
    ],
    w = skin().word,
    text = !here.length
      ? w.sumNone
      : !left
        ? w.sumQuiet
        : left.length > 1
          ? `${loud.length > 1 ? w.sumBoth : w.sumOne} ${listed(left.map((c) => skin().body[c]))}.`
          : left.length
            ? w.sumLast
            : w.sumClash;
  return { kind: w.sum, name: `${w.sumAt} ${place(x)}`, text, rows, plain: true };
};
