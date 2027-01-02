/* битые записи: игра обязана открыться с любым мусором в хранилище */
import { describe, expect, it } from 'vitest';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import { newCamp, parseCamp, replayCamp, type Camp } from '../src/meta/camp';
import { mergeJournals, parseJournal, rankOf } from '../src/meta/journal';

const site = () => createSession({ seed: 7, mineral: 'iron', cfg: cloneConfig() });
describe('битая экспедиция', () => {
  const bad: unknown[][] = [
    [null],
    [['spud']],
    [['spud', 400, null]],
    [['measure', 'нет такого', 5]],
    [['measure', 'mag', null], ['lift']],
    [['go', 900]],
    [
      ['spud', 400, [{ x: 400, y: 600 }]],
      ['go', Infinity],
    ],
    [
      ['spud', 400, [{ x: 400, y: 600 }]],
      ['steer', 'куда'],
    ],
    ['мусор'],
  ];
  it.each(bad.map((d) => [JSON.stringify(d), d]))('%s: новый участок, а не ошибка', (_, deeds) => {
    const c = { ...newCamp({ seed: 7, ore: 'iron', stage: 1, streak: 0 }), deeds } as Camp;
    expect(replayCamp(site(), c)).toBe(null);
  });
  it('чужая запись не открывается', () => {
    for (const t of ['', '{', '5', '[]', '{"rules":1}', '{"rules":1,"seed":"x","deeds":[]}'])
      expect(parseCamp(t)).toBe(null);
  });
});
describe('битый журнал', () => {
  const all = [
    '{"xp":5,"relics":"абв","done":"что-то","wins":"много"}',
    '{"xp":-3,"tasks":null,"cash":"5"}',
    '{"xp":1e300,"relics":{"dino":-1,"fern":"2","amber":2},"done":[9,-1,null,0.5,2]}',
  ].map((t) => parseJournal(t)!);
  it('в счётах только целые числа не меньше нуля', () => {
    for (const j of [...all, mergeJournals(all[0], all[2])]) {
      for (const k of ['xp', 'wins', 'tasks', 'stage', 'streak', 'cash'] as const)
        expect(Number.isInteger(j[k]) && j[k] >= 0, `${k}: ${j[k]}`).toBe(true);
      for (const n of Object.values(j.relics)) expect(n).toBeGreaterThan(0);
      for (const n of j.done) expect([0, 1, 2, 3, 4, 5]).toContain(n);
      expect(rankOf(j.xp).part).toBeGreaterThanOrEqual(0);
    }
  });
  it('целое не теряется', () => {
    expect(all[2].relics).toEqual({ amber: 2 });
    expect(all[2].done).toContain(2);
  });
});
