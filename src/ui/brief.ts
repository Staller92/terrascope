/* задание: что ищем, где это бывает, чем выдаёт себя и с чем путают.
   В начале участка большая карточка, потом она складывается в шапку. Нажал на шапку, карточка вернулась */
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
export const createBrief = (root: HTMLElement, head: HTMLElement) => {
  const card = el('div', 'card brief'),
    go = el('button', 'go', 'За работу'),
    more = el('button', 'more', 'Ещё приметы');
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Задание');
  root.append(card);
  let ore: OreId = 'iron',
    terms = 'Задание';
  const close = () => (card.hidden = true);
  go.onclick = close;
  more.onclick = () => card.classList.remove('short');
  /* признак и чем его проверить. Опытному геологу приборы больше не подсказываем */
  const signs = (full: boolean) => {
    const b = skin().brief[ore],
      box = el('ul', 'tells');
    for (const [text, by] of b.tells) {
      const row = el('li'),
        how = el('span', 'by'),
        icon = el('i');
      icon.innerHTML = skin().icon[by] ?? '';
      how.style.setProperty('--tone', skin().tone[by]);
      how.append(icon, el('b', '', skin().name[by] ?? TOOLS[by].n));
      row.append(el('span', '', text), ...(full ? [how] : []));
      box.append(row);
    }
    return box;
  };
  const open = (full = true, whole = true) => {
    const o = ORES[ore],
      b = skin().brief[ore],
      row = (name: string, what: string | HTMLElement, pic?: HTMLElement) => {
        const r = el('div', 'fact'),
          dd = el('dd');
        dd.append(what);
        r.append(el('dt', '', name), dd);
        if (pic) r.append(pic);
        return r;
      },
      words = el('div', 'words'),
      list = el('dl');
    const near = row('Увидишь глазами', b.near, shot(`sign/${o.sign}`, '')),
      fools = row('С чем путают', b.fools);
    near.classList.add('extra');
    fools.classList.add('extra');
    list.append(
      row('Где лежит', b.where),
      row(full ? 'Признаки и чем их проверить' : 'Признаки', signs(full)),
      near,
      fools,
    );
    words.append(el('small', '', terms), el('h1', '', `Найди ${o.what}`), list);
    const left = el('figure');
    left.append(shot(`sample/${ore}`, o.n), el('figcaption', 'extra', b.fact));
    card.style.setProperty('--tone', skin().spark[ore]);
    /* на телефоне задание помещается в один взгляд, остальное открывается по желанию */
    card.classList.toggle('short', !whole);
    card.replaceChildren(left, words, more, go);
    card.hidden = false;
    go.focus({ preventScroll: true });
  };
  head.onclick = () => (card.hidden ? open() : close());
  return {
    /* новый участок: шапка меняется сразу, карточка открывается, если просили */
    task(id: OreId, show: boolean, full: boolean, contract = 'Задание') {
      ore = id;
      terms = contract;
      const o = ORES[id],
        b = skin().brief[id],
        words = el('div');
      words.append(el('b', '', `Найди ${o.what}`), el('p', '', b.where), el('p', 'near', b.near));
      head.style.setProperty('--tone', skin().spark[id]);
      head.replaceChildren(shot(`sample/${id}`, ''), words);
      head.title = 'Открыть задание';
      if (show) open(full, false);
      else close();
    },
    close,
    get open() {
      return !card.hidden;
    },
  };
};
