/* ═══ СМЕТА ═══ что игрок видит до бурения: глубина, цена, остаток и что лежит на пути. Про руду смета не знает ничего */
import { RELICS } from '../content/relics';
import { BASE } from '../content/rocks';
import { cash, digits, metres } from '../content/scale';
import type { BoreRoute, Point, Session } from '../core/types';
import type { Say } from '../ui/hud';

export const about = (v: number) => `≈ ${cash(v)}`;
/* что видно в стене прямо на пути трубы: это можно продать музею */
const finds = (s: Session, pts: number[][]) =>
  s.fossils.filter((f) => {
    const top = s.regional(f.k, f.x),
      y = top + (f.k === 5 ? BASE : s.regional(f.k + 1, f.x) - top) * f.f;
    return !f.gone && pts.some((p) => Math.abs(p[0] - f.x) <= f.half && Math.abs(p[1] - y) <= 12);
  });
/* цель рядом со старым стволом: второй раз там же искать нечего. Возвращает, до какой глубины там бурили */
const drilled = (s: Session, p: Point) => {
  const old = s.holes
    .flatMap((h) => [...(h.branches ?? []), h])
    .find((h) => h.pts.some((q: number[]) => Math.hypot(q[0] - p.x, q[1] - p.y) < 40));
  if (!old) return '';
  const end = old.pts[old.pts.length - 1];
  return digits(metres(end[1] - s.ground(end[0])));
};
export const estimate = (s: Session, route: BoreRoute, goal: Point): Say => {
  if (!route.ok) return 'Так круто труба не согнётся: отведи изгиб выше или ближе';
  const by = finds(s, route.pts),
    dep = metres(goal.y - s.ground(goal.x)),
    long = metres(route.len),
    extra = Math.round(long - dep),
    left = s.money - route.cost,
    been = drilled(s, goal);
  return {
    facts: [
      { n: 'Глубина', v: `${digits(dep)} м` },
      { n: 'Бурение', v: about(route.cost) },
      left < 0
        ? { n: 'Не хватает', v: about(-left), bad: true }
        : { n: 'Останется', v: about(left) },
    ],
    text: by.length
      ? `По пути: ${by.map((f) => `${RELICS[f.id].n.toLowerCase()} +${cash(RELICS[f.id].v)}`).join(', ')}`
      : '',
    tail: been
      ? `Здесь уже бурили до ${been} м: пусто`
      : left < 0
        ? 'Денег хватит не до конца'
        : extra > 25
          ? `Труба длиной ${digits(long)} м: изгиб добавил ${digits(extra)} м`
          : by.length
            ? ''
            : 'Потяни линию, если надо что-то обойти',
  };
};
