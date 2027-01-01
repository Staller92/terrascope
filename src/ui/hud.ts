/* надписи и кнопки. Ничего не знает о правилах: получает готовые строки, отдаёт выбор */
import type { ToolId } from '../core/types';
import { skin } from '../skins/skin';
import { cash } from '../content/scale';
import { createGlints } from './glints';
import { createDigest } from './digest';
import { createHandle } from './handle';
import { createLook } from './look';
import { IN_SECTION, type Lane, type Size, type Tags } from './panel/layout';
import { createSight } from './sight';

export type Pick = string;
/* фраза над кнопками: одной строкой или уроком, где главное крупно, а оговорка тише */
export type Say =
  | string
  | {
      head?: string;
      text: string;
      tail?: string;
      /* смета: подпись и число. bad: денег не хватает */
      facts?: { n: string; v: string; bad?: boolean }[];
    };
/* чем игрок занят: рассматривает землю, выбирает место прибору или ведёт скважину */
export type Mode = 'look' | 'survey' | 'drill';
export interface HudState {
  money: number;
  message: Say;
  mode: Mode;
  /* выбранный прибор: его значок стоит у фразы */
  tool: ToolId | null;
  panel: { lanes: Lane[]; tags: Tags[]; height: number };
  size: Size;
  /* none: под курсором этим прибором не мерили */
  layers: {
    id: ToolId;
    name: string;
    value: string;
    none?: boolean;
    on: boolean;
    active: boolean;
  }[];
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
      /* дороже, чем осталось: можно рискнуть, но цена красная */
      dear?: boolean;
      /* на какой вопрос отвечает: всплывает под мышью */
      hint?: string;
    }[];
  }[];
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
};
/* условный знак слоя, а у цветной шкалы ещё и слова по концам */
const swatch = (id: ToolId) => {
  const [from, to] = skin().scale[id] ?? [],
    sign = el('i', `swatch ${id}`);
  return from ? [el('small', 'end', from), sign, el('small', 'end', to)] : [sign];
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
    /* измерить там, где стоит прицел */
    order: () => void;
    /* открыть сводку места под прицелом */
    brief: () => void;
    /* высота панели: стрелкой на шаг или ручкой, на сколько точек подняли */
    size: (d: 1 | -1) => void;
    pull: (up: number, first: boolean) => void;
    fold: () => void;
    solo: (id: ToolId) => void;
  },
) => {
  const head = el('header'),
    task = el('button', 'task'),
    right = el('div', 'purse'),
    money = el('b'),
    chest = el('button', 'round chest'),
    sound = el('button', 'round');
  const say = el('div', 'say'),
    badge = el('i'),
    message = el('div'),
    foot = el('footer'),
    panel = el('div', 'panel'),
    labels = el('div', 'labels'),
    legend = el('div', 'legend'),
    handle = createHandle({ step: on.size, drag: on.pull, fold: on.fold }),
    glints = createGlints(),
    graph = el('canvas'),
    tools = el('div'),
    sight = createSight(root, say, on.order, on.brief);
  tools.id = 'tools';
  graph.id = 'graph';
  graph.setAttribute('aria-label', 'Показания приборов');
  say.setAttribute('role', 'status');
  say.append(badge, message);
  const speaker = (mute: boolean) => {
    sound.innerHTML = skin().icon[mute ? 'off' : 'on'];
    sound.setAttribute('aria-label', mute ? 'Включить звук' : 'Выключить звук');
  };
  sound.onclick = () => speaker(on.sound());
  speaker(false);
  chest.innerHTML = skin().icon.chest;
  chest.setAttribute('aria-label', 'Копилка находок');
  chest.onclick = on.chest;
  right.append(money, chest, sound);
  head.append(task, right);
  panel.append(graph, labels);
  foot.append(handle.root, panel, tools);
  const live = el('div', 'live'),
    deep = el('b'),
    rock = el('span'),
    core = el('canvas', 'core'),
    space = el('div', 'space');
  const shout = el('div', 'shout');
  shout.hidden = true;
  live.append(deep, rock);
  live.hidden = core.hidden = true;
  root.replaceChildren(space, head, glints.root, ...sight.parts, core, live, shout, say, foot);
  const card = createLook(root),
    digest = createDigest(root, { solo: on.solo }),
    /* карточка осмотра и сводка не живут вместе: открыл одну, другая ушла */
    look = {
      glass: card.glass,
      show(...a: Parameters<typeof card.show>) {
        digest.show(null);
        card.show(...a);
      },
      get open() {
        return card.open || digest.open;
      },
    };
  let shape = '';
  /* деньги не прыгают, а досчитываются */
  const purse = { now: null as number | null, want: 0, said: '' };
  const chips = new Map<ToolId, { button: HTMLElement; value: HTMLElement }>();
  let said: Say | null = null;
  const speak = (t: Say) => {
    if (t === said) return;
    said = t;
    say.hidden = !t;
    if (typeof t === 'string') return message.replaceChildren(t);
    const facts = el('div', 'facts');
    for (const f of t.facts ?? []) {
      const q = el('div', f.bad ? 'bad' : '');
      q.append(el('small', '', f.n), el('strong', '', f.v));
      facts.append(q);
    }
    message.replaceChildren(
      ...(t.head ? [el('b', '', t.head)] : []),
      ...(t.facts ? [facts] : []),
      ...(t.text ? [el('span', '', t.text)] : []),
      ...(t.tail ? [el('small', '', t.tail)] : []),
    );
  };
  /* значок и цвет у фразы: по ним видно, чем занят игрок */
  let worn = '';
  const wear = (s: HudState) => {
    const key = s.mode + (s.tool ?? '');
    if (key === worn) return;
    worn = key;
    root.dataset.mode = s.mode;
    badge.innerHTML = skin().icon[s.tool ?? s.mode] ?? '';
    say.style.setProperty('--tone', s.tool ? skin().tone[s.tool] : '');
  };
  const draw = (s: HudState) => {
    purse.want = s.money;
    if (purse.now === null) purse.now = s.money;
    wear(s);
    speak(s.message);
    panel.style.height = `${s.panel.height}px`;
    panel.dataset.size = s.size;
    foot.classList.toggle('open', !!s.panel.lanes.length);
    handle.draw({
      shown: !!s.panel.lanes.length,
      least: s.size === 'low',
      most: s.size === 'tall',
    });
    /* названия дорожек не пересоздаём на каждое движение курсора: иначе по ним не попасть */
    const next =
      s.panel.lanes.map((l) => `${l.id}${l.top}`).join() +
      s.panel.tags.map((t) => `${t.top}${t.ids}`) +
      s.layers.map((l) => l.id);
    if (next !== shape) {
      shape = next;
      chips.clear();
      labels.replaceChildren();
      legend.replaceChildren();
      const rows = s.panel.tags.map((t) => {
          const row = el('div', 'tags');
          row.style.top = `${t.top}px`;
          labels.append(row);
          return { row, ids: t.ids };
        }),
        section = s.panel.lanes.find((q) => q.id === 'section');
      for (const l of s.layers) {
        const button = el('button', 'chip'),
          value = el('em'),
          inside = IN_SECTION.includes(l.id),
          home = rows.find((r) => r.ids.includes(l.id))?.row ?? (inside && section ? legend : null);
        /* в свёрнутой панели видны не все дорожки */
        if (!home) continue;
        button.style.setProperty('--tone', skin().tone[l.id]);
        button.append(...(inside ? swatch(l.id) : [icon(l.id)]), el('span', '', l.name), value);
        /* нажал: скрыл или вернул. Подержал: оставил один */
        let held = false,
          timer = 0;
        button.onpointerdown = () => {
          held = false;
          timer = window.setTimeout(() => {
            held = true;
            on.solo(l.id);
          }, 450);
        };
        button.onpointerup =
          button.onpointerleave =
          button.onpointercancel =
            () => clearTimeout(timer);
        button.oncontextmenu = (e) => e.preventDefault();
        button.title = 'Нажми: скрыть или вернуть. Подержи: оставить один';
        button.onclick = () => !held && on.layer(l.id);
        chips.set(l.id, { button, value });
        home.append(button);
      }
      if (legend.childElementCount) {
        legend.style.top = `${section!.top}px`;
        labels.append(legend);
      }
    }
    for (const l of s.layers) {
      const c = chips.get(l.id);
      if (!c) continue;
      c.value.textContent = l.value;
      c.value.classList.toggle('none', !!l.none);
      c.button.setAttribute('aria-pressed', String(l.on));
      c.button.classList.toggle('active', l.active);
    }
  };
  const button = (t: HudState['groups'][number]['tools'][number]) => {
    const b = el('button', t.main || t.id === 'drill' || t.id === 'next' ? 'main' : ''),
      words = el('span');
    if (t.id in skin().tone) b.style.setProperty('--tone', skin().tone[t.id as ToolId]);
    words.append(el('b', '', t.name));
    if (t.price) words.append(el('small', t.dear ? 'dear' : '', t.price));
    if (skin().icon[t.id]) b.append(icon(t.id));
    b.append(words);
    b.disabled = t.disabled;
    b.setAttribute('aria-pressed', String(t.pressed));
    if (t.hint) b.title = t.hint;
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
    task,
    message: say,
    look,
    glints,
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
    digest,
    draw(s: HudState) {
      draw(s);
      drawTools(s);
    },
    /* только числа под курсором: зовётся на каждое движение */
    peek: draw,
    sight,
  };
};
