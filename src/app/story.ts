/* что дала пустая скважина. Только то, что буровик видел сам: керн, глубина и встречи по пути.
   Где руда, отсюда не узнать, но узнать, где её точно нет, можно */
import { digits, metres } from '../content/scale';
import { SENSE } from '../content/sense';
import type { Reading } from '../core/types';
import type { Say } from '../ui/hud';
import { loudAt } from './versions';

export interface Met {
  k: 'water' | 'void' | 'hard' | 'graphite' | 'thor';
  /* на какой глубине, уже словами */
  deep: string;
}
/* встреча объясняет, кого слышали приборы: так двойник перестаёт быть загадкой */
const WHO: Record<Met['k'], string> = {
  water: 'была вода. Ток она проводит не хуже руды',
  void: 'была пустота. Ток через неё не идёт, как через нефть',
  hard: 'был базальт. Он магнитит и тяжёлый, как железо',
  graphite: 'был графит. Он проводит ток и держит заряд, как медь',
  thor: 'был гранит с торием. Он светит, но урана в нём нет',
};
/* слабее этого следов в керне глазом не видно. Их нет, значит руда дальше: расстояние берём с запасом на пятнистость керна */
export const TRACE = 0.12;
export const CLEAR = Math.floor(metres(SENSE.halo * (1 - TRACE / 0.82)) / 50) * 50;
export type Sign = { s: number; ore: number };
export const richer = (a: Sign, all: Sign[]) => all.reduce((x, q) => (q.ore > x.ore ? q : x), a);

export const learned = (best: Sign, deep: string, met: Met[], ore: string): Say => {
  const last = met[met.length - 1];
  return {
    head: `До ${deep} м пусто`,
    text:
      best.ore < TRACE
        ? `В керне ни крупинки: ближе ${digits(CLEAR)} м от скважины руды нет.`
        : `На ${digits(metres(best.s))} м в керне вкрапления: ${ore} где-то рядом.`,
    tail: last ? `На ${last.deep} м ${WHO[last.k]}.` : '',
  };
};
/* видел ли игрок что-нибудь на графике над этим местом */
export const heardAt = (x: number) => (o: Reading) => loudAt(o, x);
