/* лагерь: закрыл игру в любой момент, вернулся, и всё стоит на тех же местах */
import { expect, test } from 'vitest';
import { contractAt } from '../src/content/tasks';
import { cloneConfig } from '../src/core/config';
import { createRng as rng } from '../src/core/math';
import { createSession } from '../src/core/session';
import type { Bore, Session, ToolId } from '../src/core/types';
import { newCamp, parseCamp, replayCamp, watchCamp, type Camp } from '../src/meta/camp';
import { listenTo } from '../src/signal/signal';

const fresh = (seed: number, stage: number) => {
  const t = contractAt(stage, 0),
    cfg = cloneConfig();
  Object.assign(cfg.map, t.c);
  cfg.money.budget = t.budget;
  return listenTo(createSession({ seed, mineral: t.m, cfg }));
};
/* всё, что видит игрок */
const seen = (s: Session, b: Bore | null) =>
  JSON.stringify({
    money: s.money,
    state: s.state,
    bonus: s.bonus,
    readings: s.readings.map((o) => [o.id, o.x, [...((o.v as Float32Array) ?? [])].slice(0, 50)]),
    holes: s.holes,
    gone: s.fossils.map((f) => !!f.gone),
    bore: b && [b.s, b.tip, b.stuck, b.pts, b.core, b.signs, b.relics, b.branches, b.spent],
  });

test('экспедиция продолжается с того же места, где бы её ни закрыли', () => {
  let mid = 0,
    whole = 0,
    stuck = 0;
  for (let n = 1; n <= 36; n++) {
    const stage = n % 6,
      r = rng(n * 77 + 5),
      s = fresh(n, stage);
    let saved: Camp | null = null;
    watchCamp(s, newCamp({ seed: n, ore: s.mineral, stage, streak: 0 }), (c) => {
      saved = c && parseCamp(JSON.stringify(c));
    });
    let b: Bore | null = null;
    /* сверяемся после каждого дела: именно тогда игру и могут закрыть */
    const check = () => {
      if (!saved || s.state !== 'play') return;
      const q = fresh(n, stage),
        back = replayCamp(q, saved);
      expect(back, `участок ${n}`).not.toBeNull();
      expect(seen(q, back!.bore) === seen(s, b), `участок ${n}`).toBe(true);
      whole++;
      if (back!.bore) mid++;
      if (back!.bore?.stuck) stuck++;
    };
    for (const id of ['mag', 'snd'] as ToolId[]) s.measure(id, 300 + r() * 1400);
    check();
    for (let k = 0; k < 2 && s.state === 'play'; k++) {
      const x0 = 300 + r() * (s.W - 600);
      b = s.spud({ x0, aims: [{ x: x0 + 60 * r(), y: 420 + 500 * r() }] });
      if (!b) break;
      for (let i = 0; i < 400 && b; i++) {
        const e = b.go(3 + 9 * r());
        if (!e) continue;
        check();
        if (e.k === 'hit' || e.k === 'broke' || e.k === 'end') break;
        if (b.stuck && r() < 0.6 && b.through() !== null) check();
        else if (b.stuck) {
          const t: { x: number; y: number } = b.tip;
          if (!b.steer([{ x: t.x + 130, y: t.y + 30 }])) break;
          check();
        }
      }
      b!.lift();
      b = null;
      check();
    }
  }
  expect(mid).toBeGreaterThan(24);
  expect(stuck).toBeGreaterThan(3);
  expect(whole).toBeGreaterThan(mid);
});
test('чужая, битая и старая запись не открывается', () => {
  for (const t of [null, '', '{', '[]', '{"seed":1}', '{"rules":0,"seed":1,"deeds":[]}'])
    expect(parseCamp(t)).toBeNull();
  const c = { ...newCamp({ seed: 5, ore: 'iron', stage: 0, streak: 0 }), money: 1 };
  expect(replayCamp(fresh(5, 0), c)).toBeNull();
});
test('контракт сорван: он остаётся в работе, а участок и деньги новые', () => {
  const s = fresh(7, 1),
    kept: (Camp | null)[] = [];
  watchCamp(s, newCamp({ seed: 7, ore: s.mineral, stage: 1, streak: 0 }), (c) =>
    kept.push(c && parseCamp(JSON.stringify(c))),
  );
  while (s.state === 'play') s.measure('snd', 1500);
  const c = kept.at(-1)!;
  expect([c.stage, c.begun, c.deeds, c.money]).toEqual([1, true, [], s.cfg.money.budget]);
  expect(replayCamp(fresh(c.seed, 1), c)).toMatchObject({ bore: null });
});
