import type { Fossil, Trace } from './clues';
/* ═══ ДОГОВОР ═══ формы данных, которыми обмениваются части игры. Менять только вместе со всеми, кто ими пользуется */

export type OreId = 'iron' | 'copper' | 'oil' | 'diamond' | 'gold' | 'uranium';
export type HazardId = 'hard' | 'water' | 'void' | 'graphite' | 'thor';
export type ToolId = 'mag' | 'grav' | 'cur' | 'ip' | 'snd' | 'soil' | 'rad' | 'log';

export interface Config {
  map: {
    width: number;
    depth: number;
    size: number;
    guardMin: number;
    guardMax: number;
    decoys: number;
    strays: number;
    falseSigns: number;
    /* сколько пустых следов той же руды лежит в слоях */
    traces: number;
    landform?: string;
  };
  tool: { noise: number; price: number };
  drill: {
    rig: number;
    meter: number;
    radius: number;
    lost: number;
    graze: number;
    /* скважина по шагам: src/core/bore.ts */
    turn: number;
    window: number;
    casing: number;
    flood: number;
    slab: number;
    deep: number;
  };
  money: { budget: number; value: number };
}

/* рельеф: линия поверхности и примерная глубина гранита в пяти точках */
export interface Landform {
  id: string;
  name: string;
  w: number;
  h: number;
  g: number[];
  basementAt: number[];
  basement: number[][];
}

/* тело под землёй: наклонённый эллипс. a и b полуоси, t наклон */
export interface Body {
  type: OreId | HazardId;
  x: number;
  y: number;
  a: number;
  b: number;
  t: number;
  cs: number;
  sn: number;
  ore?: number;
  twin?: number;
  other?: number;
  value?: number;
  cls?: number;
  [k: string]: any;
}

/* правда о недрах. Видна только правилам, никогда экрану и роботам */
export interface World {
  W: number;
  D: number;
  flip: boolean;
  seed?: number;
  mineral: OreId;
  ground: (x: number) => number;
  layer: (k: number, x: number) => number;
  bodies: Body[];
  target: Body;
  [k: string]: any;
}

export interface Point {
  x: number;
  y: number;
}
export interface WellPlan {
  x0: number;
  end: Point;
  bend?: Point | null;
}
export interface Route {
  pts: number[][];
  len: number;
  ok: boolean;
  cost: number;
}

/* показание прибора. У кривых это pts, у картинок сетка v, у сейсмики lines */
export interface Reading {
  id: ToolId;
  x: number;
  half: number;
  [k: string]: any;
}

export interface Hole {
  pts: number[][];
  len: number;
  s: number;
  end: 'hit' | 'miss' | HazardId;
  acc: number;
  cost: number;
  lost: number;
  gain: number;
  core: { c: number | OreId | HazardId; s0: number; s1: number }[];
  near: { s: number; v: number } | null;
  [k: string]: any;
}

export type RelicId =
  | 'tusk'
  | 'tooth'
  | 'trilobite'
  | 'ammonite'
  | 'geode'
  | 'meteorite'
  | 'dino'
  | 'fern'
  | 'ichthyo'
  | 'shells'
  | 'druse';
/* что случилось под долотом. Скважина сама останавливается на каждом событии */
export interface BoreEvent {
  k:
    | 'ping' /* радар услышал что-то прямо по пути */
    | 'hard'
    | 'water'
    | 'void'
    | 'dud'
    | 'ore' /* чужая руда */
    | 'relic'
    | 'hit'
    | 'end' /* план пройден */
    | 'broke';
  s: number;
  /* ping: до чего метров и как громко. Что это, радар не знает */
  d?: number;
  v?: number;
  what?: string;
  paid?: number;
}
export interface BorePlan {
  /* где вышка. Важно только для новой скважины */
  x0: number;
  /* изгибы и последней цель */
  aims: Point[];
}
export interface BoreRoute {
  pts: number[][];
  ok: boolean;
  /* с какой отметки старой скважины уходим вбок */
  kick: number;
  len: number;
  /* смета: по карте района, без сюрпризов */
  cost: number;
}
/* живая скважина. Всё, что здесь лежит, буровик видит на самом деле */
export interface Bore {
  pts: number[][];
  s: number;
  /* сколько пройдено сверх последнего шага: картинке, чтобы долото не дёргалось */
  rest: number;
  tip: { x: number; y: number; t: number };
  route: BoreRoute;
  core: { c: number | OreId | HazardId; s0: number; s1: number }[];
  /* сколько вкраплений руды и воды в керне сейчас, от 0 до 1 */
  signs: { s: number; ore: number; wet: number }[];
  relics: { id: RelicId; s: number }[];
  branches: { pts: number[][]; core: Bore['core'] }[];
  spent: number;
  /* стоим у препятствия */
  stuck: null | 'hard' | 'water' | 'void';
  over: boolean;
  plan: (aims: Point[]) => BoreRoute;
  steer: (aims: Point[]) => BoreRoute | null;
  /* насквозь: базальт грызём, воду закрываем трубой. Пустоту не пройти */
  through: () => number | null;
  go: (ds: number) => BoreEvent | null;
  radar: () => { x: number; y: number; v: number }[];
  lift: () => Hole;
}

/* единственная дверь к правилам. Экран, роботы и тесты ходят только через неё */
export interface Session {
  seed: number;
  mineral: OreId;
  cfg: Config;
  W: number;
  D: number;
  money: number;
  state: 'play' | 'won' | 'lost';
  readings: Reading[];
  holes: Hole[];
  tools: ToolId[];
  signs: { x: number; k: string }[];
  /* приметы недр на земле: родник, просадка, валуны. О руде они молчат */
  marks: { x: number; k: string }[];
  /* то, что видно в разрезе с первой секунды: следы руд и окаменелости. Место привязано к слою */
  traces: Trace[];
  fossils: Fossil[];
  cracks: { x: number; k: number }[];
  flip: boolean;
  ground: (x: number) => number;
  /* верх слоя k. За `listenTo` глубокий слой до сейсмики и бура известен только по учебнику */
  regional: (k: number, x: number) => number;
  /* тот же слой по учебнику: у гор гранит близко, к озеру глубже */
  book?: (k: number, x: number) => number;
  /* что уже видно под землёй */
  known?: import('../signal/known').Known;
  price: (id: ToolId) => number;
  half: (id: ToolId) => number;
  measure: (id: ToolId, x: number, y?: number) => Reading | null;
  plan: (p: WellPlan) => Route;
  drill: (p: WellPlan) => Hole | null;
  /* скважина по шагам */
  survey: (p: BorePlan) => BoreRoute;
  spud: (p: BorePlan) => Bore | null;
  bore: Bore | null;
  giveUp: () => void;
  profit: () => number;
  reveal: () => World | null;
  [k: string]: any;
}
