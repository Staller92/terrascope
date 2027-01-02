/* ═══ ИГРА: ОБЩЕЕ ═══ что сейчас на экране, части, из которых игра собрана, и то, что они делают друг для друга.
   Один такой предмет на всю игру: его создаёт main.ts, остальные файлы src/app читают и меняют */
import type { Session, ToolId } from '../core/types';
import type { Journal } from '../meta/journal';
import type { Camp, watchCamp } from '../meta/camp';
import type { createAbout } from '../ui/about';
import type { createBoard } from '../ui/board';
import type { createBrief, Terms } from '../ui/brief';
import type { createHello } from '../ui/hello';
import type { createCards } from '../ui/card';
import type { createHud, HudState, Say } from '../ui/hud';
import type { Size } from '../ui/panel/layout';
import type { Show } from '../view/show';
import type { Stage } from '../view/stage';
import type { createBoring } from './boring';
import type { Host } from './host';
import type { createInspect } from './inspect';
import type { Choice, Cursor, panelOf } from './state';
import type { Track } from './stats';
import type { createSurvey } from './survey';

export interface Game {
  /* ── что сейчас на экране ── */
  /* номер контракта по списку */
  task: number;
  session: Session;
  tool: Choice;
  message: Say;
  /* высоту панели выбирает игрок, она живёт до конца игры */
  size: Size;
  /* какой она была до развязки */
  was: Size | null;
  /* и какой была до того, как её свернули одним касанием */
  folded: Size | null;
  /* прицел стоит там, куда нажали. Мышь оставляет только след: по нему сравнивают места */
  aimed: Cursor | null;
  hover: Cursor | null;
  /* развязка: прицел больше не заслоняет находку, пока игрок сам не поведёт курсором */
  over: boolean;
  /* про «подержи палец на графике» уже сказали */
  told: boolean;
  /* сколько места внизу заняли сами кнопки: от этого зависит, до какой высоты можно раскрыть графики */
  buttons: number | undefined;
  /* есть ли контракт в работе. Нет: игрок в долине, приборов и денег ещё нет */
  active: boolean;
  /* двойное нажатие на кнопку: второе попадает уже на землю, его пропускаем до этого времени */
  hush: number;
  /* высота панели в начале жеста и та, что сейчас под пальцем */
  held: number;
  free: number | null;

  /* ── части, собранные при запуске ── */
  query: URLSearchParams;
  /* ?task=N ставит нужный контракт: для снимков и проверок */
  pinned: string | null;
  canvas: HTMLCanvasElement;
  root: HTMLElement;
  stage: Stage;
  show: Show;
  host: Host;
  journal: Journal;
  hud: ReturnType<typeof createHud>;
  brief: ReturnType<typeof createBrief>;
  board: ReturnType<typeof createBoard>;
  hello: ReturnType<typeof createHello>;
  about: ReturnType<typeof createAbout>;
  /* запись экспедиции. keep: вести ли её */
  camp: ReturnType<typeof watchCamp> | null;
  keep: boolean;
  cards: ReturnType<typeof createCards>;
  inspect: ReturnType<typeof createInspect>;
  boring: ReturnType<typeof createBoring>;
  survey: ReturnType<typeof createSurvey>;

  /* ── что части делают друг для друга ── */
  state: () => HudState;
  lanes: () => ReturnType<typeof panelOf>['lanes'];
  draw: () => void;
  fit: () => void;
  /* новый участок. saved: запись экспедиции, которую надо продолжить */
  start: (saved?: Camp | null) => void;
  /* первая подсказка на участке */
  greet: () => void;
  /* живая долина, имя игры и кнопка «Выбрать контракт» */
  welcome: () => void;
  /* доска контрактов */
  choose: () => void;
  /* условия контракта и справочник. Без номера: того, что в работе */
  conditions: (task?: number) => void;
  terms: (task: number) => Terms;
  /* взять контракт: новый участок и первая подсказка */
  take: (task: number) => void;
  /* земля и приборы ещё в пути: заставка с полосой, а потом then */
  dig: (then: () => void) => void;
  /* контракта в работе нет: в долину */
  rest: () => void;
  /* с какого прибора начать в самом первом контракте */
  first: () => ToolId | null;
  /* «Контракт 2 из 6», после сезона «Свободная разведка» */
  contract: () => string;
  within: (x: number, depth: number | null) => Cursor;
  point: (x: number, depth?: number | null) => void;
  trail: (at: Cursor | null) => void;
  /* прогулка по долине */
  stroll: (v: boolean) => void;
  /* предпросмотр участка под прицелом */
  aim: () => void;
  buy: () => void;
  resize: (to: Size) => void;
  /* цель скважины и прицел одно и то же место */
  follow: () => void;
  /* анонимный счёт событий: src/app/stats.ts */
  track: Track;
}
