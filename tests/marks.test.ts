/* приметы недр: родник над водой, просадка над пустотой, чёрные валуны над базальтом.
   Честные, но не ответ: бывают не над каждым телом, бывают пустыми, о руде молчат */
import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ORES } from '../src/content/ores';
import { cloneConfig } from '../src/core/config';
import { MARKS } from '../src/core/marks';
import { createSession } from '../src/core/session';
import type { HazardId, OreId } from '../src/core/types';
import { MARK } from '../src/skins/words';
import { choose } from '../src/skins/index';
import { skin } from '../src/skins/skin';
import { SIGNS } from '../src/view/signs';

choose(null);
const ores = Object.keys(ORES) as OreId[],
  typeOf = (k: string) => (Object.keys(MARKS) as HazardId[]).find((t) => MARKS[t] === k)!;
const maps = ores.flatMap((mineral) =>
  Array.from({ length: 80 }, (_, i) => {
    const s = createSession({ seed: i + 1, mineral, cfg: cloneConfig() });
    return { s, w: s._cheat() };
  }),
);
test('у каждой приметы есть картинка, слова и совет', () => {
  for (const k of Object.values(MARKS)) {
    expect(SIGNS, k).toContain(k);
    expect(existsSync(`public/sign/${k}.webp`), k).toBe(true);
    expect(skin().sign[k], k).toContain(':');
    expect(MARK[k].risk && MARK[k].check, k).toBeTruthy();
  }
});
test('одна и та же карта даёт одни и те же приметы', () => {
  const a = createSession({ seed: 7, mineral: 'copper', cfg: cloneConfig() }),
    b = createSession({ seed: 7, mineral: 'copper', cfg: cloneConfig() });
  expect(a.marks).toEqual(b.marks);
});
test('примета стоит не над каждым телом, и часть примет пустые', () => {
  let bodies = 0,
    shown = 0,
    marks = 0,
    empty = 0;
  for (const { s, w } of maps) {
    for (const b of w.bodies) {
      const k = MARKS[b.type as HazardId];
      if (!k) continue;
      bodies++;
      if (s.marks.some((q) => q.k === k && Math.abs(q.x - b.x) <= 111)) shown++;
    }
    for (const q of s.marks) {
      marks++;
      if (!w.bodies.some((b: any) => b.type === typeOf(q.k) && Math.abs(b.x - q.x) <= 111)) empty++;
    }
  }
  /* над телом примета бывает в трети или половине случаев, каждая шестая или четвёртая пустая */
  expect(shown / bodies).toBeGreaterThan(0.25);
  expect(shown / bodies).toBeLessThan(0.55);
  expect(empty / marks).toBeGreaterThan(0.1);
  expect(empty / marks).toBeLessThan(0.35);
});
test('о руде приметы молчат: у руды их не больше, чем в любом другом месте', () => {
  let near = 0,
    any = 0;
  maps.forEach(({ s, w }, i) => {
    const x = 160 + ((i * 7919) % (s.W - 320)),
      by = (at: number) => s.marks.some((q) => Math.abs(q.x - at) < 150);
    if (by(w.target.x)) near++;
    if (by(x)) any++;
  });
  /* стражи стоят над рудой, поэтому чуть чаще. Но не настолько, чтобы бурить под приметой */
  expect(near / maps.length - any / maps.length).toBeLessThan(0.1);
});
test('приметы не слипаются между собой и с приметами руды', () => {
  for (const { s } of maps) {
    const all = [...s.signs, ...s.marks].map((q) => q.x).sort((a, b) => a - b);
    for (const q of s.marks)
      expect(all.filter((x) => Math.abs(x - q.x) < 170).length, `карта ${s.mineral}`).toBe(1);
  }
});
test('на первом задании, где под землёй только железо, пустых примет нет', () => {
  const c = cloneConfig();
  Object.assign(c.map, { guardMin: 0, guardMax: 0, decoys: 0, strays: 0 });
  for (let seed = 1; seed <= 40; seed++)
    expect(createSession({ seed, mineral: 'iron', cfg: c }).marks).toEqual([]);
});
