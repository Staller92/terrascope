/* сводка места: помогает думать и не решает. Даёт гипотезы, не меньше двух, и не складывает ответы с разных глубин.
   Проверка по настоящим недрам: сводка о них не знает, а тест знает и считает, как часто гипотезы честны */
import { expect, test } from 'vitest';
import { KIT } from '../src/app/state';
import { apartAt, measured, summaryOf } from '../src/app/summary';
import { answerAt, versionOf } from '../src/app/versions';
import { ORES } from '../src/content/ores';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { OreId, Reading, Session } from '../src/core/types';
import { listenTo } from '../src/signal/signal';
import { choose } from '../src/skins/index';
import { skin } from '../src/skins/skin';
import { BODY, LEVEL, SHOT, SUM, WHO } from '../src/skins/sum';
import { VERSION } from '../src/skins/words';

choose(null);
const ores = Object.keys(ORES) as OreId[],
  STEM: Record<string, string> = {
    iron: 'желез',
    copper: 'мед',
    gold: 'золот',
    oil: 'нефт',
    diamond: 'трубк',
    uranium: 'руда',
    hard: 'базальт',
    water: 'вод',
    void: 'пустот',
    graphite: 'графит',
    thor: 'гранит',
  };
const all = (mineral: OreId, seed: number, x: number) => {
  const s = listenTo(createSession({ seed, mineral, cfg: cloneConfig() }));
  s.money = 1e6;
  for (const id of KIT) s.measure(id, x);
  return s;
};
test('список кандидатов повторяет фразу ответа, у каждого есть имя и картинка, у каждого ответа есть уровень', () => {
  for (const [key, who] of Object.entries(WHO)) {
    expect(who.length, key).toBeGreaterThanOrEqual(2);
    for (const c of who) {
      if (c === 'ORE') continue;
      expect(BODY[c] && SHOT[c], c).toBeTruthy();
      if (c !== 'rock') expect(VERSION[key].so.toLowerCase(), `${key}: ${c}`).toContain(STEM[c]);
    }
  }
  for (const key of Object.keys(VERSION)) expect(LEVEL[key], key).toBeTruthy();
});
test('гипотез не меньше двух, вывода «это оно» нет, разные глубины не складываются', () => {
  let places = 0,
    far = 0,
    sure = 0,
    wrong = 0,
    real = 0;
  for (const mineral of ores)
    for (let seed = 1; seed <= 25; seed++) {
      const truth = createSession({ seed, mineral, cfg: cloneConfig() })._cheat();
      for (const b of truth.bodies.slice(0, 3)) {
        const x = Math.min(truth.W - 80, Math.max(80, b.x)),
          s = all(mineral, seed, x),
          card = summaryOf(s, s.readings, x, []),
          under = truth.bodies
            .filter((q: any) => Math.abs(q.x - x) < Math.hypot(q.a * q.cs, q.b * q.sn) + 30)
            .map((q: any) => q.type as string);
        if (!card.loud.length) {
          expect(card.ideas).toEqual([]);
          continue;
        }
        places++;
        expect(card.ideas.length, `${mineral} ${seed}`).toBeGreaterThanOrEqual(2);
        expect(card.ideas.length).toBeLessThanOrEqual(3);
        const agreed = card.ideas.filter((i) => i.says === SUM.all);
        if (apartAt(s.readings, x)) {
          far++;
          expect(agreed).toEqual([]);
          expect(card.caution).toBe(SUM.apart);
        }
        if (agreed.length) {
          sure++;
          if (!agreed.some((i) => under.includes(i.id))) wrong++;
          /* даже когда всё сходится, сводка напоминает, что это гипотезы */
          expect(card.caution).toBe(SUM.guess);
        }
        if (card.ideas.some((i) => under.includes(i.id))) real++;
      }
    }
  /* разные глубины встречаются, и это не редкость */
  expect(far).toBeGreaterThan(10);
  /* «согласуется с наблюдениями» ошибается не чаще, чем в каждом пятом случае: поэтому это гипотеза, а не вывод */
  expect(wrong / sure).toBeLessThan(0.22);
  /* настоящее тело есть среди гипотез почти всегда */
  expect(real / places).toBeGreaterThan(0.85);
});
test('сводке хватает показаний и названия руды: о недрах она не спрашивает', () => {
  const s = all('copper', 7, 1200),
    blind = { mineral: s.mineral } as Session;
  expect(summaryOf(blind, s.readings, 1200, [])).toEqual(summaryOf(s, s.readings, 1200, []));
});
test('где не мерили, сводка так и говорит', () => {
  const s = listenTo(createSession({ seed: 7, mineral: 'copper', cfg: cloneConfig() }));
  s.money = 1e6;
  const o = s.measure('mag', 600)!,
    far = o.x + o.half + 300,
    card = summaryOf(s, s.readings, far, ['Родник']);
  expect(measured(s.readings, far)).toBe(0);
  expect(card.caution).toBe(skin().sum.empty);
  expect([card.loud, card.ideas, card.eyes]).toEqual([[], [], 'Родник']);
  expect(measured(s.readings, 600)).toBe(1);
});
test('ответ в месте согласован с ответом всей съёмки там, где она громче всего', () => {
  for (const mineral of ores)
    for (let seed = 1; seed <= 10; seed++) {
      const s = all(mineral, seed, 1200);
      for (const o of s.readings as Reading[]) {
        const v = versionOf(o);
        if (v.x === null || o.id === 'snd') continue;
        expect(answerAt([o], o.id, v.x), `${mineral} ${seed} ${o.id}`).toBe(v.key);
      }
    }
});
