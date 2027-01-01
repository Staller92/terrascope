/* ═══ ВЕРСИИ ═══ что может значить купленный ответ. Смотрит только на показание и никогда на недра:
   называет всех, кто умеет так отвечать, и чем их различить. Кто из них на самом деле, решает игрок */
import { layerOf } from '../core/tools';
import type { Reading, ToolId } from '../core/types';
import { ORDINARY, pick, profile, topElement } from '../ui/profile';

/* с какой силы ответ заметен */
const LOUD = { cur: 0.3, ip: 0.17, soil: 0.45, rad: 0.4, snd: 0.32 },
  ELEMENT = ['radU', 'radTh', 'radK'];
export interface Answer {
  /* ключ в `skin().version` */
  key: string;
  /* где в этой съёмке ответ сильнее всего. Нет, если всё тихо */
  x: number | null;
}
const peak = (o: Reading, size: (p: number[]) => number) =>
  profile(o).reduce((a, p) => (size(p) > size(a) ? p : a));

/* заметно ли показание в этом месте: по нему после задачи решаем, кто и правда подсказал */
export const loudAt = (o: Reading, x: number): boolean => {
  const near = (v: number) => Math.abs(v - x) < 90;
  if (o.id === 'snd')
    return (o.lines as { s: number; p: number[][]; tail?: boolean }[]).some(
      (l) => !layerOf(l) && !l.tail && l.s >= LOUD.snd && l.p.some((q) => near(q[0])),
    );
  const least =
    o.id === 'mag' || o.id === 'grav' ? ORDINARY[o.id] : LOUD[o.id as keyof typeof LOUD];
  return profile(o).some((p) => near(p[0]) && Math.max(...p.slice(1, 4).map(Math.abs)) >= least);
};

export const versionOf = (o: Reading): Answer => {
  const quiet: Answer = { key: `${o.id}0`, x: null };
  if (o.id === 'snd') {
    const arc = (o.lines as { s: number; p: number[][]; tail?: boolean }[])
      .filter((l) => !layerOf(l) && !l.tail && l.s >= LOUD.snd && l.p.length > 5)
      .sort((a, b) => b.s - a.s)[0];
    return arc ? { key: 'snd+', x: arc.p[arc.p.length >> 1][0] } : quiet;
  }
  if (o.id === 'rad') {
    const p = peak(o, (q) => Math.max(...q.slice(1))),
      top = topElement(p);
    if (p[top + 1] < LOUD.rad) return quiet;
    /* уран вместе с торием это почерк гранита */
    return { key: top === 0 && p[2] > 0.5 * p[1] ? 'radTh' : ELEMENT[top], x: p[0] };
  }
  const p = peak(o, (q) => Math.abs(q[1])),
    v = p[1],
    /* чуть заметная рябь ещё не находка */
    loud =
      o.id === 'mag' || o.id === 'grav'
        ? ORDINARY[o.id] * 1.6
        : (LOUD[o.id as 'cur' | 'ip' | 'soil'] ?? Infinity);
  if (Math.abs(v) < loud || ((o.id === 'ip' || o.id === 'soil') && v < 0)) return quiet;
  return { key: o.id + (v > 0 ? '+' : '-'), x: p[0] };
};

/* что прибор говорит именно в этом месте: ключ ответа, как у versionOf, или null, если тут не мерили.
   Смотрит только на купленные показания */
export const answerAt = (readings: Reading[], id: ToolId, x: number): string | null => {
  if (id === 'snd') {
    const here = readings.filter((o) => o.id === id && Math.abs(o.x - x) <= o.half);
    return !here.length ? null : here.some((o) => loudAt(o, x)) ? 'snd+' : 'snd0';
  }
  const q = pick(readings, id, x);
  if (!q) return null;
  if (id === 'rad') {
    const top = topElement(q);
    if (q[top + 1] < LOUD.rad) return 'rad0';
    return top === 0 && q[2] > 0.5 * q[1] ? 'radTh' : ELEMENT[top];
  }
  const v = q[1],
    loud =
      id === 'mag' || id === 'grav'
        ? ORDINARY[id] * 1.6
        : (LOUD[id as 'cur' | 'ip' | 'soil'] ?? Infinity);
  return Math.abs(v) < loud || ((id === 'ip' || id === 'soil') && v < 0)
    ? `${id}0`
    : id + (v > 0 ? '+' : '-');
};
