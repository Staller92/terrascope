/* карточки поверх земли: находка, итог задачи и копилка */
import type { OreId, RelicId } from '../core/types';
import { AUTHOR } from '../content/author';
import { ORES } from '../content/ores';
import { RELICS } from '../content/relics';
import { SEASON } from '../content/tasks';
import { cash } from '../content/scale';
import { rankOf, type Journal } from '../meta/journal';
import { skin } from '../skins/skin';

const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const shot = (id: RelicId) => {
  const i = new Image();
  const file = `${RELICS[id].big ? 'fossil' : 'relic'}/${id}`;
  i.src = `${import.meta.env.BASE_URL}${skin().art[file] ?? file}.webp`;
  i.alt = RELICS[id].n;
  return i;
};
/* смета контракта: сколько дали, сколько ушло, что вышло */
export interface Bill {
  budget: number;
  spent: number;
  profit: number;
}
export interface Verdict {
  won: boolean;
  title: string;
  /* «Контракт 2 из 6» или «Свободная разведка» */
  contract: string;
  bill: Bill;
  /* этим контрактом закрыт сезон */
  season: boolean;
  gain: number;
  facts: string[];
  relics: RelicId[];
  xp: number;
  /* где встать, чтобы не закрыть буровую и руду */
  left: boolean;
  low: boolean;
}
export const createCards = (
  root: HTMLElement,
  chest: HTMLElement,
  journal: Journal,
  /* открыть ссылку так, как это делает окно, в котором идёт игра */
  open: (url: string) => void = (url) => void window.open(url, '_blank', 'noopener'),
) => {
  const relic = el('div', 'card relic'),
    verdict = el('div', 'card verdict'),
    museum = el('div', 'museum'),
    count = el('small');
  relic.hidden = verdict.hidden = museum.hidden = true;
  root.append(relic, verdict, museum);
  chest.append(count);
  const total = () => {
    const n = Object.keys(journal.relics).length;
    count.textContent = n ? `${n}/${Object.keys(RELICS).length}` : '';
  };
  total();
  /* образцы шести ископаемых: найденные по контрактам сезона яркие */
  const ores = () => {
    const row = el('div', 'ores');
    SEASON.forEach((c, i) => {
      const pic = new Image(),
        file = `sample/${c.m}`;
      pic.src = `${import.meta.env.BASE_URL}${skin().art[file] ?? file}.webp`;
      pic.alt = ORES[c.m as OreId].n;
      pic.title = ORES[c.m as OreId].n;
      if (i >= journal.stage) pic.className = 'none';
      row.append(pic);
    });
    return row;
  };
  const word = () => skin().word;
  const bill = (v: Verdict) => {
    const box = el('div', 'bill'),
      b = v.bill;
    box.append(
      el('span', '', `${word().spent} ${cash(b.spent)} из ${cash(b.budget)}`),
      v.won
        ? el(
            'span',
            b.profit < 0 ? 'minus' : 'plus',
            `${b.profit < 0 ? word().loss : word().profit} ${b.profit < 0 ? '−' : '+'}${cash(Math.abs(b.profit))}`,
          )
        : el('span', '', word().kept),
    );
    return box;
  };
  const rank = (xp = 0) => {
    const r = rankOf(journal.xp),
      box = el('div', 'rank'),
      bar = el('i');
    bar.style.setProperty('--part', String(r.part));
    box.append(
      el('b', '', `Ты ${r.name.toLowerCase()}`),
      ...(journal.cash ? [el('em', '', `${word().account} ${cash(journal.cash)}`)] : []),
      bar,
      el(
        'small',
        '',
        `${xp ? `+${xp} опыта` : ''}${xp && r.next ? ', ' : ''}${r.next ? `ещё ${r.left} до звания «${r.next}»` : ''}`,
      ),
    );
    return box;
  };
  museum.onclick = () => (museum.hidden = true);
  let timer = 0;
  return {
    /* находка всплывает и улетает в копилку */
    relic(id: RelicId, fresh: boolean, paid: number) {
      const q = RELICS[id];
      relic.replaceChildren(
        shot(id),
        el('b', '', q.n),
        el('p', '', q.story),
        el('small', '', `${fresh ? 'Новая находка! ' : ''}Музей купил за ${cash(paid)}`),
      );
      relic.hidden = false;
      relic.classList.remove('fly');
      void relic.offsetWidth;
      relic.classList.add('fly');
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        relic.hidden = true;
        total();
        chest.classList.add('got');
        setTimeout(() => chest.classList.remove('got'), 600);
      }, 2500);
    },
    verdict(v: Verdict | null) {
      verdict.hidden = !v;
      if (!v) return;
      verdict.classList.toggle('lost', !v.won);
      verdict.classList.toggle('left', v.left);
      verdict.classList.toggle('low', v.low);
      const facts = el('ul');
      for (const f of v.facts) facts.append(el('li', '', f));
      const finds = el('div', 'finds');
      finds.append(...v.relics.map(shot));
      const season = el('div', 'season');
      season.append(el('b', '', word().season), ores(), el('p', '', word().seasonText));
      verdict.classList.toggle('closed', v.season);
      verdict.replaceChildren(
        ...(v.season ? [season] : []),
        el('small', '', `${v.contract} · ${v.title}`),
        ...(v.gain ? [el('b', 'gain', `+${cash(v.gain)}`)] : []),
        facts,
        ...(v.relics.length ? [finds] : []),
        bill(v),
        rank(v.xp),
      );
    },
    museum() {
      if (!museum.hidden) {
        museum.hidden = true;
        return;
      }
      const grid = el('div', 'grid');
      for (const id of Object.keys(RELICS) as RelicId[]) {
        const n = journal.relics[id] ?? 0,
          cell = el('figure', n ? '' : 'none');
        cell.append(shot(id), el('figcaption', '', n ? RELICS[id].n : 'Ещё не найдено'));
        if (n > 1) cell.append(el('small', '', `×${n}`));
        grid.append(cell);
      }
      const season = el('div', 'season');
      season.append(
        el(
          'b',
          '',
          journal.stage >= SEASON.length
            ? word().free
            : `${word().contract} ${journal.stage + 1} из ${SEASON.length}`,
        ),
        ores(),
      );
      /* подпись автора: нажатие открывает его страницу и не закрывает копилку */
      const author = el('div', 'author');
      author.append(el('span', '', `Автор игры © ${AUTHOR.year}`));
      for (const a of AUTHOR.links) {
        /* настоящая ссылка: её можно нажать, скопировать и открыть по-своему. Нажатие открывает окно игры */
        const link = el('a', '', `${a.where} ${a.nick}`) as HTMLAnchorElement;
        link.href = a.url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.onclick = (e) => {
          e.stopPropagation();
          e.preventDefault();
          open(a.url);
        };
        author.append(link);
      }
      museum.replaceChildren(rank(), season, grid, author);
      museum.hidden = false;
    },
  };
};
