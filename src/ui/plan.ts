/* линия плана поверх земли: вышка, изгибы, цель. Тянешь ручку, линия гнётся. Правил не знает */
export interface PlanPoint {
  x: number;
  y: number;
}
export interface PlanView {
  /* линия в точках экрана */
  line: PlanPoint[];
  ok: boolean;
  rig: PlanPoint | null;
  aims: PlanPoint[];
  /* места, где из линии можно вытянуть новый изгиб */
  mids: PlanPoint[];
  label: string;
}
type Grip = { kind: 'rig' | 'aim' | 'mid'; i: number };
export const createPlan = (on: {
  drag: (g: Grip, px: number, py: number) => void;
  tap: (g: Grip) => void;
}) => {
  const NS = 'http://www.w3.org/2000/svg',
    root = document.createElement('div'),
    svg = document.createElementNS(NS, 'svg'),
    paths = ['glow', 'line'].map((c) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('class', c);
      svg.append(p);
      return p;
    }),
    label = document.createElement('b');
  root.className = 'plan';
  label.className = 'tag';
  root.append(svg, label);
  const grips: { el: HTMLElement; g: Grip }[] = [];
  let shape = '',
    held: Grip | null = null;
  const make = (g: Grip) => {
    const e = document.createElement('button');
    e.className = `grip ${g.kind}`;
    e.setAttribute(
      'aria-label',
      g.kind === 'rig' ? 'Вышка' : g.kind === 'mid' ? 'Согнуть линию' : 'Точка плана',
    );
    let from: PlanPoint | null = null,
      moved = false;
    e.onpointerdown = (q) => {
      q.preventDefault();
      e.setPointerCapture(q.pointerId);
      from = { x: q.clientX, y: q.clientY };
      moved = false;
      held = g;
    };
    e.onpointermove = (q) => {
      if (!from) return;
      if (!moved && Math.hypot(q.clientX - from.x, q.clientY - from.y) < 5) return;
      moved = true;
      on.drag(held!, q.clientX, q.clientY);
      /* из серединки вытянули настоящий изгиб: дальше тащим уже его */
      if (held!.kind === 'mid') held = { kind: 'aim', i: held!.i };
    };
    e.onpointerup = e.onpointercancel = () => {
      if (from && !moved) on.tap(g);
      from = null;
      held = null;
      shape = '';
    };
    return e;
  };
  return {
    root,
    draw(v: PlanView | null) {
      root.hidden = !v;
      if (!v) return;
      const d = v.line
        .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join('');
      for (const p of paths) p.setAttribute('d', d);
      root.classList.toggle('bad', !v.ok);
      const all: { g: Grip; at: PlanPoint }[] = [
        ...(v.rig ? [{ g: { kind: 'rig', i: 0 } as Grip, at: v.rig }] : []),
        ...v.mids.map((at, i) => ({ g: { kind: 'mid', i } as Grip, at })),
        ...v.aims.map((at, i) => ({ g: { kind: 'aim', i } as Grip, at })),
      ];
      /* пока тянут, ручки не пересоздаём: иначе палец потеряет свою */
      const next = all.map((q) => q.g.kind + q.g.i).join();
      if (next !== shape && !held) {
        shape = next;
        for (const q of grips) q.el.remove();
        grips.length = 0;
        for (const q of all) {
          const e = make(q.g);
          e.classList.toggle('goal', q.g.kind === 'aim' && q.g.i === v.aims.length - 1);
          grips.push({ el: e, g: q.g });
          root.append(e);
        }
      }
      for (const { el, g } of grips) {
        const live = held && el.matches(':active') ? held : g,
          at = all.find((q) => q.g.kind === live.kind && q.g.i === live.i)?.at;
        el.style.visibility = at ? '' : 'hidden';
        if (at) el.style.transform = `translate(${at.x}px, ${at.y}px)`;
      }
      const end = v.aims[v.aims.length - 1];
      label.textContent = v.label;
      if (!end) return;
      /* у правого края подпись встаёт слева от цели: справа стоят метки глубины */
      const back = end.x > innerWidth - 160 ? 52 + label.offsetWidth : 0;
      label.style.transform = `translate(${end.x - back}px, ${end.y}px)`;
    },
  };
};
