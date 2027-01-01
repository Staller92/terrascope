/* что игра говорит про прибор до и после замера. Новичку подробно, опытному геологу коротко */
import { DEPTHS, units } from '../content/depths';
import { place } from '../content/scale';
import type { Reading, Session, ToolId } from '../core/types';
import { TOOLS } from '../content/tools';
import { rankOf, type Journal } from '../meta/journal';
import { skin } from '../skins/skin';
import type { Say } from '../ui/hud';
import { versionOf } from './versions';

/* с этого звания подсказки короче: признаки и приборы игрок уже связывает сам */
const SEASONED = 2;
export const seasoned = (j: Journal) => rankOf(j.xp).level >= SEASONED;
const lower = (t: string) => (t[1] === t[1]?.toUpperCase() ? t : t[0].toLowerCase() + t.slice(1));

export const lessonOf = (id: ToolId, short: boolean): Say => {
  const l = skin().lesson[id],
    name = skin().name[id] ?? TOOLS[id].n;
  if (!l) return name;
  return {
    head: `${name}. ${l.asks}`,
    text: `Смотри: ${lower(l.look)}.`,
    tail: short ? '' : `Обманет: ${lower(l.fools)}.`,
  };
};
/* что обнаружено, кто так отвечает и чем это уточнить. Кто из них настоящий, игра не говорит */
/* ответ всё ещё растёт у самого края съёмки, а дальше этим прибором не мерили: вершина где-то там.
   ERT, IP и сейсмика у края слышат только верх, к ним это не относится */
const edge = (r: Reading, x: number, all: Reading[], width: number) => {
  if (r.id !== 'mag' && r.id !== 'grav' && r.id !== 'soil' && r.id !== 'rad') return 0;
  const a = r.pts[0][0],
    b = r.pts[r.pts.length - 1][0],
    side = x - a < (b - a) * 0.08 ? -1 : b - x < (b - a) * 0.08 ? 1 : 0,
    next = x + side * 60;
  const known = all.some(
    (o) => o.id === r.id && o.pts[0][0] < next && o.pts[o.pts.length - 1][0] > next,
  );
  return !side || known || next < 0 || next > width ? 0 : side;
};
/* разломы, которые пересекла эта съёмка. Сама трещина не находка: по ней поднимались и золото, и вода */
const rifts = (r: Reading, s: Session) => {
  const n = s.cracks.filter((c) =>
    [0, 0.5, 1].some(
      (k) => c.x + c.k * units(DEPTHS.map) * k > r.a && c.x + c.k * units(DEPTHS.map) * k < r.b,
    ),
  ).length;
  return n ? ` ${skin().word[n > 1 ? 'rifts' : 'rift']}.` : '';
};
export const answerOf = (r: Reading, short: boolean, s: Session): Say | null => {
  const a = versionOf(r),
    v = skin().version[a.key];
  if (!v) return null;
  const far = a.x !== null && Math.abs(a.x - r.x) > 70,
    grows = a.x !== null ? edge(r, a.x, s.readings, s.W) : 0,
    where = grows
      ? ` К ${grows < 0 ? 'левому' : 'правому'} краю ответ растёт: померь дальше.`
      : far
        ? ` Сильнее всего у отметки ${place(a.x!)}.`
        : '';
  return {
    text: `${v.so}.${where}${r.id === 'snd' ? rifts(r, s) : ''}`,
    /* «померь дальше» и «проверь соседнее место» одно и то же: хватит одного */
    tail: short || (grows && r.id === 'soil') ? '' : v.next,
  };
};
