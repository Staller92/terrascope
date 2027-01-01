/* показание превращается в кривую: место и насколько больше обычного.
   У ERT и IP на графике разрез, а отсюда берётся подпись: сила ответа в столбце и глубины */
import { digits, METRE } from '../content/scale';
import type { Reading, ToolId } from '../core/types';

const made = new WeakMap<Reading, number[][]>();
export const profile = (o: Reading): number[][] => {
  if (!made.has(o)) made.set(o, build(o));
  return made.get(o)!;
};
const build = (o: Reading): number[][] => {
  if (o.id === 'mag' || o.id === 'grav') return o.pts;
  if (o.id === 'soil' || o.id === 'rad')
    return o.pts.map((p: number[]) => [p[0], ...p.slice(1).map((v) => v - 1)]);
  if (o.id !== 'cur' && o.id !== 'ip') return [];
  const line: number[][] = [];
  for (let i = 0; i < o.nx; i++) {
    let best = 0,
      from = 0,
      to = 0,
      seen = 0,
      deep = 0;
    for (let j = 3; j < o.ny; j++) {
      const v = o.v[j * o.nx + i];
      if (v !== v) continue;
      seen++;
      deep = j * o.st;
      if (Math.abs(v) > Math.abs(best)) best = v;
    }
    for (let j = 3; j < o.ny; j++)
      if (o.v[j * o.nx + i] / best > 0.68) {
        from ||= j * o.st;
        to = j * o.st;
      }
    if (seen > 9)
      line.push([o.gx + i * o.st, Math.abs(best) < 0.2 ? best * 0.5 : best, from, to, deep]);
  }
  return line;
};

/* что прибор показал в этом месте. Берём последний снимок, который его накрыл,
   а у ERT и IP тот, что достал здесь глубже: у края съёмка видит только верх */
export const pick = (readings: Reading[], id: ToolId, x: number): number[] | null => {
  let found: number[] | null = null;
  for (let i = readings.length - 1; i >= 0; i--) {
    const o = readings[i];
    if (o.id !== id) continue;
    let best: number[] | null = null,
      near = 26;
    for (const p of profile(o)) {
      const d = Math.abs(p[0] - x);
      if (d < near) {
        near = d;
        best = p;
      }
    }
    if (!best) continue;
    if (id !== 'cur' && id !== 'ip') return best;
    if (!found || best[4] > found[4]) found = best;
  }
  return found;
};
/* какой элемент выше всех */
export const topElement = (p: number[]) =>
  p.slice(1).reduce((b, v, i) => (v > p[1 + b] ? i : b), 0);

/* в этих пределах кривая гуляет и без находки: так ведёт себя пустая порода. Полосу рисует и график */
export const ORDINARY = { mag: 40, grav: 0.12 };
/* одно слово к числу: выделяется или нет. Что именно под кривой, прибор не знает и не говорит */
const level = (v: number, usual: number, [none, up, down]: string[]) => {
  const a = Math.abs(v) / usual;
  return a < 1 ? none : `${a < 2.5 ? 'чуть ' : a > 7 ? 'намного ' : ''}${v > 0 ? up : down}`;
};
const sign = (v: number, t: string) => (v > 0 ? '+' : v < 0 ? '−' : '') + t;
const times = (v: number) => '×' + (v + 1).toFixed(1).replace('.', ',');
/* глубину прибор знает только примерно, поэтому это всегда промежуток */
const down = (d: number) => Math.floor((d * METRE) / 100) * 100;
const depths = (a: number, b: number) =>
  `${digits(down(a))}–${digits(Math.max(down(a) + 100, Math.ceil((b * METRE) / 100) * 100))} м`;
/* «пусто» честно только до той глубины, куда съёмка достала в этом месте */
const round = (d: number) => digits(down(d));
/* на каких глубинах вернулось заметное эхо. Округлено до 100 м: точнее по волне не скажешь */
const echoes = (readings: Reading[], x: number) => {
  const o = readings.findLast((q) => q.id === 'snd' && x >= q.a && x <= q.b);
  if (!o) return '';
  const found = new Map<number, number>();
  for (const l of o.lines as { s: number; p: number[][] }[]) {
    if (l.s < 0.32 || x < l.p[0][0] || x > l.p[l.p.length - 1][0]) continue;
    const q = l.p.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)),
      d = Math.round((q[2] * METRE) / 100) * 100;
    found.set(d, Math.max(l.s, found.get(d) ?? 0));
  }
  /* места на четыре числа: называем самые громкие, самая яркая линия в списке всегда */
  const list = [...found]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([d]) => d)
    .sort((a, b) => a - b);
  return list.length ? `эхо ≈ ${list.map(digits).join(', ')} м` : 'эха нет';
};
/* то же самое словами: для подписи слоя под курсором */
export const say = (readings: Reading[], id: ToolId, x: number | null) => {
  if (id === 'snd') return x === null ? '' : echoes(readings, x);
  const q = x === null ? null : pick(readings, id, x);
  if (!q) return '';
  const v = q[1];
  switch (id) {
    case 'mag':
      return `${level(v, ORDINARY.mag, ['обычный фон', 'выше фона', 'ниже фона'])}, ${sign(Math.round(v), `${digits(Math.abs(v))} нТл`)}`;
    case 'grav':
      return `${level(v, ORDINARY.grav, ['как вокруг', 'плотнее соседей', 'легче соседей'])}, ${sign(Math.round(v * 100), `${Math.abs(v).toFixed(2).replace('.', ',')} мГал`)}`;
    case 'cur':
      return Math.abs(v) < 0.2
        ? `до ${round(q[4])} м обычно`
        : `${v > 0 ? 'проводит' : 'не проводит'}, ${depths(q[2], q[3])}`;
    case 'ip':
      return v < 0.17 ? `до ${round(q[4])} м нет заряда` : `заряд, ${depths(q[2], q[3])}`;
    case 'soil':
      return v < 0.45 ? 'пусто' : times(v);
    case 'rad': {
      const k = topElement(q);
      return q[k + 1] < 0.4 ? 'обычно' : `${['уран', 'торий', 'калий'][k]} ${times(q[k + 1])}`;
    }
    default:
      return '';
  }
};
