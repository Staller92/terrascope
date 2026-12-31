/* ═══ РАЗБОР ═══ после конца задачи: кто подсказал, где было, почему ошибся.
   Считается только по купленным съёмкам и уже открытому миру, до конца задачи сюда не заходят */
import { DEPTHS, type Deep } from '../content/depths';
import { TWINS } from '../content/hazards';
import { MATERIALS } from '../content/rocks';
import { cash, digits, metres } from '../content/scale';
import type { Hole, Session, ToolId, World } from '../core/types';

/* чувствует ли прибор это вещество вообще */
const FEELS: Record<string, (m: any) => boolean> = {
  mag: (m) => Math.abs(m.k) >= 600,
  grav: (m) => Math.abs(m.r) >= 0.4,
  cur: (m) => Math.abs(m.c) >= 0.6,
  ip: (m) => m.p >= 0.5,
  snd: (m) => m.s >= 0.6,
  rad: (m) => !!m.g,
};
const dry = (s: Session, x: number, y: number) => metres(y - s.ground(x));

/* приборы, которые стояли над целью и могли её расслышать */
export const helpers = (s: Session, w: World): ToolId[] => {
  const t = w.target,
    m = (MATERIALS as any)[t.type],
    deep = dry(s, t.x, t.y);
  const over = s.readings.filter((o) => {
    if (Math.abs(o.x - t.x) > o.half * 0.8) return false;
    if (o.id === 'soil') return w.dust.some((d: any) => d.v > 5 && Math.abs(d.x - t.x) < 150);
    if (!FEELS[o.id]?.(m)) return false;
    const reach = (DEPTHS as any)[o.id as Deep];
    return !reach || (deep >= reach[0] && deep <= reach[1]);
  });
  return [...new Set(over.map((o) => o.id))];
};
const sum = (list: string[]) =>
  list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} и ${list[list.length - 1]}`;

export const praise = (s: Session, w: World, h: Hole, name: (id: ToolId) => string): string[] => {
  const by = helpers(s, w).map(name),
    first = s.holes.length === 1 ? 'С первой скважины' : `Скважин: ${s.holes.length}`,
    more = Math.round((h.gain * (1 - h.acc)) / (1 + h.acc) / 10) * 10;
  return [
    first,
    by.length
      ? `Подсказали: ${sum(by)}`
      : s.readings.length
        ? 'Приборы здесь ничего не слышали: чистая удача'
        : 'Без приборов: чистая удача',
    h.acc >= 0.85
      ? 'Точно в середину'
      : `${h.acc < 0.4 ? 'Попал с краю' : 'Почти в середину'}. Точнее было бы +${cash(more)}`,
  ];
};
export const lesson = (s: Session, w: World, name: (id: ToolId) => string): string[] => {
  const t = w.target,
    last = s.holes[s.holes.length - 1],
    tip = last?.pts[last.pts.length - 1],
    off = tip ? Math.round(metres(Math.abs(t.x - tip[0])) / 50) * 50 : 0,
    twin = TWINS[s.mineral].find((q) =>
      s.holes.some((h) => h.duds?.includes(q.t) || h.end === q.t),
    ),
    by = helpers(s, w).map(name);
  return [
    `Глубина ${digits(Math.round(dry(s, t.x, t.y) / 50) * 50)} м${off ? `, ${digits(off)} м ${t.x < tip![0] ? 'левее' : 'правее'} последней скважины` : ', прямо под скважиной'}`,
    twin
      ? twin.why
      : by.length
        ? `Могли подсказать: ${sum(by)}`
        : 'Подходящего прибора над этим местом не было',
  ];
};
