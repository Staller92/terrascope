/* ═══ СЕССИЯ ═══ единственная дверь в игру. Экран и роботы пользуются одними и теми же функциями и знают одно и то же */
import type { Config, Hole, OreId, Session, ToolId } from './types';
import { HAZARDS } from '../content/hazards';
import { TOOLS } from '../content/tools';
import { createBoring } from './bore';
import { fossilsOf, tracesOf } from './clues';
import { cloneConfig } from './config';
import { clamp } from './math';
import { MEASURE } from './tools';
import { routeWell, walkWell } from './well';
import { makeWorld } from './world';

export const createSession = ({
  seed,
  mineral,
  cfg,
  tools,
}: {
  seed: number;
  mineral: OreId;
  cfg?: Config;
  tools?: ToolId[] | null;
}): Session => {
  cfg = cloneConfig(cfg);
  const w = makeWorld(seed, mineral, cfg),
    G = {
      seed,
      mineral,
      cfg,
      W: w.W,
      D: w.D,
      money: cfg.money.budget,
      state: 'play',
      readings: [],
      holes: [],
      tools: tools || Object.keys(TOOLS),
      found: 0,
      bonus: 0,
    } as any as Session;
  G.ground = w.ground;
  G.flip = w.flip;
  G.place = w.P;
  G.signs = w.signs.map((s) => ({ ...s }));
  G.marks = w.marks.map((s) => ({ ...s }));
  G.traces = tracesOf(w);
  G.fossils = fossilsOf(w, seed, G.traces);
  G.regional = (k, x) => w.flat(k, x); /* карта района: без куполов и сдвигов */
  G.cracks = w.faults.map((f) => ({ x: f.x, k: f.k })); /* разломы видны на поверхности */
  G.price = (id) => Math.round((TOOLS[id].price * cfg.tool.price) / 10) * 10;
  G.half = (id) => TOOLS[id].half;
  /* каротаж берёт ближайшую скважину, ещё не изученную */
  G.holeAt = (x, y) => {
    let b = -1,
      m = 1e9;
    G.holes.forEach((h, i) => {
      if (G.readings.some((o) => o.id === 'log' && o.hole === i)) return;
      for (const p of h.pts) {
        const d = Math.hypot(p[0] - x, y === undefined ? 0 : p[1] - y);
        if (d < m) {
          m = d;
          b = i;
        }
      }
    });
    return b;
  };
  G.measure = (id, x, y) => {
    const c = G.price(id);
    if (G.state !== 'play' || G.money < c || !G.tools.includes(id)) return null;
    if (id === 'log') {
      const i = G.holeAt(x, y);
      if (i < 0) return null;
      G.money -= c;
      const o = Object.assign(
        { id, x: G.holes[i].pts[0][0], half: 0, hole: i },
        MEASURE.log(w, G.holes[i], cfg.tool.noise),
      );
      G.readings.push(o);
      check();
      return o;
    }
    x = clamp(Math.round(x / 10) * 10, 0, w.W);
    G.money -= c;
    const t = TOOLS[id],
      o = Object.assign({ id, x, half: t.half }, MEASURE[id](w, x, t.half, cfg.tool.noise, t.deep));
    G.readings.push(o);
    check();
    return o;
  };
  G.plan = (p) => routeWell(w.ground, p, cfg, w.D);
  G.minCost = cfg.drill.rig + 150 * cfg.drill.meter;
  G.drill = (p) => {
    const r = G.plan(p);
    if (G.state !== 'play' || G.money < r.cost) return null;
    const e = walkWell(w, r.pts, cfg),
      done = Math.min(r.len, e.s),
      cost = Math.min(r.cost, Math.round((cfg.drill.rig + done * cfg.drill.meter) / 10) * 10),
      bad = HAZARDS[e.end];
    G.money -= cost;
    const h: Hole = {
      pts: r.pts,
      len: r.len,
      s: done,
      end: e.end as Hole['end'],
      hit: e.hit,
      acc: e.acc,
      core: e.core,
      near: e.end === 'hit' ? null : e.near,
      duds: e.duds,
      cost,
      lost: 0,
      gain: 0,
      ores: e.ores.map((b) => ({
        type: b.type,
        v: Math.round((b.value * cfg.money.value) / 10) * 10,
      })),
    };
    if (bad) {
      h.lost = Math.min(G.money, cfg.drill.lost);
      G.money -= h.lost;
    }
    for (const o of h.ores) {
      G.money += o.v;
      G.bonus += o.v;
    }
    if (e.end === 'hit') {
      h.gain = Math.round((w.target.value * cfg.money.value * (0.5 + 0.5 * e.acc)) / 10) * 10;
      h.cls = w.target.cls;
      G.found = h.gain;
      G.state = 'won';
    }
    G.holes.push(h);
    check();
    return h;
  };
  const check = () => {
    if (G.state === 'play' && G.money < G.minCost) G.state = 'lost';
  };
  G.check = check;
  G.bore = null;
  Object.assign(G, createBoring(G, w));
  G.giveUp = () => {
    if (G.state === 'play') G.state = 'lost';
  };
  G.profit = () => G.found + G.money - cfg.money.budget;
  /* недра открываются только после конца задачи */
  G.reveal = () => (G.state === 'play' ? null : w);
  Object.defineProperty(G, '_cheat', {
    value: () => w,
    enumerable: false,
  }); /* только для всезнающего робота: верхняя граница */
  return G;
};
