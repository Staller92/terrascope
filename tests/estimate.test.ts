/* смета до бурения: цифры сходятся, длина изогнутой трубы видна, старое место узнаётся */
import { expect, test } from 'vitest';
import { estimate } from '../src/app/estimate';
import { answerOf } from '../src/app/advice';
import { DEPTHS, units } from '../src/content/depths';
import { digits, metres } from '../src/content/scale';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import { listenTo } from '../src/signal/signal';
import { choose } from '../src/skins/index';

choose(null);
const num = (t: string) => Number(t.replace(/[^\d]/g, ''));
const open = (seed: number) =>
  listenTo(createSession({ seed, mineral: 'gold', cfg: cloneConfig() }));
test('цена и остаток складываются в нынешние деньги', () => {
  for (let seed = 1; seed < 20; seed++) {
    const s = open(seed),
      x = 300 + seed * 90,
      goal = { x, y: s.ground(x) + 200 + seed * 20 },
      say = estimate(s, s.survey({ x0: x, aims: [goal] }), goal) as any,
      [deep, cost, left] = say.facts;
    expect(num(deep.v)).toBeGreaterThan(450);
    expect(left.bad ? num(cost.v) - num(left.v) : num(cost.v) + num(left.v)).toBe(s.money);
  }
});
test('согнул трубу: видно, на сколько она стала длиннее', () => {
  const s = open(3),
    goal = { x: 1200, y: s.ground(1200) + 500 },
    bent = s.survey({ x0: 900, aims: [goal] }),
    say = estimate(s, bent, goal) as any;
  expect(bent.ok).toBe(true);
  expect(say.tail).toMatch(/Труба длиной|По пути/);
  expect(say.tail).toContain(digits(metres(bent.len)));
});
test('второй раз в ту же пустую скважину: предупреждаем, рядом молчим', () => {
  const s = open(5),
    x = 600,
    goal = { x, y: s.ground(x) + 300 };
  s.money = 1e6;
  const b = s.spud({ x0: x, aims: [goal] })!;
  for (let i = 0; i < 2000; i++) {
    const e = b.go(4);
    if (b.stuck && b.through() === null) break;
    if (e?.k === 'end' || b.over) break;
  }
  b.lift();
  const at = (px: number) =>
    (estimate(s, s.survey({ x0: px, aims: [{ x: px, y: goal.y }] }), { x: px, y: goal.y }) as any)
      .tail;
  expect(at(x)).toContain('уже бурили');
  expect(at(x + 200)).not.toContain('уже бурили');
});
test('про разлом говорим тогда и только тогда, когда он нарисован на этой съёмке', () => {
  let said = 0,
    silent = 0;
  for (let seed = 1; seed < 40; seed++) {
    const s = open(seed);
    s.money = 1e6;
    const r = s.measure('snd', 400 + ((seed * 211) % 1600))!,
      text = (answerOf(r, false, s) as any).text as string,
      D = units(DEPTHS.map),
      drawn = s.cracks.some((c) =>
        Array.from({ length: 41 }, (_, i) => c.x + (c.k * D * i) / 40).some(
          (x) => x > r.a && x < r.b,
        ),
      );
    expect(/разлом/.test(text), `${seed}`).toBe(drawn);
    said += +drawn;
    silent += +!drawn;
  }
  expect(said).toBeGreaterThan(5);
  expect(silent).toBeGreaterThan(0);
});
