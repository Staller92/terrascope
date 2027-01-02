/* беспорядочный игрок на правилах: бурит, сворачивает, поднимает, меряет что попало. После каждого дела запись
   повторяется на свежем участке и обязана дать то же самое до доллара */
import { expect, it } from 'vitest';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { Bore, BoreEvent, OreId, Session } from '../src/core/types';
import { newCamp, parseCamp, replayCamp, watchCamp, type Camp } from '../src/meta/camp';
import { KIT } from '../src/app/state';
import { contractAt } from '../src/content/tasks';

const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const site = (seed: number, stage: number) => {
  const t = contractAt(stage, 0),
    cfg = cloneConfig();
  Object.assign(cfg.map, t.c);
  cfg.money.budget = t.budget;
  return createSession({ seed, mineral: t.m as OreId, cfg, tools: KIT });
};
const party = (n: number) => {
  const r = dice(n * 7919),
    seed = Math.floor(r() * 1e6),
    stage = Math.floor(r() * 6),
    s: Session = site(seed, stage),
    log: string[] = [];
  let text = '';
  const camp = watchCamp(s, newCamp({ seed, ore: s.mineral, stage, streak: 0 }), (c) => {
    text = JSON.stringify(c);
  });
  const same = () => {
    if (s.state !== 'play') return;
    camp.flush();
    const c = parseCamp(text) as Camp,
      back = site(seed, stage),
      got = replayCamp(back, c),
      say = `партия ${n}, участок ${seed}: ${log.slice(-9).join(', ')}`;
    expect(got, say).not.toBe(null);
    expect([back.money, back.holes.length, back.readings.length], say).toEqual([
      s.money,
      s.holes.length,
      s.readings.length,
    ]);
    expect(got!.bore?.s ?? null, say).toBe(s.bore?.s ?? null);
  };
  const at = (b: Bore) => ({ x: b.tip.x + (r() - 0.5) * 260, y: b.tip.y + 60 + r() * 300 });
  for (let i = 0; i < 40 && s.state === 'play'; i++) {
    if (r() < 0.45) {
      const id = KIT[Math.floor(r() * KIT.length)];
      if (s.measure(id, r() * s.W)) log.push(id);
    } else {
      const x = 20 + r() * (s.W - 40),
        b = s.spud({
          x0: r() < 0.5 ? x : 20 + r() * (s.W - 40),
          aims: [{ x, y: s.ground(x) + 80 + r() * 800 }],
        });
      if (!b) continue;
      log.push('бурим');
      let e: BoreEvent | null = null;
      for (let k = 0; k < 900 && !b.over && s.state === 'play'; k++) {
        /* шаг зависит от кадра: он всегда разный */
        e = b.go(0.3 + r() * 13);
        if (r() < 0.01) same();
        if (!e) {
          if (r() < 0.01) break;
          continue;
        }
        log.push(`${e.k} ${Math.round(b.s)}`);
        if (e.k === 'hit' || e.k === 'broke') break;
        if (e.k === 'relic' || e.k === 'ore') continue;
        if (r() < 0.2) break;
        if ((e.k === 'hard' || e.k === 'water') && r() < 0.6) b.through();
        else if (r() < 0.5) b.steer([at(b)]);
        same();
      }
      if (r() < 0.5) same();
      b.lift();
      log.push('подняли');
    }
    same();
  }
};
it('сто беспорядочных партий возвращаются до доллара', () => {
  for (let n = 1; n <= 100; n++) party(n);
}, 120000);
