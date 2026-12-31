/* надписи и кнопки. Ничего не знает о правилах: получает готовые строки, отдаёт выбор */
import type { ToolId } from '../core/types';
import { skin } from '../skins/skin';
import { cash, digits, METRE } from '../content/scale';
import { IN_SECTION, type Lane } from './panel/layout';

export type Pick = string;
export interface HudState {
  title: string;
  hint: string;
  money: number;
  message: string;
  panel: { lanes: Lane[]; height: number };
  layers: { id: ToolId; name: string; value: string; on: boolean; active: boolean }[];
  /* приборы стоят по роли: где искать, что искать, на какой глубине */
  groups: {
    title: string;
    tools: {
      id: Pick;
      name: string;
      price: string;
      pressed: boolean;
      disabled: boolean;
      main?: boolean;
    }[];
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
  on: {
    pick: (id: Pick) => void;
    layer: (id: ToolId) => void;
    sound: () => boolean;
    chest: () => void;
  },
) => {
  const head = el('header'),
    left = el('div'),
    title = el('b'),
    hint = el('p'),
    right = el('div', 'purse'),
    money = el('b'),
    chest = el('button', 'round chest'),
    sound = el('button', 'round');
  const message = el('p', 'say'),
    foot = el('footer'),
    panel = el('div', 'panel'),
    labels = el('div', 'labels'),
    legend = el('div', 'legend'),
    graph = el('canvas'),
    tools = el('div'),
    cursor = el('div', 'cursor'),
    spot = el('div', 'spot'),
    note = el('div', 'note'),
    noteDeep = el('b'),
    notePlace = el('small'),
    scale = el('div', 'scale');
  tools.id = 'tools';
  graph.id = 'graph';
  graph.setAttribute('aria-label', 'Показания приборов');
  message.setAttribute('role', 'status');
  const speaker = (mute: boolean) => {
    sound.innerHTML = skin().icon[mute ? 'off' : 'on'];
    sound.setAttribute('aria-label', mute ? 'Включить звук' : 'Выключить звук');
  };
  sound.onclick = () => speaker(on.sound());
  speaker(false);
  left.append(title, hint);
  chest.innerHTML = skin().icon.chest;
  chest.setAttribute('aria-label', 'Копилка находок');
  chest.onclick = on.chest;
  right.append(money, chest, sound);
  head.append(left, right);
  panel.append(graph, labels);
  foot.append(panel, tools);
  const live = el('div', 'live'),
    deep = el('b'),
    rock = el('span'),
    core = el('canvas', 'core'),
    space = el('div', 'space');
  const shout = el('div', 'shout');
  shout.hidden = true;
  live.append(deep, rock);
  note.append(noteDeep, notePlace);
  spot.append(note);
  live.hidden = core.hidden = true;
  root.replaceChildren(space, head, scale, cursor, spot, core, live, shout, message, foot);
  const marks = [500, 1000, 1500, 2000].map((v) => {
    const d = v / METRE,
      m = el('span', '', `${digits(v)} м`);
    m.dataset.d = String(d);
    scale.append(m);
    return m;
  });

  const names = Array.from({ length: 5 }, () => {
    const e = el('em');
    e.hidden = true;
    scale.append(e);
    return e;
  });

  let shape = '';
  /* деньги не прыгают, а досчитываются */
  const purse = { now: null as number | null, want: 0, said: '' };
  const chips = new Map<ToolId, { button: HTMLElement; value: HTMLElement }>();
  const draw = (s: HudState) => {
    title.textContent = s.title;
    hint.textContent = s.hint;
    purse.want = s.money;
    if (purse.now === null) purse.now = s.money;
    message.textContent = s.message;
    panel.style.height = `${s.panel.height}px`;
    /* названия дорожек не пересоздаём на каждое движение курсора: иначе по ним не попасть */
    const next = s.panel.lanes.map((l) => `${l.id}${l.top}`).join() + s.layers.map((l) => l.id);
    if (next !== shape) {
      shape = next;
      chips.clear();
      labels.replaceChildren();
      legend.replaceChildren();
      const top = (id: string) => s.panel.lanes.find((q) => q.id === id)?.top ?? 0;
      for (const l of s.layers) {
        const button = el('button', 'chip'),
          value = el('em'),
          inside = IN_SECTION.includes(l.id);
        button.style.setProperty('--tone', skin().tone[l.id]);
        button.append(
          inside ? el('i', `swatch ${l.id}`) : icon(l.id),
          el('span', '', l.name),
          value,
        );
        button.onclick = () => on.layer(l.id);
        chips.set(l.id, { button, value });
        if (inside) legend.append(button);
        else {
          button.style.top = `${top(l.id)}px`;
          labels.append(button);
        }
      }
      if (legend.childElementCount) {
        legend.style.top = `${top('section')}px`;
        labels.append(legend);
      }
    }
    for (const l of s.layers) {
      const c = chips.get(l.id)!;
      c.value.textContent = l.value;
      c.button.setAttribute('aria-pressed', String(l.on));
      c.button.classList.toggle('active', l.active);
    }
  };
  const button = (t: HudState['groups'][number]['tools'][number]) => {
    const b = el('button', t.main || t.id === 'drill' || t.id === 'next' ? 'main' : ''),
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
    chest,
    space,
    core,
    shout(t: string, tone: string) {
      shout.textContent = t;
      shout.style.setProperty('--tone', tone);
      shout.hidden = false;
      shout.classList.remove('go');
      void shout.offsetWidth;
      shout.classList.add('go');
      setTimeout(() => (shout.hidden = true), 2600);
    },
    /* каждый кадр: деньги, глубина под долотом */
    tick(dt: number, bore: { depth: string; rock: string } | null) {
      if (purse.now !== null && purse.now !== purse.want) {
        const gap = purse.want - purse.now;
        purse.now = Math.abs(gap) < 6 ? purse.want : purse.now + gap * Math.min(1, dt * 7);
      }
      const t = cash(purse.now ?? 0);
      if (t !== purse.said) money.textContent = purse.said = t;
      live.hidden = core.hidden = !bore;
      head.classList.toggle('dim', !!bore);
      if (bore) {
        deep.textContent = `${bore.depth} м`;
        rock.textContent = bore.rock;
      }
    },
    graph,
    draw(s: HudState) {
      draw(s);
      drawTools(s);
    },
    /* только числа под курсором: зовётся на каждое движение */
    peek: draw,
    /* линия курсора и метки глубины поверх земли */
    overlay(
      c: { x: number; y: number } | null,
      aim: { x: number; y: number } | null,
      floor: number,
      depthY: (d: number) => number,
      layers: { name: string; y: number }[],
      say: { deep: string; place: string; tone: string; quiet: boolean } | null,
    ) {
      spot.hidden = !aim || aim.y > floor;
      if (aim) spot.style.transform = `translate(${aim.x}px, ${aim.y}px)`;
      if (say) {
        root.style.setProperty('--aim', say.tone);
        noteDeep.textContent = say.deep;
        notePlace.textContent = say.place;
        spot.classList.toggle('quiet', say.quiet);
        cursor.classList.toggle('quiet', say.quiet);
        /* у правого края подпись переходит налево, у нижнего поднимается */
        if (aim) {
          note.classList.toggle('flip', aim.x > innerWidth - 150);
          note.classList.toggle('up', aim.y > floor - 74);
        }
      }
      cursor.hidden = !c;
      if (c) {
        cursor.style.transform = `translate(${c.x}px, ${c.y}px)`;
        cursor.style.height = `${Math.max(0, floor - c.y)}px`;
      }
      /* на узком экране фраза внизу занимает всю ширину: имя слоя под неё не залезает */
      const low = innerWidth < 760 ? 76 : 14;
      names.forEach((e, i) => {
        const l = layers[i],
          y = l?.y ?? -1;
        e.hidden = !l || y > floor - low || y < 120;
        if (e.hidden) return;
        if (e.textContent !== l.name) e.textContent = l.name;
        e.style.transform = `translateY(${y}px)`;
      });
      for (const m of marks) {
        const y = depthY(+m.dataset.d!);
        m.hidden = y > floor - 72 || y < 90;
        m.style.transform = `translateY(${y}px)`;
      }
    },
  };
};
