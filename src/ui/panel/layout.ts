/* из чего складывается панель: сверху вниз, как на картинке автора art/refs/concept-section.jpg.
   Дорожка появляется вместе с первым снимком прибора. Подписи стоят своей строкой над дорожкой и на данные не ложатся.
   Высоту панели выбирает игрок: свёрнута, обычная, раскрыта. Чистый счёт, без экрана */
import type { ToolId } from '../../core/types';

export type LaneId = 'soil' | 'rad' | 'section' | 'axis' | 'mag' | 'grav';
export interface Lane {
  id: LaneId;
  top: number;
  height: number;
  /* только у разреза */
  legend?: Legend;
}
/* строка подписей: на какой высоте и чьи */
export interface Tags {
  top: number;
  ids: ToolId[];
}
/* low: почти весь экран занимает мир, mid: мир и показания, tall: всё место показаниям */
export type Size = 'low' | 'mid' | 'tall';
export const SIZES: Size[] = ['low', 'mid', 'tall'];
export interface Look {
  size?: Size;
  /* идёт бурение: земля важнее, графики в узкой полосе */
  live?: boolean;
  /* сколько точек внизу заняли кнопки. Мерит экран: на телефоне их два ряда, при бурении один */
  buttons?: number;
}
export const IN_SECTION: ToolId[] = ['cur', 'ip', 'snd'];
const TALL: Record<LaneId, number> = {
    soil: 24,
    rad: 30,
    section: 186,
    axis: 18,
    mag: 46,
    grav: 46,
  },
  LEAST: Record<LaneId, number> = { soil: 16, rad: 24, section: 78, axis: 18, mag: 24, grav: 24 };
const GAP = 5,
  BUTTONS = 150,
  SHARE = 0.5 /* окно без кнопок делим пополам: земля и показания */,
  DRILL = 0.36 /* на спуске земле нужно больше */,
  SKYLINE = 200; /* земле всегда остаётся столько: прицел, вышка и фраза видны */
/* короткий телефон прямо: две кривые делят строку подписей, промежутки тоньше, иначе кнопки не поместятся */
const SHORT = { screen: 700, gap: 3, sky: 176 };
const SMALL: Partial<Record<LaneId, number>> = {
  soil: 14,
  rad: 21,
  section: 72,
  mag: 22,
  grav: 22,
};
const short = (screen: number, wide: number) => screen < SHORT.screen && wide <= 480;
const squat = (screen: number, wide: number) => screen <= LOW.screen && wide >= LOW.wide;
/* у кривых в подписи остаётся только число: на слова нет места, их говорит фраза */
export const terse = (screen: number, wide: number) => short(screen, wide) || squat(screen, wide);
/* строка подписей. Рядом две кривые подписывать можно только на широком экране: ответы длинные */
export const TAG = { row: 19, wide: 760, pair: 340, low: 16 };
/* раскрытая панель отдаёт место разрезу и кривым, а не кружкам и полоскам */
const MOST: Partial<Record<LaneId, number>> = { soil: 1.2, rad: 1.3, mag: 2, grav: 2 };
/* низкое окно, телефон на боку: кнопки в один ряд, дорожки ещё тоньше.
   screen, wide и row те же, что в блоке низкого окна в hud.css. land: земля, задание и фраза над панелью.
   Разрез ниже 66 точек не делаем: метры справа налезут друг на друга */
export const LOW = { screen: 500, wide: 561, row: 61, land: 124, sky: 110, gap: 3 };
const SLIM: Record<LaneId, number> = {
  soil: 14,
  rad: 21,
  section: 66,
  axis: 16,
  mag: 19,
  grav: 19,
};

/* легенда разреза. На телефоне прямо два самых длинных ответа рядом не помещаются, поэтому у каждого
   прибора своя строка. Счёт не смотрит на слова: иначе панель прыгала бы под пальцем.
   lap: сколько верхних точек разреза можно накрыть, выше 125 м там не слышит ни один прибор.
   edge: пустая полоска над дорожкой, её легенда тоже занимает */
export const NARROW = { wide: 480, row: 18, lap: 6, edge: 2 };
export interface Legend {
  /* строками, а не в ряд */
  stack: boolean;
  rows: number;
  row: number;
  /* на сколько легенда поднята над верхом разреза и на сколько ради неё выросла панель */
  up: number;
  add: number;
}
export const legend = (has: Set<ToolId>, wide: number): Legend => {
  const stack = wide <= NARROW.wide,
    rows = stack ? IN_SECTION.filter((id) => has.has(id)).length : 1;
  /* один ответ и так влезает целиком: всё как было. Строка сейсмики сходит с верхней линии эха */
  if (!stack || (rows < 2 && !has.has('snd'))) return { stack, rows, row: 22, up: 0, add: 0 };
  const up = rows * NARROW.row - NARROW.lap;
  return { stack, rows, row: NARROW.row, up, add: up - NARROW.edge };
};

