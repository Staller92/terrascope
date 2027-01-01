/* всё, что лежит поверх земли: прицел с кнопкой заказа, след курсора, имена слоёв и метки глубины.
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
  deep: string;
  place: string;
  tone: string;
  /* у плана скважины своя подпись: прицел уступает ей место */
  quiet: boolean;
  /* курсор мыши: тонкий след, чтобы сравнивать места, не трогая прицел */
  ghost: Dot | null;
  /* что можно заказать прямо здесь. Пусто: прибор не выбран */
  order: { text: string; price: string; off: boolean } | null;
  /* это место мерили уже два прибора: подпись зовёт в сводку */
  brief: string;
  floor: number;
  /* ниже этого подпись с кнопкой не опускается */
  limit: number;
  depthY: (d: number) => number;
  layers: { name: string; y: number }[];
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
};
export const createSight = (
  root: HTMLElement,
  dock: HTMLElement,
  onOrder: () => void,
  onBrief: () => void,
) => {
  const line = el('div', 'cursor'),
    ghost = el('div', 'ghost'),
    spot = el('div', 'spot'),
    note = el('div', 'note'),
    where = el('div', 'where'),
    deep = el('b'),
    place = el('small'),
    more = el('i'),
    order = el('button', 'order'),
    what = el('b'),
    price = el('span'),
    scale = el('div', 'scale');
  where.append(deep, place, more);
  where.onclick = () => !more.hidden && onBrief();
  order.append(what, price);
  order.onclick = onOrder;
  note.append(where, order);
  const marks = [500, 1000, 1500, 2000].map((v) => {
    const m = el('span', '', `${digits(v)} м`);
    scale.append(m);
    return { m, d: v / METRE };
  });
  const names = Array.from({ length: 5 }, () => {
    const e = el('em');
    e.hidden = true;
    scale.append(e);
    return e;
  });
  const move = (e: HTMLElement, p: Dot) =>
    (e.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`);
  const stand = (e: HTMLElement, p: Dot | null, floor: number) => {
    e.hidden = !p || p.y > floor;
    if (!p || e.hidden) return;
    move(e, p);
    e.style.height = `${Math.max(0, floor - p.y)}px`;
  };
  /* где сейчас стоит подпись прицела и докуда справа доходят имена слоёв */
  let box: (Dot & { w: number; h: number }) | null = null;
  const NAME = 130;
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
      const home = matchMedia('(max-width: 660px), (max-height: 500px)').matches ? dock : note;
      if (order.parentElement !== home) home.append(order);
      if (!by || v.quiet) order.hidden = true;
      if (by && !v.quiet) {
        deep.textContent = v.deep;
        deep.hidden = !v.deep;
        place.textContent = v.place;
        more.textContent = v.brief;
        more.hidden = !v.brief;
        where.classList.toggle('more', !!v.brief);
        order.hidden = !v.order;
        if (v.order) {
          what.textContent = v.order.text;
          price.textContent = v.order.price;
          price.hidden = !v.order.price;
          order.disabled = v.order.off;
        }
        const w = note.offsetWidth,
          h = note.offsetHeight,
          put = (p: Dot) => {
            move(note, p);
            box = { ...p, w, h };
          },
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
          const right = by.x + 30 + w < innerWidth - 8;
          put({
            x: fit(right ? by.x + 30 : by.x - 30 - w),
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
      /* на узком экране фраза внизу занимает всю ширину: имя слоя под неё не залезает */
      const end = innerWidth < 760 ? v.limit - 12 : v.floor - 14,
        /* имя слоя не прячется под прицелом и его подписью: у левого края уступает им место */
        under = (y: number) =>
          (!!at && at.x < NAME && Math.abs(at.y - y) < 32) ||
          (!!box && !note.hidden && box.x < NAME && y > box.y - 12 && y < box.y + box.h + 12);
      if (note.hidden) box = null;
      names.forEach((e, i) => {
        const l = v.layers[i],
          y = l?.y ?? -1;
        e.hidden = !l || y > end || y < 120 || under(y);
        if (e.hidden) return;
        if (e.textContent !== l.name) e.textContent = l.name;
        e.style.transform = `translateY(${y}px)`;
      });
      for (const { m, d } of marks) {
        const y = v.depthY(d);
        m.hidden = y > Math.min(v.floor - 72, end) || y < 90;
        m.style.transform = `translateY(${y}px)`;
      }
    },
  };
};
