/* всё, что лежит поверх земли: прицел с кнопкой заказа, след курсора и метки глубины.
   Прицел стоит там, куда нажали. Деньги списывает только кнопка заказа. С мышью она стоит у прицела, на телефоне
   внизу, в плашке урока: там её достаёт большой палец, и нажатие на землю в неё не попадёт */
import { digits, METRE } from '../content/scale';

interface Dot {
  x: number;
  y: number;
}
export interface SightView {
  /* где стоит прицел: точка на поверхности и точка в глубине */
  top: Dot | null;
  spot: Dot | null;
  /* что под прицелом: порода или находка. Пусто, если прибор уже выбран */
  name: string;
  deep: string;
  place: string;
  tone: string;
  /* у плана скважины своя подпись: прицел уступает ей место */
  quiet: boolean;
  /* курсор мыши: тонкий след, чтобы сравнивать места, не трогая прицел */
  ghost: Dot | null;
  /* что можно заказать прямо здесь. Пусто: прибор не выбран */
  order: { text: string; price: string; off: boolean } | null;
  floor: number;
  /* ниже этого подпись с кнопкой не опускается */
  limit: number;
  depthY: (d: number) => number;
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
};
/* тот же текст второй раз не пишем: Safari и Telegram на Mac теряют нажатие, если слово под пальцем подменили */
const write = (e: HTMLElement, t: string) => {
  if (e.textContent !== t) e.textContent = t;
};
export const createSight = (root: HTMLElement, dock: HTMLElement, onOrder: () => void) => {
  const line = el('div', 'cursor'),
    ghost = el('div', 'ghost'),
    spot = el('div', 'spot'),
    note = el('div', 'note'),
    where = el('div', 'where'),
    deep = el('b'),
    place = el('small'),
    order = el('button', 'order'),
    what = el('b'),
    price = el('span'),
    scale = el('div', 'scale');
  where.append(deep, place);
  order.append(what, price);
  order.onclick = onOrder;
  note.append(where, order);
  const marks = [500, 1000, 1500, 2000].map((v) => {
    const m = el('span', '', `${digits(v)} м`);
    scale.append(m);
    return { m, d: v / METRE };
  });
  const move = (e: HTMLElement, p: Dot) =>
    (e.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`);
  const stand = (e: HTMLElement, p: Dot | null, floor: number) => {
    e.hidden = !p || p.y > floor;
    if (!p || e.hidden) return;
    move(e, p);
    e.style.height = `${Math.max(0, floor - p.y)}px`;
  };
  const small = matchMedia('(max-width: 660px), (max-height: 500px)');
  let said = '',
    wide = 0,
    tall = 0;
  void document.fonts?.ready.then(() => (said = ''));
  return {
    parts: [scale, ghost, line, spot, note],
    draw(v: SightView) {
      root.style.setProperty('--aim', v.tone);
      stand(line, v.top, v.floor);
      stand(ghost, v.ghost, v.floor);
      const at = v.spot && v.spot.y <= v.floor ? v.spot : null;
      /* под ручку графиков прицел не лезет */
      spot.hidden = !at || at.y > v.floor - (document.querySelector('footer.open') ? 46 : 14);
      if (at) move(spot, at);
      for (const e of [line, spot]) e.classList.toggle('quiet', v.quiet);
      /* подпись живёт сама по себе: прицел может стоять у края, а кнопка должна быть на экране целиком */
      const by = at ?? v.top;
      root.dataset.aim = by && by.x < innerWidth / 2 ? 'left' : 'right';
      note.hidden = !by || v.quiet;
      const home = small.matches ? dock : note;
      if (order.parentElement !== home) home.append(order);
      if (!by || v.quiet) order.hidden = true;
      if (by && !v.quiet) {
        /* прицел ушёл за край земли: глубины на экране нет, остаётся только место */
        const under = at ? v.deep : '';
        write(deep, v.name && at ? v.name : under || v.place);
        write(place, !at ? '' : v.name ? `${under} · ${v.place}` : under ? v.place : '');
        place.hidden = !place.textContent;
        order.hidden = !v.order;
        if (v.order) {
          write(what, v.order.text);
          write(price, v.order.price);
          price.hidden = !v.order.price;
          order.disabled = v.order.off;
        }
        /* размер подписи меняется только вместе со словами: лишний раз браузер не спрашиваем */
        const now = `${note.textContent}|${note.className}|${order.hidden}|${innerWidth}|${innerHeight}`;
        if (now !== said || !wide) {
          said = now;
          wide = note.offsetWidth;
          tall = note.offsetHeight;
        }
        const w = wide,
          h = tall,
          put = (p: Dot) => move(note, p),
          low = v.limit - h - 8,
          fit = (x: number) => Math.max(8, Math.min(innerWidth - w - 8, x));
        /* между шапкой и фразой места не осталось: где стоит прицел, видно по вертикали на графике */
        note.classList.toggle('squeezed', low < 48);
        /* на телефоне прямо подпись встаёт под прицелом, по середине: сбоку для неё нет места */
        if (innerWidth < 480)
          put({
            x: fit(by.x - w / 2),
            y: by.y + 28 > low ? Math.max(48, Math.min(low, by.y - h - 28)) : by.y + 28,
          });
        else {
          /* телефон боком: рядом встаёт карточка породы, подпись чуть отходит от неё */
          const gap = innerHeight <= 500 ? 38 : 30,
            right = by.x + gap + w < innerWidth - 8;
          put({
            x: fit(right ? by.x + gap : by.x - gap - w),
            /* посередине шапка пуста: там подпись может подняться до самого верха */
            y: Math.max(
              by.x > (root.classList.contains('tight') ? 300 : 420) && by.x < innerWidth - 420
                ? 10
                : 64,
              Math.min(low, by.y - 18),
            ),
          });
        }
      }
      /* на узком экране фраза внизу занимает всю ширину: метка глубины под неё не залезает */
      const end = innerWidth < 760 ? v.limit - 12 : v.floor - 14;
      for (const { m, d } of marks) {
        const y = v.depthY(d);
        m.hidden = y > Math.min(v.floor - 72, end) || y < 90;
        m.style.transform = `translateY(${y}px)`;
      }
    },
  };
};
