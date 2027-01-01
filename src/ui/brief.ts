/* условия контракта: образец, цель, бюджет, полевой справочник и одна главная кнопка. Открываются только нажатием:
   со строки доски или с кнопки в шапке, на которой стоит контракт в работе.
   Где руда бывает, чем выдаёт себя и с чем её путают, лежит в справочнике: это учебник, о самом участке в нём ни слова */
import type { OreId, ToolId } from '../core/types';
import { ORES } from '../content/ores';
import { TOOLS } from '../content/tools';
import { skin } from '../skins/skin';

const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const shot = (path: string, alt: string) => {
  const i = new Image();
  i.src = `${import.meta.env.BASE_URL}${skin().art[path] ?? path}.webp`;
  i.alt = alt;
  return i;
};
export interface Terms {
  task: number;
  ore: OreId;
  /* «Начальный контракт» */
  name: string;
  budget: string;
  /* новичку в справочнике названы приборы для каждого признака */
  novice: boolean;
  status: 'open' | 'active' | 'done';
  /* в работе другой контракт, и на нём уже есть что терять: что именно. Пусто: менять можно сразу */
  risk: string;
}
export const createBrief = (
  root: HTMLElement,
  head: HTMLElement,
  on: {
    /* нажали кнопку в шапке */
    head: () => void;
    take: (task: number) => void;
    /* вернуться к доске */
    board: () => void;
  },
) => {
  const card = el('div', 'card brief'),
    w = skin().word;
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', w.contract);
  root.append(card);
  const close = () => (card.hidden = true);
  const button = (cls: string, text: string, run: () => void) => {
    const b = el('button', cls, text);
    b.onclick = run;
    return b;
  };
  /* признак и чем его проверить. Опытному геологу приборы больше не подсказываем */
  const signs = (t: Terms) => {
    const box = el('ul', 'tells');
    for (const [text, by] of skin().brief[t.ore].tells) {
      const row = el('li'),
        how = el('span', 'by'),
        icon = el('i');
      icon.innerHTML = skin().icon[by] ?? '';
      how.style.setProperty('--tone', skin().tone[by]);
      how.append(icon, el('b', '', skin().name[by] ?? TOOLS[by as ToolId].n));
      row.append(el('span', '', text), ...(t.novice ? [how] : []));
      box.append(row);
    }
    return box;
  };
  const guide = (t: Terms) => {
    const b = skin().brief[t.ore],
      o = ORES[t.ore],
      box = el('details', 'guide') as HTMLDetailsElement,
      title = el('summary'),
      icon = el('i'),
      list = el('dl'),
      row = (name: string, what: string | HTMLElement, pic?: HTMLElement) => {
        const r = el('div', 'fact'),
          dd = el('dd');
        dd.append(what);
        r.append(el('dt', '', name), dd);
        if (pic) r.append(pic);
        return r;
      };
    icon.innerHTML = skin().icon.book;
    title.append(icon, el('b', '', w.guide));
    list.append(
      row('Где такое бывает', b.where),
      row(t.novice ? 'Признаки и чем их проверить' : 'Признаки', signs(t)),
      row('Увидишь глазами', b.near, shot(`sign/${o.sign}`, '')),
      row('С чем путают', b.fools),
      row('Кстати', b.fact),
    );
    box.append(title, list);
    /* в работе за справочником и приходят. Новый контракт встречает коротко */
    box.open = t.status === 'active';
    return box;
  };
  const top = (t: Terms) => {
    const e = el('div', 'top'),
      words = el('div');
    words.append(
      el('small', '', t.name),
      el('h1', '', `Найди ${ORES[t.ore].what}`),
      el('em', '', `${w.budget}: ${t.budget}`),
    );
    e.append(shot(`sample/${t.ore}`, ORES[t.ore].n), words);
    return e;
  };
  const shut = () => {
    const x = button('x', '×', close);
    x.setAttribute('aria-label', 'Закрыть');
    return x;
  };
  const list = (text = w.all) =>
    button('link', text, () => {
      close();
      on.board();
    });
  const take = (t: Terms) => {
    close();
    on.take(t.task);
  };
  /* прогресс не пропадает молча: главная кнопка оставляет всё как есть */
  const warn = (t: Terms) => {
    const body = el('div', 'body');
    body.append(el('p', 'goal', t.risk));
    const stay = button('go', w.stay, close);
    card.replaceChildren(
      top(t),
      body,
      stay,
      button('link risky', w.swap, () => take(t)),
      shut(),
    );
    stay.focus({ preventScroll: true });
  };
  const open = (t: Terms) => {
    const body = el('div', 'body'),
      go =
        t.status === 'active'
          ? button('go', w.work, close)
          : button('go', w.take, () => (t.risk ? warn(t) : take(t)));
    card.style.setProperty('--tone', skin().spark[t.ore]);
    body.append(el('p', 'goal', t.status === 'done' ? w.doneText : w.goal), guide(t));
    card.replaceChildren(top(t), body, ...(t.status === 'done' ? [] : [go]), list(), shut());
    card.hidden = false;
    go.focus({ preventScroll: true });
  };
  head.onclick = on.head;
  return {
    /* шапка: что сейчас в работе */
    badge(t: Terms) {
      const words = el('div');
      words.append(el('b', '', `Найди ${ORES[t.ore].what}`), el('p', '', t.name));
      head.style.setProperty('--tone', skin().spark[t.ore]);
      head.replaceChildren(shot(`sample/${t.ore}`, ''), words);
      head.setAttribute('aria-label', `${w.contract}: ${ORES[t.ore].what}. Условия и справочник`);
    },
    show: open,
    close,
    get open() {
      return !card.hidden;
    },
  };
};
