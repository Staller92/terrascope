/* «Что здесь?»: что приборы сказали об этом месте и чем это может быть.
   Сверху гипотезы, под ними ответы, из которых они сложились, и приборы, которых здесь ещё не было: их можно взять
   прямо отсюда. На телефоне встаёт на место кнопок приборов и сдвигает графики вверх, а не ложится на них */
import type { ToolId } from '../core/types';
import { skin } from '../skins/skin';

export interface Noted {
  id: ToolId;
  trait: string;
  level: string;
  /* глубина, если прибор её слышит */
  deep: string;
}
export interface Idea {
  id: string;
  name: string;
  shot: string;
  says: string;
  /* то же коротко, для тесного экрана */
  short: string;
}
export interface Digest {
  title: string;
  eyes: string;
  loud: Noted[];
  /* приборы, которые здесь ничего особенного не услышали, и те, что здесь не мерили */
  calm: ToolId[];
  none: ToolId[];
  ideas: Idea[];
  caution: string;
}
const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const icon = (id: ToolId, tag = 'i') => {
  const e = el(tag);
  e.innerHTML = skin().icon[id] ?? '';
  e.style.setProperty('--tone', skin().tone[id]);
  return e;
};
/* на телефоне прямо сводка живёт внутри низа экрана, а не поверх него */
const HAND = '(max-width: 660px)';
export const createDigest = (
  root: HTMLElement,
  foot: HTMLElement,
  on: { solo: (id: ToolId) => void; take: (id: ToolId) => void },
) => {
  const card = el('div', 'card digest');
  let alone: ToolId | null = null;
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  root.append(card);
  const show = (v: Digest | null, left = false) => {
    /* закрыли сводку: на графики возвращаются все приборы */
    if (!v && alone) on.solo(alone);
    alone = null;
    card.hidden = !v;
    const home = matchMedia(HAND).matches ? foot : root;
    if (card.parentElement !== home) home.append(card);
    root.classList.toggle('sheeted', !!v && home === foot);
    if (!v) return;
    const w = skin().sum,
      head = el('div', 'head'),
      shut = el('button', 'x', '×'),
      ideas = el('div', 'ideas'),
      rows = v.loud.map((r) => {
        const b = el('button', 'row'),
          level = el('em', '', r.level);
        if (r.deep) level.append(el('small', '', r.deep));
        b.style.setProperty('--tone', skin().tone[r.id]);
        b.append(icon(r.id), el('span', '', r.trait), level);
        b.title = w.tip;
        b.onclick = () => {
          on.solo(r.id);
          alone = alone === r.id ? null : r.id;
          for (const q of rows) q.classList.toggle('solo', q === b && alone === r.id);
        };
        return b;
      }),
      /* тихие приборы просто значки, а незанятые это кнопки: взял и мерь прямо здесь */
      calm = el('div', 'set'),
      none = el('div', 'set idle');
    shut.setAttribute('aria-label', 'Закрыть');
    shut.onclick = () => show(null);
    head.append(el('b', '', v.title), shut);
    for (const i of v.ideas) {
      const e = el('div', 'idea'),
        pic = new Image();
      pic.src = `${import.meta.env.BASE_URL}${skin().art[i.shot] ?? i.shot}.webp`;
      pic.alt = '';
      e.append(pic, el('b', '', i.name), el('small', '', i.short));
      ideas.append(e);
    }
    calm.append(el('span', '', w.calm), ...v.calm.map((id) => icon(id)));
    none.append(
      el('span', '', w.none),
      ...v.none.map((id) => {
        const b = icon(id, 'button');
        b.title = skin().name[id] ?? w.none;
        b.setAttribute('aria-label', `Взять прибор: ${skin().name[id] ?? skin().trait[id]}`);
        b.onclick = () => {
          show(null);
          on.take(id);
        };
        return b;
      }),
    );
    /* гипотезы без оговорки читаются как ответ, поэтому оговорка стоит сразу под ними */
    const guess = el('div', 'guess'),
      facts = el('div', 'heard');
    guess.append(...(v.ideas.length ? [ideas] : []), el('p', 'caution', v.caution));
    if (v.eyes) guess.append(el('p', 'eyes', `${w.eyes}: ${v.eyes.toLowerCase()}`));
    facts.append(...rows, ...(v.calm.length ? [calm] : []), ...(v.none.length ? [none] : []));
    card.replaceChildren(head, guess, facts);
    card.classList.toggle('left', left);
    card.scrollTop = 0;
  };
  return {
    show,
    get open() {
      return !card.hidden;
    },
  };
};
