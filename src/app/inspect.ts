/* ═══ ОСМОТР ═══ что игрок видит в том месте, куда нажал: след, находка, камни на земле или сама порода.
   Смотреть можно сколько угодно, денег это не стоит. Берёт только то, что и так нарисовано на экране */
import { ORES } from '../content/ores';
import { RELICS } from '../content/relics';
import { ROCKS } from '../content/rocks';
import { cash } from '../content/scale';
import { TOOLS } from '../content/tools';
import { TWINS } from '../content/hazards';
import { MARKS } from '../core/marks';
import type { HazardId, OreId, Session } from '../core/types';
import { EFFORT } from '../skins/wall';
import { skin } from '../skins/skin';
import type { Row, Seen } from '../ui/look';
import type { Spot } from '../ui/glints';
import { seat } from '../view/inrock';
import type { Show } from '../view/show';
import { onGround, signAt } from '../view/signs';
import type { Stage } from '../view/stage';

const FREE = 'Осмотр, бесплатно';
/* «Рыжие камни: так ржавеет железо» → имя и рассказ */
const halves = (t: string) => {
  const i = t.indexOf(':'),
    rest = t.slice(i + 1).trim();
  return i < 0 ? ['', t] : [t.slice(0, i), `${rest[0].toUpperCase()}${rest.slice(1)}.`];
};
type Find = { key: string; card: Seen; x: number; y: number; wide: number };
const low = (t: string) => `${t[0].toLowerCase()}${t.slice(1)}`;
/* чей это след, своей руды или чужой, и каким прибором его проверить. Всё это есть в задании: недра тут ни при чём */
const whose = (k: string, mine: OreId): Row[] => {
  const o = (Object.keys(ORES) as OreId[]).find((id) => ORES[id].sign === k);
  if (!o) return [];
  if (o !== mine) return [['Руда', `${ORES[o].what}, ты ищешь другое`, 'off']];
  const [tell, by] = skin().brief[o].tells[0];
  return [
    ['Руда', `${ORES[o].what}, её ты и ищешь`, 'own'],
    ['Чем проверить', `${skin().name[by] ?? TOOLS[by].n}: ${low(tell)}`],
  ];
};
/* примета недр: чем то, что под ней, грозит буру, и не путают ли его с рудой из задания. Что там на самом деле, карточка не знает */
const under = (k: string, mine: OreId): Row[] => {
  const type = (Object.keys(MARKS) as HazardId[]).find((t) => MARKS[t] === k),
    m = skin().mark[k];
  if (!type || !m) return [];
  const twin = TWINS[mine].find((t) => t.t === type);
  return [
    ['Для бура', m.risk],
    twin ? ['Твоя задача', twin.why, 'own'] : ['Чем проверить', m.check],
  ];
};
/* бывает ли руда из задания в таком слое: это знает учебник, а не участок */
const homeIn = (layer: number, mine: OreId): Row => {
  const h = skin().home[mine],
    here = h.any ?? h.in?.[layer];
  return [ORES[mine].n, here ?? skin().word.away, here ? 'own' : 'off'];
};

export const createInspect = (d: {
  stage: Stage;
  show: Show;
  session: () => Session;
  /* куда положить увеличенный кусочек стены */
  glass: HTMLCanvasElement;
}) => {
  let looks = 0;
  const seen = new Set<string>(),
    close = <T extends { x: number }>(all: T[], x: number) =>
      all.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  const rockAt = (x: number, y: number) => {
    const tops = d.show.column(x);
    if (!tops || y < tops[0]) return -1;
    return tops.findLastIndex((t) => t <= y);
  };
  const find = (x: number, depth: number): Find | null => {
    const s = d.session();
    if (x < 0 || x > s.W) return null;
    const y = s.ground(x) + depth,
      sign = depth < 25 ? signAt(s, x, depth) : null;
    if (sign) {
      const [name, text] = halves(skin().sign[sign]),
        q = close(
          onGround(s).filter((g) => g.k === sign),
          x,
        );
      return {
        key: `sign${q.x}`,
        card: {
          kind: FREE,
          name,
          text,
          rows: [...whose(sign, s.mineral), ...under(sign, s.mineral)],
        },
        x: q.x,
        y: s.ground(q.x) - 14,
        wide: 190,
      };
    }
    if (depth <= 0) return null;
    const c = d.show.clue(x, y),
      column = d.show.column,
      layer = rockAt(x, y);
    if (layer < 0) return null;
    const inside: [string, string] = ['Лежит в породе', ROCKS[layer].n.toLowerCase()];
    if (c?.trace) {
      const [name, text] = halves(skin().stain[c.trace]),
        q = close(
          s.traces.filter((t) => t.sign === c.trace),
          x,
        );
      return {
        key: `trace${q.x}`,
        card: { kind: FREE, name, text, rows: [inside, ...whose(c.trace, s.mineral)] },
        x: q.x,
        y: seat((v) => column(v)!, q).y,
        wide: q.r * 2.7,
      };
    }
    if (c?.fossil) {
      const r = RELICS[c.fossil],
        q = close(
          s.fossils.filter((f) => f.id === c.fossil && !f.gone),
          x,
        );
      return {
        key: `fossil${q.x}`,
        card: {
          kind: FREE,
          name: r.n,
          text: `${r.story}.`,
          rows: [inside, ['Музей заплатит', cash(r.v)]],
        },
        x: q.x,
        y: seat((v) => column(v)!, q).y,
        wide: q.w * 1.25,
      };
    }
    const rock = ROCKS[layer],
      w = skin().rock[rock.t];
    return {
      key: '',
      card: {
        kind: FREE,
        name: rock.n,
        text: `${w.is} ${w.look}`,
        rows: [
          homeIn(layer, s.mineral),
          ['Бурить', EFFORT.find(([h]) => rock.h <= h)![1]],
          ['Магнитка', w.magnet],
          ['Бывает внутри', w.holds],
        ],
      },
      x,
      y,
      wide: 150,
    };
  };
  return {
    /* есть ли под курсором что-то особенное, а не просто порода */
    odd(x: number, depth: number) {
      return !!find(x, depth)?.key;
    },
    look(x: number, depth: number): Seen | null {
      const f = find(x, depth);
      if (!f) return null;
      if (f.key) seen.add(f.key);
      looks++;
      d.stage.loupe(f.x, f.y, f.wide, d.glass);
      return f.card;
    },
    forget: () => seen.clear(),
    /* сколько раз игрок что-то рассмотрел с начала игры */
    count: () => looks,
    /* что ещё не рассматривали: там иногда вспыхивает искра */
    spots(): Spot[] {
      const s = d.session(),
        column = (x: number) => d.show.column(x)!,
        put = (key: string, x: number, y: number) => ({ key, ...d.stage.toScreen(x, y) });
      return [
        ...s.traces.map((q) => put(`trace${q.x}`, q.x, seat(column, q).y)),
        ...s.fossils.filter((q) => !q.gone).map((q) => put(`fossil${q.x}`, q.x, seat(column, q).y)),
        ...onGround(s).map((q) => put(`sign${q.x}`, q.x, s.ground(q.x) - 12)),
      ].filter((q) => !seen.has(q.key));
    },
  };
};
