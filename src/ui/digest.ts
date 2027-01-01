/* сводка места: лист с наблюдениями и гипотезами. Томограмму не закрывает: на телефоне встаёт снизу, на кнопки приборов,
   на широком экране сбоку над землёй. Строку можно нажать: на графиках останется этот прибор */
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
  kind: string;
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
/* приборы одной строкой: значки в своих цветах */
const icons = (name: string, ids: ToolId[], dim: boolean) => {
  const e = el('span', dim ? 'set dim' : 'set');
  e.append(
    el('span', '', name),
    ...ids.map((id) => {
      const i = el('i');
      i.innerHTML = skin().icon[id] ?? '';
      i.style.setProperty('--tone', skin().tone[id]);
      i.title = skin().trait[id];
      return i;
    }),
  );
  return e;
};
export const createDigest = (root: HTMLElement, on: { solo: (id: ToolId) => void }) => {
  const card = el('div', 'card digest');
  let alone: ToolId | null = null;
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  root.append(card);
  const show = (
    v: Digest | null,
    o: { left: boolean; room: number } = { left: false, room: 0 },
  ) => {
    /* закрыли сводку: на графики возвращаются все приборы */
    if (!v && alone) on.solo(alone);
    if (!v) alone = null;
    card.hidden = !v;
    if (!v) return;
    const w = skin().sum,
      head = el('div', 'head'),
      rest = el('p', 'line'),
      shut = el('button', 'x', '×'),
      rows = v.loud.map((r) => {
        const b = el('button', 'row'),
          icon = el('i'),
          level = el('em', '', r.level);
        icon.innerHTML = skin().icon[r.id] ?? '';
        if (r.deep) level.append(el('small', '', r.deep));
        b.style.setProperty('--tone', skin().tone[r.id]);
        b.append(icon, el('span', '', r.trait), level);
        b.classList.toggle('solo', alone === r.id);
        b.onclick = () => {
          on.solo(r.id);
          alone = alone === r.id ? null : r.id;
          for (const q of rows) q.classList.toggle('solo', q === b && alone === r.id);
        };
        return b;
      }),
      ideas = el('div', 'ideas');
    shut.setAttribute('aria-label', 'Закрыть');
    shut.onclick = () => show(null);
    /* что игрок сам рассмотрел рядом, стоит первой строкой: это тоже наблюдение */
    head.append(
      el('small', '', v.eyes ? `${w.eyes}: ${v.eyes.toLowerCase()}` : v.kind),
      el('b', '', v.title),
      shut,
    );
    if (v.calm.length) rest.append(icons(w.calm, v.calm, false));
    if (v.none.length) rest.append(icons(w.none, v.none, true));
    for (const i of v.ideas) {
      const e = el('div', 'idea'),
        pic = new Image();
      pic.src = `${import.meta.env.BASE_URL}${skin().art[i.shot] ?? i.shot}.webp`;
      pic.alt = '';
      const says = el('small', '', i.says);
      says.dataset.short = i.short;
      e.append(pic, el('b', '', i.name), says);
      ideas.append(e);
    }
    card.replaceChildren(
      head,
      ...rows,
      ...(rest.childElementCount ? [rest] : []),
      ...(v.ideas.length ? [el('h4', '', w.ideas), ideas] : []),
      el('p', 'caution', v.caution),
      ...(rows.length ? [el('p', 'tip', w.tip)] : []),
    );
    card.classList.toggle('left', o.left);
    card.classList.toggle('many', v.ideas.length > 2);
    card.style.setProperty('--room', `${Math.max(220, o.room)}px`);
    card.scrollTop = 0;
  };
  return {
    show,
    get open() {
      return !card.hidden;
    },
  };
};
