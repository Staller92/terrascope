/* сводка места: наводит порядок в наблюдениях и не решает загадку.
   Берёт только купленные показания, называет объяснения, пока их хотя бы два, и никогда не называет одно */
import { expect, test } from 'vitest';
import { KIT } from '../src/app/state';
import { fits, measured, summaryOf } from '../src/app/summary';
import { answerAt, versionOf } from '../src/app/versions';
import { ORES } from '../src/content/ores';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { OreId, Reading, Session } from '../src/core/types';
import { listenTo } from '../src/signal/signal';
import { choose } from '../src/skins/index';
import { skin } from '../src/skins/skin';
import { BODY, VERSION, WHO } from '../src/skins/words';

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
test('список кандидатов повторяет фразу ответа: кого назвала фраза, того знает и сводка', () => {
  for (const [key, who] of Object.entries(WHO)) {
    expect(who.length, key).toBeGreaterThanOrEqual(2);
    for (const c of who) {
      if (c === 'ORE' || c === 'rock') continue;
      expect(VERSION[key].so.toLowerCase(), `${key}: ${c}`).toContain(STEM[c]);
      expect(BODY[c], c).toBeTruthy();
    }
  }
});
test('одно объяснение сводка не называет никогда', () => {
  let one = 0,
    many = 0;
  for (const mineral of ores)
    for (let seed = 1; seed <= 25; seed++) {
      const x0 = 300 + ((seed * 397) % 1800),
        s = all(mineral, seed, x0);
      for (const x of [x0 - 200, x0, x0 + 200]) {
        const keys = KIT.map((id) => answerAt(s.readings, id, x)).filter(
            (k) => k && WHO[k],
          ) as string[],
          left = fits(keys, mineral),
          card = summaryOf(s, s.readings, x, []),
          named = Object.values(BODY).filter((n) => card.text.includes(n));
        if (left?.length === 1) {
          one++;
          expect(card.text).toBe(skin().word.sumLast);
        }
        if ((left?.length ?? 0) > 1) many++;
        expect(
          named.length === 0 || named.length >= 2,
          `${mineral} ${seed} ${x}: ${card.text}`,
        ).toBe(true);
      }
    }
  /* оба случая встречаются: и сошлось на одном, и осталось несколько */
  expect(one).toBeGreaterThan(5);
  expect(many).toBeGreaterThan(5);
});
test('сводке хватает показаний и названия руды: о недрах она не спрашивает', () => {
  const s = all('copper', 7, 1200),
    blind = { mineral: s.mineral } as Session;
  expect(summaryOf(blind, s.readings, 1200, [])).toEqual(summaryOf(s, s.readings, 1200, []));
});
test('где не мерили, сводка так и говорит, а строк приборов нет', () => {
  const s = listenTo(createSession({ seed: 7, mineral: 'copper', cfg: cloneConfig() }));
  s.money = 1e6;
  const o = s.measure('mag', 600)!,
    far = o.x + o.half + 300,
    card = summaryOf(s, s.readings, far, ['Родник']);
  expect(measured(s.readings, far)).toBe(0);
  expect(card.text).toBe(skin().word.sumNone);
  expect(card.rows).toEqual([['Глазами', 'родник']]);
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
