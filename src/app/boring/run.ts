/* ═══ БУРОВАЯ: ОБЩЕЕ ═══ что происходит со скважиной на экране прямо сейчас и чем пользуются все части буровой */
import type { Bore, BoreRoute, Point, RelicId, Session, ToolId } from '../../core/types';
import { HAZARDS } from '../../content/hazards';
import { ORES } from '../../content/ores';
import { ROCKS } from '../../content/rocks';
import { digits, metres } from '../../content/scale';
import { TOOLS } from '../../content/tools';
import type { Journal } from '../../meta/journal';
import { skin } from '../../skins/skin';
import type { Verdict } from '../../ui/card';
import type { HudState, Say } from '../../ui/hud';
import type { Show } from '../../view/show';
import type { Stage } from '../../view/stage';
import type { Met, Sign } from '../story';

export type Group = HudState['groups'][number];
export type Tool = Group['tools'][number];
export type Phase = 'off' | 'plan' | 'run' | 'ask' | 'scene';
export const MAX_BENDS = 3;
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const wait = (stage: Stage, s: number) => stage.tween(s, () => {}).done;
/* как зовут то, что под долотом */
export const rockName = (c: number | string) =>
  typeof c === 'number' ? ROCKS[c].n : ((HAZARDS as any)[c]?.n ?? (ORES as any)[c]?.n ?? String(c));

/* что буровой нужно от экрана */
export interface Deps {
  stage: Stage;
  show: Show;
  journal: Journal;
  session: () => Session;
  message: (t: Say) => void;
  /* одно слово на весь экран */
  shout: (t: string) => void;
  draw: () => void;
  /* развязка: графики сворачиваются, чтобы руду было видно */
  unveil: () => void;
  relic: (id: RelicId, fresh: boolean, paid: number) => void;
  verdict: (v: Verdict) => void;
  /* как называется контракт, который сейчас идёт */
  contract: () => string;
  /* номер этого контракта на доске */
  task: () => number;
  /* анонимный счёт событий: скважина и итог контракта */
  track?: (event: string, data?: Record<string, string | number | boolean>) => void;
}
/* состояние одно на все части буровой: план, спуск, развилки и развязки читают и меняют его */
export const newRun = () => ({
  phase: 'off' as Phase,
  x0: 0,
  /* игрок сам поставил вышку: за целью она больше не ездит */
  ownRig: false,
  aims: [] as Point[],
  route: null as BoreRoute | null,
  B: null as Bore | null,
  asks: [] as Tool[],
  deeds: new Map<string, () => void>(),
  /* игрок потянул линию на развилке */
  changed: false,
  fast: false,
  hold: 0,
  pace: 0,
  tall: 300,
  tubes: 0,
  /* в какой породе сейчас долото. -1: ещё не начали */
  bed: -1,
  warm: 0,
  title: '',
  /* самое богатое место керна, вместе с брошенными стволами */
  rich: { s: 0, ore: 0 } as Sign,
  /* что встретили по пути: после пустой скважины это и есть добыча */
  met: [] as Met[],
});
export type Run = ReturnType<typeof newRun>;
export interface Ctx {
  d: Deps;
  st: Run;
  stage: Stage;
  show: Show;
  S: () => Session;
  /* имя прибора в середине фразы */
  called: (id: ToolId) => string;
  /* глубина долота словами */
  depth: () => string;
}
export const contextOf = (d: Deps): Ctx => {
  const st = newRun(),
    S = () => d.session();
  return {
    d,
    st,
    stage: d.stage,
    show: d.show,
    S,
    called: (id) => {
      const n = skin().name[id] ?? TOOLS[id].n;
      return n === n.toUpperCase() ? n : n.toLowerCase();
    },
    depth: () => digits(metres(st.B!.tip.y - S().ground(st.B!.tip.x))),
  };
};
