/* из чего складывается панель: сверху вниз, как на картинке автора art/refs/concept-section.jpg.
   Дорожка появляется вместе с первым снимком прибора. Чистый счёт, без экрана */
import type { ToolId } from '../../core/types';

export type LaneId = 'soil' | 'rad' | 'section' | 'axis' | 'mag' | 'grav';
export interface Lane {
  id: LaneId;
  top: number;
  height: number;
}
export const IN_SECTION: ToolId[] = ['cur', 'ip', 'snd'];
const TALL: Record<LaneId, number> = {
    soil: 24,
    rad: 27,
    section: 186,
    axis: 18,
    mag: 46,
    grav: 46,
  },
  LEAST: Record<LaneId, number> = { soil: 16, rad: 18, section: 78, axis: 18, mag: 24, grav: 24 };
const GAP = 5,
  BUTTONS = 150,
  SHARE = 0.5; /* окно без кнопок делим пополам: земля и показания */
/* низкое окно, телефон на боку: кнопки в один ряд, дорожки ещё тоньше.
   screen, wide и row те же, что в блоке низкого окна в hud.css. land: земля, задание и фраза над панелью.
   Разрез ниже 74 точек не делаем: метры справа налезут друг на друга */
export const LOW = { screen: 500, wide: 561, row: 61, land: 141, gap: 4 };
const SLIM: Record<LaneId, number> = {
  soil: 16,
  rad: 18,
  section: 74,
  axis: 18,
  mag: 20,
  grav: 20,
};

export const layout = (
  has: Set<ToolId>,
  screen: number,
  wide: number = LOW.wide,
): { lanes: Lane[]; height: number } => {
  const low = screen <= LOW.screen && wide >= LOW.wide,
    least = low ? SLIM : LEAST,
    gap = low ? LOW.gap : GAP,
    room = low ? screen - LOW.row - LOW.land : (screen - BUTTONS) * SHARE;
  const section = IN_SECTION.some((id) => has.has(id));
  const order = (['soil', 'rad', 'section', 'axis', 'mag', 'grav'] as LaneId[]).filter((id) =>
    id === 'section' ? section : id === 'axis' ? has.size > 0 : has.has(id),
  );
  /* без разреза метры стоят в самом низу */
  if (!section && order.includes('axis')) order.push(order.splice(order.indexOf('axis'), 1)[0]);
  const place = (k: number) => {
    let y = has.size ? 2 : 0;
    const lanes = order.map((id) => {
      const height = id === 'axis' ? TALL.axis : Math.max(least[id], Math.round(TALL[id] * k)),
        lane = { id, top: y, height };
      y += height + (id === 'section' ? 0 : gap);
      return lane;
    });
    return { lanes, height: y };
  };
  /* на низком окне дорожки тоньше, но не тоньше, чем можно прочитать */
  let k = Math.min(1.2, screen / 900),
    all = place(k);
  while (all.height > room && k > 0.3) all = place((k -= 0.05));
  return all;
};
