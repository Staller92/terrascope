/* ═══ ИГРА: ПРИЦЕЛ ═══ где стоит прицел, что под ним можно заказать и сама покупка замера.
   Прицел и наведение бесплатны: деньги тратит только buy */
import type { ToolId } from '../core/types';
import { buzz } from '../ui/buzz';
import { IN_SECTION } from '../ui/panel/layout';
import { scan } from '../ui/sound';
import { answerOf, seasoned } from './advice';
import type { Game } from './game';
import type { Cursor } from './state';
import { createSurvey } from './survey';

export const createAiming = (g: Game) => {
  const { stage, show, journal } = g;
  g.survey = createSurvey({
    show,
    session: () => g.session,
    tool: () => g.tool,
    at: () => g.aimed,
  });
  g.aim = g.survey.preview;
  g.within = (x: number, depth: number | null): Cursor => ({
    x: Math.min(g.session.W, Math.max(0, x)),
    depth: depth !== null && depth > 0 && depth < g.session.D ? depth : null,
  });
  /* прицел стоит там, где его оставили: увёл мышь или поднял палец, он не пропадает */
  g.point = (x: number, depth: number | null = null) => {
    g.aimed = g.within(x, depth);
    g.hud.peek(g.state());
    g.aim();
    stage.render();
  };
  g.trail = (at: Cursor | null) => {
    g.hover = at && (!g.aimed || Math.abs(at.x - g.aimed.x) > 6) ? at : null;
    g.hud.peek(g.state());
    stage.render();
  };
  g.buy = () => {
    const o = g.survey.order();
    if (!o || o.off || !g.aimed) return;
    const r = g.session.measure(g.tool as ToolId, g.aimed.x);
    if (!r) return;
    g.track('survey', {
      stage: g.task,
      ore: g.session.mineral,
      tool: r.id,
      n: g.session.readings.length,
      money: g.session.money,
    });
    g.hush = performance.now() + 450;
    scan(r.id);
    buzz(12, 'order');
    /* купленный ответ должен быть виден, даже если панель свёрнута */
    const lane = IN_SECTION.includes(r.id) ? 'section' : r.id;
    if (!g.lanes().some((l) => l.id === lane)) g.size = 'mid';
    const done = show.read(r);
    g.aim();
    g.draw();
    const here = g.session;
    void done.then(() => {
      /* контракт сменили посреди съёмки: её ответ больше не нужен */
      if (g.session !== here) return;
      /* прибор отработал и отложен: дальше снова осмотр, ответ остаётся на графике.
         Пока шла съёмка, игрок мог взять другой прибор: тогда его урок важнее */
      if (g.tool === r.id || (!g.tool && !g.hud.look.open)) {
        g.message = answerOf(r, seasoned(journal), g.session) ?? g.message;
        g.tool = null;
      }
      g.aim();
      g.draw();
    });
  };
  /* цель скважины и прицел одно и то же место: потянул цель, и вертикаль на графиках поехала с ней */
  g.follow = () => {
    const t = g.boring.goal;
    if (!t) return;
    g.hover = null;
    g.point(t.x, t.y - g.session.ground(t.x));
  };
};
