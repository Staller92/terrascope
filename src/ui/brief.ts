/* контракт. В шапке одна кнопка: пока контракт не принят, на ней «Контракты», потом то, что ищем.
   Нажал, снизу встаёт карточка: образец, цель, бюджет и «Принять контракт». Сама карточка не открывается никогда.
   Где это бывает, чем выдаёт себя и с чем путают, лежит в полевом справочнике: это учебник, о самом участке в нём ни слова */
import type { OreId } from '../core/types';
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
  ore: OreId;
  /* «Контракт 2 из 6» */
  name: string;
  budget: string;
  /* новичку в справочнике названы приборы для каждого признака */
  novice: boolean;
  /* уже принят: игрок вернулся или продолжает */
  taken: boolean;
}
export const createBrief = (root: HTMLElement, head: HTMLElement, onTake: () => void) => {
  const card = el('div', 'card brief'),
    w = skin().word;
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', w.contract);
  root.append(card);
  let t: Terms;
  const close = () => (card.hidden = true);
  const badge = () => {
    const words = el('div');
    head.classList.toggle('fresh', !t.taken);
    head.style.setProperty('--tone', skin().spark[t.ore]);
    if (t.taken) {
      words.append(el('b', '', `Найди ${ORES[t.ore].what}`), el('p', '', t.name));
      head.replaceChildren(shot(`sample/${t.ore}`, ''), words);
    } else {
      const icon = el('i');
      icon.innerHTML = skin().icon.list;
      words.append(el('b', '', w.contracts));
      head.replaceChildren(icon, words);
    }
    head.setAttribute('aria-label', t.taken ? `${t.name}: открыть` : w.contracts);
  };
  /* признак и чем его проверить. Опытному геологу приборы больше не подсказываем */
  const signs = () => {
    const box = el('ul', 'tells');
    for (const [text, by] of skin().brief[t.ore].tells) {
      const row = el('li'),
        how = el('span', 'by'),
        icon = el('i');
      icon.innerHTML = skin().icon[by] ?? '';
      how.style.setProperty('--tone', skin().tone[by]);
      how.append(icon, el('b', '', skin().name[by] ?? TOOLS[by].n));
      row.append(el('span', '', text), ...(t.novice ? [how] : []));
      box.append(row);
    }
    return box;
  };
  const guide = () => {
    const b = skin().brief[t.ore],
      o = ORES[t.ore],
      box = el('details', 'guide'),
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
      row(t.novice ? 'Признаки и чем их проверить' : 'Признаки', signs()),
      row('Увидишь глазами', b.near, shot(`sign/${o.sign}`, '')),
      row('С чем путают', b.fools),
      row('Кстати', b.fact),
    );
    box.append(title, list);
    return box;
  };
  const accept = () => {
    if (t.taken) return;
    t.taken = true;
    badge();
  };
  const open = () => {
    const o = ORES[t.ore],
      top = el('div', 'top'),
      words = el('div'),
      go = el('button', 'go', t.taken ? w.work : w.take),
      shut = el('button', 'x', '×');
    shut.setAttribute('aria-label', 'Закрыть');
    shut.onclick = close;
    go.onclick = () => {
      close();
      if (t.taken) return;
      accept();
      onTake();
    };
    words.append(
      el('small', '', t.name),
      el('h1', '', `Найди ${o.what}`),
      el('em', '', `${w.budget}: ${t.budget}`),
    );
    top.append(shot(`sample/${t.ore}`, o.n), words);
    card.style.setProperty('--tone', skin().spark[t.ore]);
    const body = el('div', 'body');
    body.append(el('p', 'goal', w.goal), guide());
    card.replaceChildren(top, body, go, shut);
    card.hidden = false;
    go.focus({ preventScroll: true });
  };
  head.onclick = () => (card.hidden ? open() : close());
  return {
    /* новый участок: в шапке новая кнопка, карточка ждёт, пока её откроют */
    task(next: Terms) {
      t = next;
      badge();
      close();
    },
    /* взялся за прибор, не читая: контракт принят делом */
    accept,
    show: open,
    close,
    get open() {
      return !card.hidden;
    },
  };
};
