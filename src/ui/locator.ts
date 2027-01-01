/* локатор: вся долина узкой строкой под шапкой. Силуэт снят с той же картинки, что за окном, рамка показывает,
   какой кусок сейчас на экране, цветные чёрточки: где уже мерили, стерженьки: где бурили.
   Появляется, пока долину листают, и тает сам: места на экране он не занимает */
import { place } from '../content/scale';
import type { Session } from '../core/types';
import { skin } from '../skins/skin';

export interface Where {
  session: Session;
  center: number;
  span: number;
  /* где стоит прицел */
  aim: number | null;
  /* прогулка: долина видна дальше участка, вместе с водопадом и озером */
  stroll: boolean;
}
const H = 46,
  LINE = 27,
  /* картинка леса и реки шириной 4000 единиц едет медленнее земли: src/view/land.ts */
  WIDE = 4000,
  MOVE = 0.45,
  EDGE = 1980,
  STAY = 1100;
/* верх леса в каждой точке картинки, от 0 до 1 */
const outline = (img: HTMLImageElement) => {
  const n = 500,
    h = 60,
    c = document.createElement('canvas');
  c.width = n;
  c.height = h;
  const cx = c.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(img, 0, 0, n, h);
  const d = cx.getImageData(0, 0, n, h).data;
  return Array.from({ length: n }, (_, x) => {
    let y = 0;
    while (y < h && d[(y * n + x) * 4 + 3] < 90) y++;
    return 1 - y / h;
  });
};
export const createLocator = (root: HTMLElement) => {
  const box = document.createElement('canvas'),
    cx = box.getContext('2d')!,
    img = new Image();
  box.className = 'locator';
  box.setAttribute('aria-hidden', 'true');
  root.append(box);
  let top: number[] = [],
    seen = 0,
    key = '',
    timer = 0;
  img.onload = () => {
    try {
      top = outline(img);
    } catch {
      /* картинку не дали прочитать: останется ровная линия */
    }
  };
  img.src = `${import.meta.env.BASE_URL}${skin().art['land/mid'] ?? 'land/mid'}.webp`;
  return {
    /* долину тронули: показать и завести таймер заново */
    wake(stay = STAY) {
      seen = performance.now();
      box.classList.add('on');
      clearTimeout(timer);
      timer = window.setTimeout(() => box.classList.remove('on'), stay);
    },
    draw(q: Where) {
      if (!seen || (!box.classList.contains('on') && performance.now() - seen > 3000)) return;
      const s = q.session,
        w = box.clientWidth,
        dpr = Math.min(2, devicePixelRatio),
        next = [
          w,
          q.center.toFixed(0),
          q.span.toFixed(0),
          q.aim,
          q.stroll,
          s.seed,
          s.readings.length,
          s.holes.length,
          top.length,
        ].join();
      if (next === key || w < 40) return;
      key = next;
      box.width = Math.round(w * dpr);
      box.height = Math.round(H * dpr);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, w, H);
      const from = q.stroll ? s.W / 2 - EDGE : 0,
        to = q.stroll ? s.W / 2 + EDGE : s.W,
        X = (x: number) => ((x - from) / (to - from)) * w,
        /* что за окном, когда камера стоит в этой точке. Рельеф растянут: маленький холм виден и здесь */
        raw = Array.from({ length: (w >> 1) + 2 }, (_, i) => {
          const x = from + ((i * 2) / w) * (to - from),
            u = ((x - s.W / 2) * MOVE) / WIDE + 0.5,
            n = Math.round(u * top.length);
          let sum = 0;
          for (let k = -3; k <= 3; k++)
            sum += top[Math.min(top.length - 1, Math.max(0, n + k))] ?? 0.3;
          return sum / 7;
        }),
        low = Math.min(...raw),
        tall = Math.max(0.05, Math.max(...raw) - low),
        high = (i: number) => 5 + (18 * (raw[i] - low)) / tall,
        a = Math.max(0, X(q.center - q.span / 2)),
        b = Math.min(w, X(q.center + q.span / 2));
      const ridge = () => {
          cx.beginPath();
          raw.forEach((_, n) => cx[n ? 'lineTo' : 'moveTo'](n * 2, LINE - high(n)));
        },
        hills = (fill: string, line: string) => {
          ridge();
          cx.lineTo(w + 2, LINE);
          cx.lineTo(0, LINE);
          cx.closePath();
          cx.fillStyle = fill;
          cx.fill();
          ridge();
          cx.strokeStyle = line;
          cx.stroke();
        };
      cx.lineJoin = 'round';
      cx.lineWidth = 1;
      hills('rgba(20,16,13,.34)', 'rgba(255,244,228,.5)');
      /* кусок на экране горит ярче */
      cx.save();
      cx.beginPath();
      cx.rect(a, 0, b - a, LINE);
      cx.clip();
      cx.lineWidth = 1.7;
      hills('rgba(255,236,205,.3)', '#fff8ec');
      cx.restore();
      cx.fillStyle = 'rgba(255,244,228,.5)';
      cx.fillRect(0, LINE, w, 1);
      cx.fillStyle = '#ffc04a';
      cx.fillRect(a, LINE - 0.5, b - a, 2.5);
      /* следы работы: чёрточка своего цвета на каждый прибор, стерженёк на скважину */
      s.readings.forEach((o) => {
        const half = Math.max(o.half, 30);
        cx.fillStyle = skin().tone[o.id];
        cx.fillRect(X(o.x - half), LINE + 4, Math.max(3, X(o.x + half) - X(o.x - half)), 2);
      });
      cx.fillStyle = '#fff6e8';
      for (const h of s.holes) cx.fillRect(X(h.pts[0][0]) - 1, LINE, 2, 9);
      if (q.aim !== null && !q.stroll) {
        cx.beginPath();
        cx.arc(X(q.aim), LINE + 1, 2.8, 0, 7);
        cx.fill();
      }
      cx.font = '500 11px system-ui, sans-serif';
      cx.textAlign = 'center';
      cx.shadowColor = '#000';
      cx.shadowBlur = 5;
      if (q.stroll)
        /* ориентиры: имя стоит там, где камера видит само место */
        for (const m of Object.values(skin().places)) {
          const x = Math.min(w - 26, Math.max(30, X(s.W / 2 + ((m.at - 0.5) * WIDE) / MOVE)));
          cx.fillStyle = x > a && x < b ? '#fff' : 'rgba(255,246,232,.7)';
          cx.fillText(m.name, x, H - 4);
        }
      else {
        cx.fillStyle = 'rgba(255,246,232,.75)';
        cx.textAlign = 'left';
        cx.fillText('0', 0, H - 4);
        cx.textAlign = 'right';
        cx.fillText(place(s.W), w, H - 4);
        cx.textAlign = 'center';
        cx.fillStyle = '#fff';
        cx.fillText(place(q.center), Math.min(w - 62, Math.max(30, (a + b) / 2)), H - 4);
      }
      cx.shadowBlur = 0;
    },
  };
};
