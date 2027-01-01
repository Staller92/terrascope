/* из чего складывается пластина графиков. Она одна: сверху полоса кривых (магнитка и гравика вместе), под ней почва
   и радиометрия, ниже разрез с глубиной, в самом низу километры. Полосы стоят вплотную, у всех одна вертикаль.
   Строк с подписями внутри нет: имена и ответы живут в ряду значков над пластиной и под пальцем.
   Высоту выбирает игрок: убрана, обычная, раскрыта. Чистый счёт, без экрана */
import type { ToolId } from '../../core/types';

export type LaneId = 'soil' | 'rad' | 'section' | 'axis' | 'mag' | 'grav';
export interface Lane {
  id: LaneId;
  top: number;
  height: number;
}
/* low: графики убраны, остались значки. mid: земля главная. tall: всё место показаниям */
export type Size = 'low' | 'mid' | 'tall';
export const SIZES: Size[] = ['low', 'mid', 'tall'];
export interface Look {
  size?: Size;
  /* идёт бурение: земля важнее */
  live?: boolean;
  /* сколько точек внизу заняло всё, кроме пластины: значки и кнопки. Мерит экран */
  buttons?: number;
  /* панель тянут: она ровно такой высоты, какую показывает палец */
  free?: number | null;
}
export const IN_SECTION: ToolId[] = ['cur', 'ip', 'snd'];
/* телефон на боку. screen и wide те же, что в блоке низкого окна в hud.css */
export const LOW = { screen: 500, wide: 561 };
const PHONE = 660,
  BUTTONS = 150;
interface Plate {
  /* земле над графиками всегда остаётся столько */
  sky: number;
  /* какую часть окна берёт обычная и раскрытая пластина */
  mid: number;
  tall: number;
  soil: number;
  rad: number;
  axis: number;
  /* кривые и разрез тоньше этого не читаются */
  curves: number;
  section: number;
}
const DESK: Plate = {
    sky: 200,
    mid: 0.32,
    tall: 0.6,
    soil: 18,
    rad: 30,
    axis: 17,
    curves: 40,
    section: 90,
  },
  HAND: Plate = {
    sky: 200,
    mid: 0.29,
    tall: 0.62,
    soil: 16,
    rad: 18,
    axis: 16,
    curves: 34,
    section: 70,
  },
  SIDE: Plate = {
    sky: 100,
    mid: 0.4,
    tall: 0.5,
    soil: 14,
    rad: 15,
    axis: 14,
    curves: 26,
    section: 50,
  };
const plateOf = (screen: number, wide: number): Plate =>
  screen <= LOW.screen && wide >= LOW.wide
    ? SIDE
    : wide > PHONE
      ? DESK
      : screen < 700
        ? { ...HAND, sky: 170 }
        : HAND;

export const layout = (
  has: Set<ToolId>,
  screen: number,
  wide: number = LOW.wide,
  { size = 'mid', live = false, buttons = BUTTONS, free = null }: Look = {},
): { lanes: Lane[]; height: number } => {
  if (!has.size || (size === 'low' && free === null)) return { lanes: [], height: 0 };
  const p = plateOf(screen, wide),
    /* больше этого пластина не растёт никогда: иначе она вытолкнет кнопки за край */
    most = screen - buttons - p.sky,
    usual = Math.min(most, screen * p.mid * (live ? 0.9 : 1)),
    want = free ?? (size === 'tall' ? screen * p.tall * (live ? 0.9 : 1) : usual),
    /* ниже обычной высоты полосы не сжимаются: край просто наезжает на них сверху вниз */
    room = Math.max(usual, Math.min(most, want)),
    big = room > usual * 1.15,
    curves = (['mag', 'grav'] as const).filter((id) => has.has(id)),
    section = IN_SECTION.some((id) => has.has(id)),
    /* нет ни кривых, ни разреза: почве и радиометрии можно дать больше места */
    alone = !curves.length && !section ? 2 : big && most > room ? 1.3 : 1,
    soil = has.has('soil') ? Math.round(p.soil * alone) : 0,
    rad = has.has('rad') ? Math.round(p.rad * alone) : 0,
    left = Math.round(room) - soil - rad - p.axis,
    top = !curves.length
      ? 0
      : section
        ? Math.max(p.curves, Math.min(big ? 130 : 76, Math.round(room * 0.25)))
        : Math.max(p.curves, Math.min(big ? 190 : 84, left)),
    deep = section ? Math.max(p.section, left - top) : 0;
  const lanes: Lane[] = curves.map((id) => ({ id, top: 0, height: top }));
  let y = top;
  for (const [id, height] of [
    ['soil', soil],
    ['rad', rad],
    ['section', deep],
    ['axis', p.axis],
  ] as [LaneId, number][]) {
    if (height) lanes.push({ id, top: y, height });
    y += height;
  }
  return { lanes, height: free === null ? y : Math.max(0, Math.min(y, Math.round(free))) };
};
/* какая высота ближе к той, до которой игрок дотянул панель */
export const nearest = (heights: Record<Size, number>, want: number): Size =>
  SIZES.reduce((a, b) => (Math.abs(heights[b] - want) < Math.abs(heights[a] - want) ? b : a));
