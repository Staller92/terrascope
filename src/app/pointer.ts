/* ═══ ИГРА: УКАЗАТЕЛЬ ═══ нажатия и наведение по земле и по графикам, клавиши, смена размера окна */
import { buzz } from '../ui/buzz';
import { depthAt } from '../ui/panel';
import type { Game } from './game';
import { listen } from './input';
import { listenKeys } from './keys';
import { place } from '../content/scale';
import { HOLD, KNOWS, look, PICK } from './screen';

export const wirePointer = (g: Game) => {
  const { stage, canvas } = g;
  /* нажатие с земли и с графика ставит прицел. Денег оно не тратит никогда */
  const press = (x: number, depth: number | null, wall: boolean, touch = false) => {
    if (g.boring.live || performance.now() < g.hush) return;
    g.point(x, depth);
    if (g.session.state !== 'play') return;
    if (g.tool === 'drill') {
      if (depth !== null) g.boring.point(x, g.session.ground(x) + depth);
      return;
    }
    if (!g.tool) {
      /* осмотр: находка и след открывают карточку сразу. Порода под пальцем только называет себя в подписи прицела,
         её карточка ждёт долгого нажатия: иначе она всплывала бы на каждое касание. График просто читают */
      const seen =
        wall && depth !== null && (!touch || g.inspect.odd(x, depth))
          ? g.inspect.look(x, depth)
          : null;
      /* кто уже рассмотрел пару вещей, тому подсказка про осмотр не нужна: пусть видит землю */
      if (!wall && !g.told) {
        g.told = true;
        g.message = HOLD;
      } else if (seen || !wall || g.first() || g.inspect.count() >= KNOWS) g.message = '';
      else g.message = look();
      g.hud.look.show(seen, stage.toScreen(x, g.session.ground(g.within(x, 0).x) + (depth ?? 0)));
    }
    g.draw();
  };
  const under = (px: number, py: number) => {
    const p = stage.toWorld(px, py);
    return { x: p.x, depth: p.y - g.session.ground(Math.min(g.session.W, Math.max(0, p.x))) };
  };
  listen(canvas, stage, {
    hold: (v) => g.boring.boost(v),
    hover(at) {
      if (!at || g.boring.live || g.hud.walk.on) return g.trail(null);
      const p = under(at.x, at.y);
      canvas.style.cursor = g.tool ? 'crosshair' : g.inspect.odd(p.x, p.depth) ? 'help' : '';
      g.trail(g.within(p.x, p.depth));
    },
    /* дважды по долине: на прогулку. Дважды на прогулке: обратно */
    twice(px, py) {
      const on = g.hud.walk.on;
      if (!g.active) return false;
      if (!on && under(px, py).depth >= 0) return false;
      g.stroll(!on);
      return g.hud.walk.on !== on;
    },
    tap(px, py, touch) {
      /* нажали мимо доски или условий: они закрываются, прицел остаётся где был */
      if (g.board.open || g.brief.open) {
        g.board.close();
        return void g.brief.close();
      }
      const p = under(px, py);
      if (g.hud.walk.on) {
        /* на прогулке нажимается только то, что лежит на земле */
        const seen =
          p.depth < 25 && p.depth > -70 ? g.inspect.look(p.x, Math.min(p.depth, 20)) : null;
        /* контракта ещё нет: строки про «твою» руду ни к чему */
        if (seen && !g.active) seen.rows = seen.rows.filter((r) => !r[2]);
        g.hud.look.show(seen, { x: px, y: py });
        if (seen) g.aimed = g.within(p.x, 1);
        return stage.render();
      }
      press(p.x, p.depth, true, touch);
    },
    press(px, py) {
      if (g.tool || g.boring.phase !== 'off' || g.hud.walk.on) return;
      const p = under(px, py);
      buzz(8, 'ping');
      press(p.x, p.depth, true);
    },
    pan: () => g.hud.locator.wake(),
    /* за сам прицел можно взяться и тянуть */
    grab(px, py) {
      if (!g.aimed || g.boring.phase !== 'off' || g.hud.walk.on) return false;
      const s = stage.toScreen(g.aimed.x, g.session.ground(g.aimed.x) + (g.aimed.depth ?? 0));
      return Math.hypot(s.x - px, s.y - py) < 34;
    },
    carry(px, py) {
      const p = under(px, py);
      g.point(p.x, Math.max(1, p.depth));
    },
  });
  /* по панели тоже ведут курсор, а в разрезе ещё и целятся */
  const read = (e: PointerEvent) =>
    g.within(
      stage.toWorld(e.clientX, 0).x,
      depthAt(g.lanes(), e.offsetY) ?? g.aimed?.depth ?? null,
    );
  /* палец лёг на график и лежит или поехал вбок: над графиком все ответы в этом месте. Отпустил, и прицел там.
     Короткое касание просто ставит прицел. Мыши держать не нужно: ответы видны, пока она над графиком */
  const graph = g.hud.graph,
    LONG = 260;
  let down: { x: number; e: PointerEvent } | null = null,
    reading = false,
    timer = 0;
  const answers = (e: PointerEvent) => {
      g.trail(read(e));
      const at = g.hover ?? g.aimed;
      if (!at) return;
      g.hud.readout.show(
        place(at.x),
        g.state().layers.filter((l) => l.value && !l.none),
      );
    },
    begin = (e: PointerEvent) => {
      if (g.boring.live) return;
      reading = true;
      g.hud.look.show(null);
      buzz(8, 'ping');
      answers(e);
    },
    end = () => {
      clearTimeout(timer);
      down = null;
      reading = false;
      g.hud.readout.hide();
    };
  graph.onpointerdown = (e) => {
    down = { x: e.clientX, e };
    graph.setPointerCapture(e.pointerId);
    clearTimeout(timer);
    timer = window.setTimeout(() => down && begin(down.e), LONG);
  };
  graph.onpointermove = (e) => {
    if (down) {
      down.e = e;
      if (reading) answers(e);
      else if (Math.abs(e.clientX - down.x) > 8) {
        clearTimeout(timer);
        begin(e);
      }
    } else if (e.pointerType !== 'touch' && !g.boring.live) answers(e);
  };
  graph.onpointerleave = () => {
    if (down) return;
    g.hud.readout.hide();
    g.trail(null);
  };
  graph.onpointerup = (e) => {
    const p = read(e),
      was = reading;
    end();
    if (!was) return press(p.x, p.depth, false);
    g.told = true;
    g.trail(null);
    press(p.x, p.depth, false);
  };
  graph.onpointercancel = () => {
    end();
    g.trail(null);
  };
  listenKeys({
    back() {
      if (g.about.on) return g.about.show(false);
      if (g.brief.open) return g.brief.close();
      if (g.board.open) return g.board.close();
      if (g.hud.walk.on) return g.active && g.stroll(false);
      if (g.hud.look.open) return g.hud.look.show(null);
      if (g.boring.phase === 'plan') document.querySelector<HTMLElement>('#tools button')?.click();
      else if (g.boring.phase === 'off' && g.tool) {
        g.tool = null;
        g.message = PICK;
        g.aim();
        g.draw();
      }
    },
    reading: () => g.about.on || g.brief.open || g.board.open || g.hello.on || g.hud.walk.on,
    main() {
      if (g.boring.phase === 'off') g.buy();
      return g.boring.phase === 'off';
    },
  });
  /* следим за холстом и за панелью: они меняют размер и без события resize */
  const watch = new ResizeObserver(() => {
    if (!g.session) return;
    g.fit();
    stage.render();
  });
  watch.observe(canvas);
  watch.observe(g.hud.footer);
};
