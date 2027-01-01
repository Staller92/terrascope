/* карточка осмотра: лупа и что видно под ней. Ничего не стоит и ничего не решает за игрока */
export interface Seen {
  kind: string;
  name: string;
  text: string;
  /* третьим словом тон строки: own это про твою руду, off не про неё */
  rows: Row[];
  /* карточка без лупы: сводке нечего увеличивать */
  plain?: boolean;
}
export type Row = [string, string] | [string, string, 'own' | 'off'];
const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
export const createLook = (root: HTMLElement) => {
  const card = el('div', 'card look'),
    glass = document.createElement('canvas'),
    words = el('div', 'words'),
    list = el('dl');
  glass.width = glass.height = 216;
  card.hidden = true;
  card.setAttribute('role', 'status');
  card.append(glass, words, list);
  card.onclick = () => (card.hidden = true);
  root.append(card);
  return {
    /* сюда сцена кладёт увеличенный кусочек стены */
    glass,
    /* at: где стоит прицел. Карточка встаёт с другой стороны, чтобы его не закрыть */
    show(v: Seen | null, at: { x: number; y: number } = { x: 0, y: 0 }) {
      card.hidden = !v;
      if (!v) return;
      words.replaceChildren(el('small', '', v.kind), el('b', '', v.name), el('p', '', v.text));
      list.replaceChildren(
        ...v.rows.map(([a, b, tone]) => {
          const r = el('div', tone ?? '');
          r.append(el('dt', '', a), el('dd', '', b));
          return r;
        }),
      );
      card.classList.toggle('plain', !!v.plain);
      card.classList.toggle('left', at.x >= innerWidth / 2);
      card.classList.remove('up', 'over');
      const aside = innerHeight <= 500 && innerWidth >= 561;
      if (innerWidth > 660 && !aside) return;
      /* телефон прямо: карточка ложится на графики, если они есть. Нет их, а прицел стоит низко: уходит наверх */
      const panel = root.querySelector('.panel')?.clientHeight ?? 0;
      if (panel > card.offsetHeight) card.classList.add('over');
      else card.classList.toggle('up', card.getBoundingClientRect().top < at.y + 34);
    },
    get open() {
      return !card.hidden;
    },
  };
};
