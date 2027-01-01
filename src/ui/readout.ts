/* ответы всех приборов в одном месте: всплывают над графиками, пока палец лежит на них. Отпустил, и их нет.
   Так на самом графике не нужно ни одной подписи */
import type { ToolId } from '../core/types';
import { skin } from '../skins/skin';

export interface Answer {
  id: ToolId;
  name: string;
  value: string;
}
const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
export const createReadout = (root: HTMLElement) => {
  const box = el('div', 'readout');
  box.hidden = true;
  box.setAttribute('role', 'status');
  root.append(box);
  return {
    show(place: string, all: Answer[]) {
      box.hidden = false;
      root.classList.add('reading');
      box.replaceChildren(
        el('b', '', place),
        ...(all.length ? [] : [el('p', '', skin().sum.empty)]),
        ...all.map((a) => {
          const row = el('div'),
            icon = el('i');
          icon.innerHTML = skin().icon[a.id] ?? '';
          row.style.setProperty('--tone', skin().tone[a.id]);
          row.append(icon, el('span', '', a.name), el('em', '', a.value));
          return row;
        }),
      );
    },
    hide() {
      box.hidden = true;
      root.classList.remove('reading');
    },
  };
};
