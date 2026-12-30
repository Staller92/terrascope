/* честность: через сессию нельзя узнать, где руда, пока задача не кончилась */
import { expect, test } from 'vitest';
import { createSession } from '../src/core/session';
import type { OreId, ToolId } from '../src/core/types';
import { ORES } from '../src/content/ores';
import { TOOLS } from '../src/content/tools';

const ores = Object.keys(ORES) as OreId[];

test.each(ores)('%s: в сессии нет ни цели, ни её координат', (mineral) => {
  const s = createSession({ seed: 7, mineral });
  expect(s.reveal()).toBeNull();
  const seen = new Set<unknown>();
  const words: string[] = [];
  const walk = (v: any) => {
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    for (const [k, q] of Object.entries(v)) {
      words.push(k);
      walk(q);
    }
  };
  walk(s);
  expect(words).not.toContain('target');
  expect(words).not.toContain('bodies');
});

test('после конца задачи недра открываются', () => {
  const s = createSession({ seed: 7, mineral: 'gold' });
  s.giveUp();
  expect(s.reveal()?.target.type).toBe('gold');
});

test('прибор стоит денег и не меряет в долг', () => {
  const s = createSession({ seed: 3, mineral: 'iron' });
  let spent = 0;
  while (s.state === 'play') {
    const o = s.measure('snd', 1000);
    if (!o) break;
    spent += s.price('snd');
  }
  expect(s.money).toBe(6000 - spent);
  expect(s.money).toBeGreaterThanOrEqual(0);
});

test('у каждого прибора есть подсказка и цена', () => {
  for (const id of Object.keys(TOOLS) as ToolId[]) {
    expect(TOOLS[id].hint.length).toBeGreaterThan(5);
    expect(TOOLS[id].price).toBeGreaterThan(0);
  }
});
