/* правило автора: съёмка показывает измеренный сигнал, а не место руды */
import { expect, test } from 'vitest';
import type { OreId, Reading, Session } from '../src/core/types';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import { listenTo, REACH } from '../src/signal/signal';

const quiet = () => {
  const cfg = cloneConfig();
  Object.assign(cfg.map, { decoys: 0, strays: 0, guardMin: 0, guardMax: 0 });
  return cfg;
};
const open = (mineral: OreId, seed: number) =>
  listenTo(createSession({ seed, mineral, cfg: quiet() }));
const target = (s: Session) => s._cheat().target;
const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
/* во сколько раз пятно больше тела и как далеко его вершина от середины тела */
const blot = (s: Session, o: Reading) => {
  const t = target(s);
  let best = 0,
    at = 0,
    cells = 0;
  o.v.forEach((v: number, i: number) => {
    if (Math.abs(v) > best) {
      best = Math.abs(v);
      at = i;
    }
  });
  for (const v of o.v) if (Math.abs(v) > best / 2) cells++;
  const x = o.gx + (at % o.nx) * o.st,
    y = s.ground(x) + Math.floor(at / o.nx) * o.st;
  return {
    size: (cells * o.st * o.st) / (Math.PI * t.a * t.b),
    miss: Math.hypot(x - t.x, y - t.y),
  };
};
const seeds = Array.from({ length: 40 }, (_, i) => 700 + i);

test.each([
  ['gold', 'ip', 10, 40],
  ['copper', 'ip', 3, 40],
  ['copper', 'cur', 2.2, 40],
] as const)('%s, %s: пятно шире тела и вершина не на теле', (mineral, tool, size, miss) => {
  const all = seeds.map((seed) => {
    const s = open(mineral, seed);
    return blot(s, s.measure(tool, target(s).x)!);
  });
  expect(median(all.map((q) => q.size))).toBeGreaterThan(size);
  expect(median(all.map((q) => q.miss))).toBeGreaterThan(miss);
});

test('сейсмика не обводит тело: двух сторон с общими концами нет', () => {
  for (const mineral of ['iron', 'copper', 'gold', 'oil'] as OreId[])
    for (const seed of seeds.slice(0, 15)) {
      const s = open(mineral, seed),
        o = s.measure('snd', target(s).x)!;
      const arcs = o.lines.filter(
        (l: any) => !l.tail && l.s > 0.2 && l.p.at(-1)[0] - l.p[0][0] < 620,
      );
      for (const a of arcs)
        for (const b of arcs)
          if (a !== b)
            /* стороны тела сходятся концами. У двух пластов концы на разной глубине */
            expect(
              [0, -1].every(
                (k) =>
                  Math.abs(a.p.at(k)[0] - b.p.at(k)[0]) < 20 &&
                  Math.abs(a.p.at(k)[1] - b.p.at(k)[1]) < 50,
              ),
            ).toBe(false);
    }
});

test('экран и робот получают один и тот же сигнал, точных чисел в сессии нет', () => {
  const s = open('copper', 12),
    o = s.measure('ip', 1500)!,
    raw = createSession({ seed: 12, mineral: 'copper', cfg: quiet() }).measure('ip', 1500)!;
  expect(s.readings).toEqual([o]);
  expect(Array.from(o.v as Float32Array)).not.toEqual(Array.from(raw.v as Float32Array));
});

test('глубже своего предела прибор молчит', () => {
  const s = open('copper', 12);
  for (const id of ['cur', 'ip'] as const) {
    const o = s.measure(id, 1500)!,
      [from, to] = REACH[id]!;
    o.v.forEach((v: number, i: number) => {
      const d = Math.floor(i / o.nx) * o.st;
      if (d < from || d > to) expect(v).toBeNaN();
    });
  }
  const top = REACH.snd![0];
  for (const l of s.measure('snd', 1500)!.lines)
    for (const [x, y] of l.p) expect(y - s.ground(x)).toBeGreaterThanOrEqual(top);
});
