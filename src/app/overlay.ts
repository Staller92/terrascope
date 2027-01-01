/* каждый кадр: панель, прицел, подписи слоёв и глубины едут вместе с камерой. Решений не принимает */
import { BASE, ROCKS } from '../content/rocks';
import { place, say } from '../content/scale';
import type { Session } from '../core/types';
import { skin } from '../skins/skin';
import type { Spot } from '../ui/glints';
import type { createHud } from '../ui/hud';
import type { createPanel } from '../ui/panel';
import type { Lane } from '../ui/panel/layout';
import type { SightView } from '../ui/sight';
import type { Show } from '../view/show';
import { STILL, type Stage } from '../view/stage';
import type { createBoring } from './boring';
import type { Choice, Cursor } from './state';
import { measured } from './summary';

export const createOverlay = (d: {
  stage: Stage;
  show: Show;
  hud: ReturnType<typeof createHud>;
  panel: ReturnType<typeof createPanel>;
  boring: ReturnType<typeof createBoring>;
  lanes: () => Lane[];
  tool: () => Choice;
  /* что можно заказать там, где стоит прицел */
  order: () => SightView['order'];
  /* что ещё не рассматривали */
  spots: () => Spot[];
}) => {
  const { stage, show, hud, boring } = d;
  /* всё, что пробурено: и закрытые стволы, и тот, что идёт сейчас */
  const wells = (s: Session) => [
    ...s.holes.flatMap((h) => [...(h.branches ?? []), h]),
    ...(boring.bore ? [...boring.bore.branches, boring.bore] : []),
  ];
  const named = (c: number[] | null) =>
    (c ?? []).slice(1).map((top, i) => {
      const low = c![i + 2] ?? top + BASE;
      return { name: ROCKS[i + 1].n, y: stage.toScreen(0, (top + low) / 2).y };
    });
  const on = (s: Session, c: Cursor | null) => c && stage.toScreen(c.x, s.ground(c.x)),
    /* съёмки, которые уже закончили работу */
    done = (s: Session) => s.readings.filter((o) => show.part(o) >= 1);

  /* aim: где стоит прицел, hover: куда показывает мышь */
  return (s: Session, aim: Cursor | null, hover: Cursor | null) => {
    const span = stage.span(),
      x = stage.center(),
      /* пока камера внизу, разрез не приближается вместе с ней: по нему видно, где ты */
      whole = Math.min(s.W, Math.max(1200, stage.full())),
      footer = hud.footer.getBoundingClientRect().top,
      live = boring.live,
      tool = d.tool(),
      side = (px: number) => Math.min(s.W, Math.max(0, x - span / 2 + (px * span) / innerWidth));
    show.look(!live && s.state === 'play' ? aim : null, hover);
    if (s.readings.length)
      d.panel({
        readings: s.readings,
        lanes: d.lanes(),
        part: show.part,
        hidden: show.hidden,
        active: tool === 'drill' ? null : tool,
        faults: s.cracks,
        left:
          boring.home !== null
            ? Math.min(s.W - whole, Math.max(0, boring.home - whole / 2))
            : x - span / 2,
        span: boring.home !== null ? whole : span,
        width: s.W,
        cursor: live ? boring.bore && { x: boring.bore.tip.x, depth: null } : (hover ?? aim),
        aim: false,
        live,
        wells: wells(s),
        plan: boring.path(),
        ground: s.ground,
      });
    hud.glints.draw(!tool && !live && s.state === 'play' && !STILL ? d.spots() : []);
    const at = live ? null : aim,
      words = hud.message.getBoundingClientRect(),
      goal = boring.goal && stage.toScreen(boring.goal.x, boring.goal.y),
      mid = innerWidth / 2,
      /* цель скважины оказалась под сметой: плашка отходит на другую половину экрана */
      covered =
        !!goal &&
        goal.y > footer - words.height - 70 &&
        Math.abs(goal.x - mid) < words.width / 2 + 120;
    hud.message.dataset.away = !covered ? '' : goal!.x < mid ? 'right' : 'left';
    hud.sight.draw({
      top: on(s, at),
      spot: at && at.depth !== null ? stage.toScreen(at.x, s.ground(at.x) + at.depth) : null,
      ghost: live ? null : on(s, hover),
      floor: footer,
      /* подпись с кнопкой не ложится на фразу внизу */
      limit: words.height > 4 && innerHeight > 500 ? words.top : footer - 28,
      deep: at && at.depth !== null ? say(at.depth) : '',
      place: at ? place(at.x) : '',
      tone: tool === 'drill' ? 'var(--main)' : tool ? skin().tone[tool] : '#fff',
      quiet: boring.phase === 'plan' && !!boring.path(),
      order: at && d.order(),
      brief:
        at && s.state === 'play' && tool !== 'drill' && measured(done(s), at.x) > 1
          ? skin().word.sumMore
          : '',
      depthY: (m) => stage.toScreen(0, s.ground(side(innerWidth)) + m).y,
      /* имена слоёв слева: по ним учатся читать разрез */
      layers: live || s.state !== 'play' ? [] : named(show.column(side(70))),
    });
  };
};
