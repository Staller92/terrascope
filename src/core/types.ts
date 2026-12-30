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
    landform?: string;
  };
  tool: { noise: number; price: number };
  drill: { rig: number; meter: number; radius: number; lost: number; graze: number };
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
  cracks: { x: number; k: number }[];
  flip: boolean;
  ground: (x: number) => number;
  regional: (k: number, x: number) => number;
  price: (id: ToolId) => number;
  half: (id: ToolId) => number;
  measure: (id: ToolId, x: number, y?: number) => Reading | null;
  plan: (p: WellPlan) => Route;
  drill: (p: WellPlan) => Hole | null;
  giveUp: () => void;
  profit: () => number;
  reveal: () => World | null;
  [k: string]: any;
}
