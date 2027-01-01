/* разбор после задачи: говорит правду и только о купленном */
import { expect, test } from 'vitest';
import { ORES } from '../src/content/ores';
import { createSession } from '../src/core/session';
import type { OreId, ToolId } from '../src/core/types';
import { helpers, lesson, praise } from '../src/meta/credit';
import { listenTo } from '../src/signal/signal';

const name = (id: ToolId) => id;
const play = (mineral: OreId, seed: number, tools: ToolId[], off = 0) => {
  const s = listenTo(createSession({ seed, mineral })),
    t = s._cheat().target;
  s.money = 1e6;
  for (const id of tools) s.measure(id, t.x + (t.x > s.W / 2 ? -off : off), 0);
  s.drill({ x0: t.x, end: { x: t.x, y: t.y } });
  return { s, w: s._cheat() };
};
test('хвалит только те приборы, которые стояли над рудой и слышат её', () => {
  let ip = 0;
  for (let seed = 1; seed < 15; seed++) {
    const a = play('copper', seed, ['mag', 'grav', 'ip']);
    expect(helpers(a.s, a.w)).not.toContain('mag');
    expect(helpers(a.s, a.w)).toContain('grav');
    ip += +helpers(a.s, a.w).includes('ip');
    /* сняли в другом конце карты: заслуги нет */
    const b = play('copper', seed, ['grav', 'ip'], 1100);
    expect(helpers(b.s, b.w)).toEqual([]);
  }
  expect(ip).toBeGreaterThan(8);
});
test('строки короткие и без пустых мест', () => {
  for (const m of Object.keys(ORES) as OreId[])
    for (let seed = 1; seed < 8; seed++) {
      const { s, w } = play(m, seed, ['mag', 'grav', 'soil', 'rad', 'cur', 'ip', 'snd']),
        h = s.holes[0];
      for (const f of [...(h.gain ? praise(s, w, h, name) : []), ...lesson(s, w, name)]) {
        expect(f).not.toMatch(/undefined|NaN|\$0/);
        expect(f.length).toBeLessThan(90);
      }
    }
});
