/* доска контрактов: шесть строк, у каждой образец, сложность, бюджет и где она сейчас.
   Сама ничего не решает: нажали строку, и открываются её условия */
import type { OreId } from '../core/types';
import { ORES } from '../content/ores';
import { skin } from '../skins/skin';

export interface Row {
  task: number;
  ore: OreId;
  level: string;
  budget: string;
  status: 'open' | 'active' | 'done';
  /* с этого контракта лучше начать */
  tip: boolean;
  /* участок свободной разведки: он открывается, когда закрыты все шесть */
  free: boolean;
}
export interface Wall {
  rows: Row[];
  done: number;
  of: number;
  /* что под заголовком: счёт экспедиции */
  note: string;
}
const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
export const createBoard = (root: HTMLElement, onPick: (task: number) => void) => {
  const box = el('div', 'card board'),
    w = skin().word;
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', w.contracts);
  root.append(box);
  const close = () => (box.hidden = true);
  const row = (r: Row) => {
    const b = el('button', `row ${r.status}${r.tip ? ' best' : ''}`),
      pic = new Image(),
      words = el('span', 'words'),
      end = el('span', 'end'),
      file = `sample/${r.ore}`;
    b.style.setProperty('--tone', skin().spark[r.ore]);
    pic.src = `${import.meta.env.BASE_URL}${skin().art[file] ?? file}.webp`;
    pic.alt = '';
    words.append(
      el('b', '', r.free ? w.free : `${w.seek}: ${ORES[r.ore].what}`),
      el('small', '', `${r.free ? `${ORES[r.ore].n} · ` : ''}${r.level} · ${r.budget}`),
    );
    if (r.status === 'active') end.append(el('em', '', w.going));
    else if (r.status === 'done') {
      end.innerHTML = skin().icon.check;
      end.append(el('em', '', w.closed));
    } else {
      if (r.tip) end.append(el('em', 'tip', w.novice));
      end.append(el('i', 'next'));
    }
    b.append(pic, words, end);
    b.onclick = () => {
      close();
      onPick(r.task);
    };
    return b;
  };
  return {
    show(v: Wall) {
      const top = el('div', 'top'),
        icon = el('i'),
        words = el('div'),
        bar = el('div', 'bar6'),
        part = el('i'),
        list = el('div', 'body'),
        shut = el('button', 'x', '×');
      icon.innerHTML = skin().icon.list;
      words.append(el('h1', '', w.contracts), el('small', '', v.note));
      top.append(icon, words, el('b', 'count', `${v.done} / ${v.of}`));
      part.style.width = `${(v.done / v.of) * 100}%`;
      bar.append(part);
      list.append(...v.rows.map(row));
      shut.setAttribute('aria-label', 'Закрыть');
      shut.onclick = close;
      box.replaceChildren(top, bar, list, shut);
      box.hidden = false;
      list.querySelector<HTMLElement>('.active')?.scrollIntoView({ block: 'nearest' });
    },
    close,
    get open() {
      return !box.hidden;
    },
  };
};
