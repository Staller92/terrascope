/* ═══ СВОДКА МЕСТА ═══ всё, что игрок уже узнал об одном месте: что рассмотрел глазами и что сказал здесь каждый
   купленный прибор. Правило автора: сводка помогает думать, а не решает задачу.
   Поэтому она даёт гипотезы, а не вывод: всегда не меньше двух, словами «согласуется», а не «это».
   Под одним местом часто лежит несколько тел на разной глубине (по прогону, больше чем в половине мест):
   когда ERT и IP слышат разные глубины, сводка их не складывает и прямо говорит, что тел может быть два */
import { place } from '../content/scale';
import type { OreId, Reading, Session, ToolId } from '../core/types';
import { skin } from '../skins/skin';
import type { Digest, Idea } from '../ui/digest';
import { pick, say } from '../ui/profile';
import { KIT } from './state';
import { answerAt } from './versions';

/* дальше этого по глубине ответы ERT и IP считаем разными телами: 150 м */
const GAP = 60,
  MOST = 3;
/* сколько разных приборов уже мерили это место: со второго сводка имеет смысл */
export const measured = (done: Reading[], x: number) =>
  new Set(done.filter((o) => Math.abs(o.x - x) <= o.half).map((o) => o.id)).size;
/* ERT и IP оба что-то слышат, но на разной глубине */
export const apartAt = (done: Reading[], x: number) => {
  const c = pick(done, 'cur', x),
    p = pick(done, 'ip', x);
  return (
    !!c &&
    !!p &&
    answerAt(done, 'cur', x) !== 'cur0' &&
    answerAt(done, 'ip', x) === 'ip+' &&
    (c[2] > p[3] + GAP || p[2] > c[3] + GAP)
  );
};
/* гипотезы по громким ответам: кто сколько из них умеет объяснить. Порядок: сначала кто объясняет больше.
   Тихие ответы гипотезу не убирают, но и «согласуется с наблюдениями» о ней уже не скажешь:
   по прогону на настоящих недрах так уходит главная ошибка, когда крупинки и ток воды принимали за руду */
export const ideasOf = (keys: string[], mineral: OreId, apart: boolean): Idea[] => {
  const lists = keys
      .map((k) => skin().who[k])
      .filter(Boolean)
      .map((l) => l.map((c) => (c === 'ORE' ? mineral : c))),
    all = [...new Set(lists.flat())],
    hits = (c: string) => lists.filter((l) => l.includes(c)).length,
    against = (c: string) => keys.filter((k) => skin().not[k]?.includes(c)).length,
    /* «обычная порода» это отсутствие тела: согласием её не называем и ставим после настоящих тел */
    rank = (c: string) => hits(c) - 0.5 * against(c) - (c === 'rock' ? 0.25 : 0),
    w = skin().sum;
  return all
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, MOST)
    .map((id) => {
      const fit =
        hits(id) < 2 || id === 'rock'
          ? 'one'
          : !apart && hits(id) === lists.length && !against(id)
            ? 'all'
            : 'part';
      return {
        id,
        name: skin().body[id],
        shot: skin().shot[id],
        says: w[fit],
        short: w[`${fit}Short`],
      };
    });
};
export const summaryOf = (s: Session, done: Reading[], x: number, seen: string[]): Digest => {
  const w = skin().sum,
    heard = KIT.map((id) => ({ id, key: answerAt(done, id, x) })),
    here = heard.filter((h) => h.key !== null),
    loud = here.filter((h) => skin().who[h.key!]),
    apart = apartAt(done, x),
    ideas = ideasOf(
      here.map((h) => h.key!),
      s.mineral,
      apart,
    ),
    trait = (id: ToolId) => skin().trait[id];
  return {
    kind: w.kind,
    title: `${w.at} ${place(x)}`,
    eyes: seen.join(', '),
    loud: loud.map((h) => {
      const v = say(done, h.id, x);
      return {
        id: h.id,
        trait: trait(h.id),
        level: h.id === 'soil' ? `${skin().probe[s.mineral]} ${v}` : skin().level[h.key!],
        deep: h.id === 'cur' || h.id === 'ip' ? (v.split(', ')[1] ?? '') : '',
      };
    }),
    calm: here.filter((h) => !loud.includes(h)).map((h) => h.id),
    none: heard.filter((h) => h.key === null).map((h) => h.id),
    ideas,
    caution: !here.length
      ? w.empty
      : !ideas.length
        ? w.quiet
        : apart
          ? w.apart
          : loud.length > 1 && ideas.every((i) => i.says !== w.all)
            ? w.mixed
            : w.guess,
  };
};
