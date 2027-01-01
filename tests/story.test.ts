/* что игра говорит после пустой скважины и у края съёмки: только правда и только то, что игрок мог видеть сам */
import { expect, test } from 'vitest';
import { answerOf } from '../src/app/advice';
import { CLEAR, learned, richer, TRACE } from '../src/app/story';
import { versionOf } from '../src/app/versions';
import { ORES } from '../src/content/ores';
import { METRE } from '../src/content/scale';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { OreId, ToolId } from '../src/core/types';
import { lesson } from '../src/meta/credit';
import { rimOf } from '../src/core/well';
import { listenTo } from '../src/signal/signal';
import { choose } from '../src/skins/index';

choose(null);
const ores = Object.keys(ORES) as OreId[];
test('«ближе N м руды нет» правда на сотне скважин, и это заметное расстояние', () => {
  expect(CLEAR).toBeGreaterThanOrEqual(150);
  let clean = 0;
  for (const mineral of ores)
    for (let seed = 1; seed <= 20; seed++) {
      const s = createSession({ seed, mineral, cfg: cloneConfig() });
      s.money = 1e6;
      const x = 200 + ((seed * 397) % 2000),
        b = s.spud({ x0: x, aims: [{ x, y: s.ground(x) + 300 + ((seed * 53) % 400) }] })!;
      for (let i = 0; i < 3000 && !b.over; i++) {
        const e = b.go(4);
        if (e?.k === 'end' || e?.k === 'hit' || e?.k === 'void') break;
        if (b.stuck && b.through() === null) break;
      }
      if (richer({ s: 0, ore: 0 }, b.signs).ore >= TRACE) continue;
      clean++;
      const t = s._cheat().target,
        near = Math.min(
          ...b.pts.flatMap(([px, py]) =>
            rimOf(t).map((q: number[]) => Math.hypot(px - q[0], py - q[1])),
          ),
        );
      expect(near * METRE, `${mineral} ${seed}`).toBeGreaterThanOrEqual(CLEAR);
    }
  expect(clean).toBeGreaterThan(40);
});
test('рассказ о пустой скважине короткий и называет последнюю встречу', () => {
  const t = learned({ s: 0, ore: 0 }, '1 570', [{ k: 'water', deep: '490' }], 'золото') as any;
  expect(t.head).toBe('До 1 570 м пусто');
  expect(t.text).toContain(`${CLEAR}`);
  expect(t.tail).toContain('На 490 м была вода');
  const near = learned({ s: 300, ore: 0.4 }, '900', [], 'медь') as any;
  expect(near.text).toContain('медь где-то рядом');
  expect(near.tail).toBe('');
});
test('«растёт к краю» звучит только там, где вершина и правда у края и дальше не мерили', () => {
  let said = 0;
  for (const mineral of ores)
    for (let seed = 1; seed <= 25; seed++) {
      const s = listenTo(createSession({ seed, mineral }));
      s.money = 1e6;
      for (const [id, x] of [
        ['mag', 700],
        ['mag', 1500],
        ['grav', 900],
        ['soil', 1200],
      ] as [ToolId, number][]) {
        const r = s.measure(id, x)!,
          a = answerOf(r, false, s) as any;
        if (!a?.text.includes('растёт')) continue;
        said++;
        const top = versionOf(r).x!,
          ends = [r.pts[0][0], r.pts[r.pts.length - 1][0]],
          side = a.text.includes('левому') ? 0 : 1;
        expect(Math.abs(top - ends[side])).toBeLessThan((ends[1] - ends[0]) * 0.1);
      }
    }
  expect(said).toBeGreaterThan(20);
});
test('после проигрыша объясняем ложные крупинки, если игрок на них смотрел', () => {
  let told = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = listenTo(createSession({ seed, mineral: 'gold' }));
    s.money = 1e6;
    for (let x = 300; x < 2400; x += 300)
      for (const id of ['soil', 'rad'] as ToolId[]) s.measure(id, x);
    const lines = lesson(s, s._cheat(), (id) => id);
    for (const l of lines) expect(l).not.toMatch(/undefined|NaN/);
    told += +lines.some((l) => l.startsWith('Крупинки'));
  }
  expect(told).toBeGreaterThan(3);
});
