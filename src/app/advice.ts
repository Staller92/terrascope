/* что игра говорит про прибор до и после замера. Новичку подробно, опытному геологу коротко */
import { place } from '../content/scale';
import type { Reading, ToolId } from '../core/types';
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
export const answerOf = (r: Reading, short: boolean): Say | null => {
  const a = versionOf(r),
    v = skin().version[a.key];
  if (!v) return null;
  const far = a.x !== null && Math.abs(a.x - r.x) > 70;
  return {
    text: `${v.so}.${far ? ` Сильнее всего у отметки ${place(a.x!)}.` : ''}`,
    tail: short ? '' : v.next,
  };
};
