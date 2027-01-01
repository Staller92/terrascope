/* керн: столбик породы, который только что подняли. Главный прибор на буровой:
   вкрапления гуще значит руда ближе, мокрый значит рядом вода */
import type { Bore } from '../core/types';
import { hash01 } from '../core/math';
import { skin } from '../skins/skin';

const TILE = ['rock/soil', 'rock/clay', 'rock/sand', 'rock/shale', 'rock/lime', 'rock/basalt'];
const BODY: Record<string, string> = {
  hard: 'ore/hard',
  graphite: 'ore/graphite',
  thor: 'ore/thor',
  iron: 'ore/iron',
  copper: 'ore/copper',
  oil: 'ore/oil',
  diamond: 'ore/diamond',
  gold: 'ore/gold',
  uranium: 'ore/uranium',
};
const pics = new Map<string, HTMLImageElement>();
const pic = (id: string) => {
  let p = pics.get(id);
  if (!p) {
    p = new Image();
    p.src = `${import.meta.env.BASE_URL}${skin().art[id] ?? id}.webp`;
    pics.set(id, p);
  }
  return p.complete && p.naturalWidth ? p : null;
};
/* картинки нужны к первой скважине, а не после неё */
export const loadCore = () => [...TILE, ...Object.values(BODY)].forEach(pic);

export const createCore = (canvas: HTMLCanvasElement, name: (c: number | string) => string) => {
  const cx = canvas.getContext('2d')!;
  return (B: Bore, tone: string) => {
    const box = canvas.getBoundingClientRect(),
      dpr = Math.min(2, devicePixelRatio),
      W = box.width,
      H = box.height,
      w = 46;
    if (H < 60) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);
    const k = 1.5,
      Y = (s: number) => H - 6 - (B.s - s) * k,
      top = Math.max(2, Y(0));
    cx.save();
    cx.beginPath();
    cx.roundRect(1, top, w, H - 6 - top, 7);
    cx.fillStyle = '#0a0807';
    cx.fill();
    cx.clip();
    for (const c of B.core) {
      const y0 = Y(c.s0),
        y1 = Y(c.s1);
      if (y1 < 0) continue;
      const img = pic(typeof c.c === 'number' ? TILE[c.c] : (BODY[c.c] ?? 'rock/basalt'));
      if (img) {
        const q = cx.createPattern(img, 'repeat')!,
          z = typeof c.c === 'number' ? 0.3 : 0.42;
        q.setTransform(new DOMMatrix([z, 0, 0, z, (c.s0 * 7) % 200, Y(0)]));
        cx.fillStyle = q;
      } else cx.fillStyle = '#7a6a58';
      cx.fillRect(1, y0, w, y1 - y0 + 0.6);
      if (c.c === 'water' || c.c === 'void') {
        cx.fillStyle = c.c === 'water' ? 'rgba(20,120,160,.75)' : 'rgba(0,0,0,.85)';
        cx.fillRect(1, y0, w, y1 - y0 + 0.6);
      }
    }
    for (const q of B.signs) {
      const y = Y(q.s);
      if (y < -10) continue;
      if (q.wet > 0.05) {
        cx.fillStyle = `rgba(40,150,200,${0.6 * q.wet})`;
        cx.fillRect(1, y - 9, w, 9.5);
      }
      if (q.ore > 0.06 && q.ore < 1) {
        const n = Math.ceil(q.ore * 7),
          seed = Math.round(q.s);
        for (let i = 0; i < n; i++) {
          const x = 5 + hash01(seed, i) * (w - 8),
            v = y - hash01(seed, i + 40) * 9,
            r = 1 + 2.2 * hash01(seed, i + 80) * (0.4 + q.ore);
          cx.fillStyle = tone;
          cx.beginPath();
          cx.moveTo(x, v - r * 1.3);
          cx.lineTo(x + r, v);
          cx.lineTo(x, v + r);
          cx.lineTo(x - r, v - 0.2);
          cx.fill();
          cx.fillStyle = 'rgba(255,255,255,.85)';
          cx.fillRect(x - 0.6, v - r * 0.7, 1.1, 1.1);
        }
      }
    }
    /* круглый бок: свет слева, тень по краям */
    const g = cx.createLinearGradient(1, 0, w + 1, 0);
    g.addColorStop(0, 'rgba(0,0,0,.72)');
    g.addColorStop(0.26, 'rgba(255,236,205,.2)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.78)');
    cx.fillStyle = g;
    cx.fillRect(0, 0, w + 2, H);
    cx.restore();
    /* названия у начала каждого пласта */
    cx.font = '500 12.5px system-ui, sans-serif';
    cx.textAlign = 'left';
    let low = H + 20;
    for (let i = B.core.length - 1; i >= 0; i--) {
      const c = B.core[i],
        /* то, что под долотом сейчас, подписано всегда, даже если вошли в него только что */
        a = Math.min(i === B.core.length - 1 ? H - 6 : 1e9, Math.max(top + 10, Y(c.s0) + 12));
      if (Y(c.s1) < 14 || low - a < 17 || a > H - 4) continue;
      low = a;
      cx.strokeStyle = 'rgba(8,6,5,.85)';
      cx.lineWidth = 3.5;
      cx.lineJoin = 'round';
      cx.strokeText(name(c.c), w + 9, a);
      cx.fillStyle = i === B.core.length - 1 ? '#fff6e8' : 'rgba(255,246,232,.62)';
      cx.fillText(name(c.c), w + 9, a);
    }
  };
};
