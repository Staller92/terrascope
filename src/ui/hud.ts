/* надписи и кнопки. Ничего не знает о правилах: получает готовые строки, отдаёт выбор */
import type { ToolId } from '../core/types';
import { skin } from '../skins/skin';

export type Pick = ToolId | 'drill' | 'next';
export interface HudState {
  title: string;
  hint: string;
  money: string;
  message: string;
  graph: boolean;
  layers: { id: ToolId; name: string; value: string; on: boolean; active: boolean }[];
  /* приборы стоят по роли: где искать, что искать, на какой глубине */
  groups: {
    title: string;
    tools: { id: Pick; name: string; price: string; pressed: boolean; disabled: boolean }[];
  }[];
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
};
const icon = (name: string) => {
  const e = el('i');
  e.innerHTML = skin().icon[name] ?? '';
  return e;
};

export const createHud = (
  root: HTMLElement,
  on: { pick: (id: Pick) => void; layer: (id: ToolId) => void; sound: () => boolean },
) => {
  const head = el('header'),
    left = el('div'),
    title = el('b'),
    hint = el('p'),
    right = el('div', 'purse'),
    money = el('b'),
    sound = el('button', 'round');
  const message = el('p', 'say'),
    foot = el('footer'),
    layers = el('div', 'layers'),
    graph = el('canvas'),
    tools = el('div'),
    cursor = el('div', 'cursor'),
    scale = el('div', 'scale');
  tools.id = 'tools';
  graph.id = 'graph';
  graph.setAttribute('aria-label', 'Общий график показаний');
  message.setAttribute('role', 'status');
  const speaker = (mute: boolean) => {
    sound.innerHTML = skin().icon[mute ? 'off' : 'on'];
    sound.setAttribute('aria-label', mute ? 'Включить звук' : 'Выключить звук');
  };
  sound.onclick = () => speaker(on.sound());
  speaker(false);
  left.append(title, hint);
  right.append(money, sound);
  head.append(left, right);
  foot.append(layers, graph, tools);
  root.replaceChildren(head, scale, cursor, message, foot);
  const marks = [200, 400, 600, 800].map((d) => {
    const m = el('span', '', `${d} м`);
    m.dataset.d = String(d);
    scale.append(m);
    return m;
  });

  let shape = '';
  const chips = new Map<ToolId, { button: HTMLElement; value: HTMLElement }>();
  const draw = (s: HudState) => {
    title.textContent = s.title;
    hint.textContent = s.hint;
    money.textContent = s.money;
    message.textContent = s.message;
    foot.classList.toggle('open', s.graph);
    /* слои не пересоздаём на каждое движение курсора: иначе по ним не попасть */
    const next = s.layers.map((l) => l.id).join();
    if (next !== shape) {
      shape = next;
      chips.clear();
      layers.replaceChildren(
        ...s.layers.map((l) => {
          const button = el('button', 'chip'),
            value = el('em');
          button.style.setProperty('--tone', skin().tone[l.id]);
          button.append(el('i'), el('span', '', l.name), value);
          button.onclick = () => on.layer(l.id);
          chips.set(l.id, { button, value });
          return button;
        }),
      );
    }
    for (const l of s.layers) {
      const c = chips.get(l.id)!;
      c.value.textContent = l.value;
      c.button.setAttribute('aria-pressed', String(l.on));
      c.button.classList.toggle('active', l.active);
    }
  };
  const button = (t: HudState['groups'][number]['tools'][number]) => {
    const b = el('button', t.id === 'drill' || t.id === 'next' ? 'main' : ''),
      words = el('span');
    if (t.id in skin().tone) b.style.setProperty('--tone', skin().tone[t.id as ToolId]);
    words.append(el('b', '', t.name));
    if (t.price) words.append(el('small', '', t.price));
    if (skin().icon[t.id]) b.append(icon(t.id));
    b.append(words);
    b.disabled = t.disabled;
    b.setAttribute('aria-pressed', String(t.pressed));
    b.onclick = () => on.pick(t.id);
    return b;
  };
  const drawTools = (s: HudState) =>
    tools.replaceChildren(
      ...s.groups.map((g) => {
        const box = el('div', 'group');
        box.style.setProperty('--n', String(g.tools.length));
        box.setAttribute('role', 'group');
        if (g.title) {
          box.setAttribute('aria-label', g.title);
          box.append(el('p', '', g.title));
        }
        box.append(...g.tools.map(button));
        return box;
      }),
    );
  return {
    footer: foot,
    graph,
    draw(s: HudState) {
      draw(s);
      drawTools(s);
    },
    /* только числа под курсором: зовётся на каждое движение */
    peek: draw,
    /* линия курсора и метки глубины поверх земли */
    overlay(c: { x: number; y: number } | null, floor: number, depthY: (d: number) => number) {
      cursor.hidden = !c;
      if (c) {
        cursor.style.transform = `translate(${c.x}px, ${c.y}px)`;
        cursor.style.height = `${Math.max(0, floor - c.y)}px`;
      }
      for (const m of marks) {
        const y = depthY(+m.dataset.d!);
        m.hidden = y > floor - 72 || y < 90;
        m.style.transform = `translateY(${y}px)`;
      }
    },
  };
};