/* свёрнутая панель: кривые одна поверх другой в одной полосе, как на рисунке автора */
const strip = (has: Set<ToolId>, low: boolean): { lanes: Lane[]; tags: Tags[]; height: number } => {
  const of = (['mag,grav', 'soil,rad'] as const)
    .map((q) => (q.split(',') as LaneId[]).filter((id) => has.has(id as ToolId)))
    .find((q) => q.length);
  if (!has.size) return { lanes: [], tags: [], height: 0 };
  if (!of) {
    const height = low ? 62 : 84;
    return { lanes: [{ id: 'section', top: 2, height }], tags: [], height: height + 4 };
  }
  const curves = of[0] === 'mag' || of[0] === 'grav',
    first = 2 + (low ? TAG.low : TAG.row);
  let y = first;
  const lanes = of.map((id): Lane => {
    const height = curves ? (low ? 30 : 46) : SLIM[id],
      lane = { id, top: curves ? first : y, height };
    y += height + 3;
    return lane;
  });
  const last = lanes[lanes.length - 1];
  return {
    lanes,
    tags: [{ top: 2, ids: of as ToolId[] }],
    height: last.top + last.height + 4,
  };
};

export const layout = (
  has: Set<ToolId>,
  screen: number,
  wide: number = LOW.wide,
  { size = 'mid', live = false, buttons }: Look = {},
): { lanes: Lane[]; tags: Tags[]; height: number } => {
  const low = squat(screen, wide),
    tight = short(screen, wide);
  if (size === 'low') return strip(has, low);
  const least = low ? SLIM : tight ? { ...LEAST, ...SMALL } : LEAST,
    gap = low ? LOW.gap : tight ? SHORT.gap : GAP,
    /* больше этого панель не растёт никогда: иначе она вытолкнет кнопки за край */
    most =
      screen -
      (buttons ?? (low ? LOW.row : BUTTONS)) -
      (low ? LOW.sky : tight ? SHORT.sky : SKYLINE) -
      legend(has, wide).add,
    room =
      size === 'tall'
        ? most
        : Math.min(
            most,
            low ? screen - LOW.row - LOW.land : (screen - BUTTONS) * (live ? DRILL : SHARE),
          );
  const section = IN_SECTION.some((id) => has.has(id));
  const order = (['soil', 'rad', 'section', 'axis', 'mag', 'grav'] as LaneId[]).filter((id) =>
    id === 'section' ? section : id === 'axis' ? has.size > 0 : has.has(id),
  );
  /* без разреза метры стоят в самом низу */
  if (!section && order.includes('axis')) order.push(order.splice(order.indexOf('axis'), 1)[0]);
  /* с кем дорожка делит строку подписей */
  const mate = (id: LaneId): LaneId[] => {
    const pair = (id === 'soil' || id === 'rad' ? ['soil', 'rad'] : ['mag', 'grav']) as LaneId[],
      both = wide >= (pair[0] === 'soil' || tight ? TAG.pair : TAG.wide);
    return both ? pair.filter((q) => order.includes(q)) : [id];
  };
  const place = (k: number) => {
    let y = has.size ? 2 : 0;
    const tags: Tags[] = [];
    /* телефон на боку: все узкие дорожки подписаны одной строкой сверху, разрез своей */
    if (low && !live) {
      const ids = order.filter((id) => id !== 'section' && id !== 'axis') as ToolId[];
      if (ids.length) {
        tags.push({ top: y, ids });
        y += TAG.low;
      }
    }
    const lanes = order.map((id): Lane => {
      const own = id !== 'section' && id !== 'axis';
      if (low) {
        const ids =
          id === 'section' ? IN_SECTION.filter((q) => has.has(q)) : live && own ? [id] : [];
        if (ids.length) {
          tags.push({ top: y, ids: ids as ToolId[] });
          if (id === 'section') y += TAG.low;
        }
      } else if (own && mate(id)[0] === id) {
        tags.push({ top: y, ids: mate(id) as ToolId[] });
        y += TAG.row;
      }
      const height =
          id === 'axis'
            ? least.axis
            : Math.max(least[id], Math.round(TALL[id] * Math.min(k, MOST[id] ?? 9))),
        lane = { id, top: y, height };
      y += height + (id === 'section' ? 0 : gap);
      return lane;
    });
    return { lanes, tags, height: y };
  };
  /* на низком окне дорожки тоньше, но не тоньше, чем можно прочитать */
  let k = size === 'tall' ? 4 : Math.min(1.2, screen / 900),
    all = place(k);
  while (all.height > room && k > 0.3) all = place((k -= 0.05));
  /* строки легенды добавляем после подгонки: панель растёт вверх, а разрез не сжимается */
  const at = order.indexOf('section');
  if (at >= 0) {
    const rows = (all.lanes[at].legend = legend(has, wide)),
      from = all.lanes[at].top;
    for (const l of all.lanes.slice(at)) l.top += rows.add;
    for (const t of all.tags) if (t.top >= from) t.top += rows.add;
    all.height += rows.add;
  }
  return all;
};
/* какая высота ближе к той, до которой игрок дотянул панель */
export const nearest = (heights: Record<Size, number>, want: number): Size =>
  SIZES.reduce((a, b) => (Math.abs(heights[b] - want) < Math.abs(heights[a] - want) ? b : a));
