/* следы руд и окаменелости видны с первой секунды. Они честные, но задачу не решают */
import { expect, test } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { OreId } from '../src/core/types';
import { ORES } from '../src/content/ores';
import { RELICS } from '../src/content/relics';

const ores = Object.keys(ORES) as OreId[];
const maps = ores.flatMap((mineral) =>
  Array.from({ length: 50 }, (_, i) => createSession({ seed: i + 1, mineral })),
);

test('по следу не понять, настоящий он или пустой', () => {
  for (const s of maps)
    for (const q of s.traces) expect(Object.keys(q).sort()).toEqual(['f', 'k', 'r', 'sign', 'x']);
  /* и лежат они по порядку слева направо, а не настоящий первым */
  for (const s of maps)
    s.traces.forEach((q, i) => i && expect(q.x).toBeGreaterThanOrEqual(s.traces[i - 1].x));
});
test('своих следов несколько, рядом с рудой меньше половины из них', () => {
  let near = 0,
    all = 0,
    empty = 0;
  for (const s of maps) {
    const t = (s as any)._cheat().target,
      own = s.traces.filter((q) => q.sign === ORES[s.mineral].sign),
      hit = own.filter((q) => Math.abs(q.x - t.x) < 230).length;
    near += hit;
    all += own.length;
    if (!hit) empty++;
  }
  expect(all / maps.length).toBeGreaterThan(1.8);
  expect(near / all).toBeGreaterThan(0.18);
  expect(near / all).toBeLessThan(0.42);
  /* бывает, что настоящего следа нет вовсе */
  expect(empty / maps.length).toBeGreaterThan(0.15);
  expect(DEFAULT_CONFIG.map.traces).toBe(2);
});
test('окаменелость в стене это та самая находка: бур через неё её и забирает', () => {
  let got = 0,
    tried = 0;
  for (const s of maps.slice(0, 60)) {
    const f = s.fossils.find((q) => q.k <= 2 && q.x > 60 && q.x < s.W - 60);
    if (!f) continue;
    expect(RELICS[f.id].k).toContain(f.k);
    const w = (s as any)._cheat(),
      top = w.layer(f.k, f.x),
      y = top + (w.layer(f.k + 1, f.x) - top) * f.f,
      b = s.spud({ x0: f.x, aims: [{ x: f.x, y: y + 60 }] });
    if (!b) continue;
    tried++;
    for (let i = 0; i < 200; i++) {
      const e = b.go(6);
      if (e?.k === 'relic' && e.what === f.id) {
        got++;
        break;
      }
      if (e?.k === 'end' || e?.k === 'broke') break;
      if (e && e.k !== 'ping' && e.k !== 'relic' && b.through() === null) break;
    }
  }
  expect(tried).toBeGreaterThan(20);
  expect(got / tried).toBeGreaterThan(0.9);
});

test('ради одной окаменелости бурить невыгодно, а мимоходом она окупает попытку', () => {
  for (const s of maps.slice(0, 120))
    for (const f of s.fossils) {
      if (f.id === 'meteorite') continue; /* редкое везение */
      const top = s.regional(f.k, f.x),
        low = f.k === 5 ? top + 170 : s.regional(f.k + 1, f.x),
        r = s.survey({ x0: f.x, aims: [{ x: f.x, y: top + (low - top) * f.f + 10 }] });
      if (!r.ok) continue;
      /* в самом дешёвом случае можно выйти почти в ноль, но не заработать */
      expect(RELICS[f.id].v - r.cost).toBeLessThan(140);
    }
  /* хватает на новую вышку или почти на неё */
  const usual = ['tusk', 'tooth', 'trilobite', 'ammonite', 'dino'] as const;
  for (const id of usual)
    expect(RELICS[id].v).toBeGreaterThanOrEqual(0.75 * DEFAULT_CONFIG.drill.rig);
});
