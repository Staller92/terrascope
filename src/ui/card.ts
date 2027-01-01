/* карточки поверх земли: находка, итог задачи и копилка */
import type { RelicId } from '../core/types';
import { RELICS } from '../content/relics';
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
export interface Verdict {
  won: boolean;
  title: string;
  gain: number;
  facts: string[];
  relics: RelicId[];
  xp: number;
  /* где встать, чтобы не закрыть буровую и руду */
  left: boolean;
  low: boolean;
}
export const createCards = (root: HTMLElement, chest: HTMLElement, journal: Journal) => {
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
  const rank = (xp = 0) => {
    const r = rankOf(journal.xp),
      box = el('div', 'rank'),
      bar = el('i');
    bar.style.setProperty('--part', String(r.part));
    box.append(
      el('b', '', `Ты ${r.name.toLowerCase()}`),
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
      verdict.replaceChildren(
        el('small', '', v.title),
        ...(v.gain ? [el('b', 'gain', `+${cash(v.gain)}`)] : []),
        facts,
        ...(v.relics.length ? [finds] : []),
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
      museum.replaceChildren(rank(), grid);
      museum.hidden = false;
    },
  };
};
