/* одна таблица глубин на всю игру: расчёт, сигнал, наведение, разрез и подсказки не могут разойтись */
import { expect, test } from 'vitest';
import { DEPTHS, units, upTo } from '../src/content/depths';
import { digits, METRE } from '../src/content/scale';
import { TOOLS } from '../src/content/tools';
import { DEFAULT_CONFIG } from '../src/core/config';
import { createSession } from '../src/core/session';
import { listenTo, REACH } from '../src/signal/signal';
import { CINE } from '../src/skins/cine';
import { DEPTH } from '../src/ui/panel/section';

test('расчёт, сигнал, наведение и подсказка говорят об одной глубине', () => {
  for (const id of ['cur', 'ip'] as const) {
    const deep = units(DEPTHS[id][1]);
    expect(TOOLS[id].deep).toBe(deep);
    expect(REACH[id]![1]).toBe(deep);
    expect(CINE.aim[id]!.reach).toBe(deep);
    expect(CINE.lesson[id]!.look).toContain(upTo(id));
  }
  /* сейсмика уточняет все слои, глубину в подсказке не называет: слои и так видны */
  expect(CINE.lesson.snd!.look).not.toMatch(/\d/);
  expect(CINE.aim.snd!.reach).toBe(units(DEPTHS.snd[1]));
});
test('разрез на панели показывает карту до самого дна', () => {
  expect(DEPTH).toBe(DEFAULT_CONFIG.map.depth);
  expect(DEPTH * METRE).toBe(DEPTHS.map);
});
test('снимок ERT и IP заполнен до обещанной глубины и не ниже', () => {
  for (const id of ['cur', 'ip'] as const) {
    const s = listenTo(createSession({ seed: 5, mineral: 'copper' })),
      o = s.measure(id, 2000) as any;
    let low = 0;
    for (let j = 0; j < o.ny; j++)
      for (let i = 0; i < o.nx; i++) if (o.v[j * o.nx + i] === o.v[j * o.nx + i]) low = j * o.st;
    expect(low * METRE).toBeGreaterThan(DEPTHS[id][1] - 60);
    expect(low * METRE).toBeLessThanOrEqual(DEPTHS[id][1]);
  }
});
