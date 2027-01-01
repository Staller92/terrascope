/* прибор учит читать ответ, но не решает: несколько кандидатов и ни слова о том, кто из них настоящий */
import { expect, test } from 'vitest';
import { versionOf } from '../src/app/versions';
import { RELICS } from '../src/content/relics';
import { MATERIALS, ROCKS } from '../src/content/rocks';
import { ORES } from '../src/content/ores';
import { createSession } from '../src/core/session';
import type { OreId, ToolId } from '../src/core/types';
import { listenTo } from '../src/signal/signal';
import { EFFORT, ROCK } from '../src/skins/wall';
import { BRIEF, LESSON, VERSION } from '../src/skins/words';

const KIT: ToolId[] = ['mag', 'grav', 'cur', 'ip', 'snd', 'soil', 'rad'];
/* как вещество названо в тексте */
const WORD: Record<string, RegExp> = {
  iron: /желез/,
  copper: /медь/,
  gold: /золот/,
  oil: /нефть/,
  diamond: /трубк/,
  hard: /базальт/,
  water: /вода/,
  void: /пустота/,
  graphite: /графит/,
};
const named = (t: string) => Object.keys(WORD).filter((k) => WORD[k].test(t));

test('у каждой руды есть задание, у каждого прибора урок', () => {
  for (const id of Object.keys(ORES) as OreId[])
    for (const t of Object.values(BRIEF[id]).flat(2)) expect(t.length).toBeGreaterThan(1);
  for (const id of KIT)
    for (const t of Object.values(LESSON[id]!)) expect(t.length).toBeGreaterThan(10);
});
test('признак в задании и прибор рядом с ним не врут: вещество так и отвечает', () => {
  const by: Record<string, (m: any, t: string) => boolean> = {
    mag: (m) => m.k > 1000,
    grav: (m, t) => (/легче/.test(t) ? m.r < -0.3 : m.r > 0.5),
    cur: (m, t) => (/не проводит/i.test(t) ? m.c < -0.5 : m.c > 0.6),
    ip: (m) => m.p > 0.8,
    snd: (m) => m.s > 0.7,
    rad: (m, t) => (/уран/.test(t) ? m.g[0] > 0 && !m.g[1] : m.g[2] > 0),
    soil: () => true,
  };
  for (const id of Object.keys(ORES) as OreId[]) {
    expect(BRIEF[id].tells.length, id).toBeGreaterThan(0);
    for (const [text, tool] of BRIEF[id].tells)
      expect(by[tool]((MATERIALS as any)[id], text), `${id}: ${text}, ${tool}`).toBe(true);
  }
});
test('карточка породы есть у каждого слоя, а крепость берётся из правил', () => {
  for (const r of ROCKS) {
    expect(ROCK[r.t], r.n).toBeDefined();
    expect(EFFORT.some(([h]) => r.h <= h)).toBe(true);
    /* что бывает внутри, совпадает с тем, что правила туда кладут */
    const k = ROCKS.indexOf(r),
      held = ROCK[r.t].holds;
    for (const [word, id] of [
      ['бивни', 'tusk'],
      ['ящер', 'dino'],
      ['трилобит', 'trilobite'],
      ['папоротник', 'fern'],
      ['ихтиозавр', 'ichthyo'],
      ['ракушк', 'shells'],
    ] as const)
      if (held.includes(word) || RELICS[id].k.length === 1)
        expect(held.includes(word), `${r.n}: ${word}`).toBe(RELICS[id].k.includes(k));
  }
});
test('в громком ответе минимум два кандидата, и каждый умеет так отвечать', () => {
  const can: Record<string, (m: any) => boolean> = {
    'mag+': (m) => m.k > 1000,
    'grav+': (m) => m.r > 0.5,
    'grav-': (m) => m.r < -0.3,
    'cur+': (m) => m.c > 0.6,
    'cur-': (m) => m.c < -0.5,
    'ip+': (m) => m.p > 0.8,
    'snd+': (m) => m.s > 0.7,
  };
  for (const [key, ok] of Object.entries(can)) {
    const who = named(VERSION[key].so);
    expect(who.length, key).toBeGreaterThan(1);
    for (const id of who) expect(ok((MATERIALS as any)[id]), `${key}: ${id}`).toBe(true);
  }
});
test('на любой ответ любого прибора есть слова, и место он называет только из съёмки', () => {
  const keys = new Set<string>();
  for (const mineral of Object.keys(ORES) as OreId[])
    for (let seed = 1; seed <= 25; seed++)
      for (const id of KIT) {
        const s = listenTo(createSession({ seed, mineral })),
          o = s.measure(id, 1200)!,
          a = versionOf(o);
        expect(VERSION[a.key], a.key).toBeDefined();
        if (a.x !== null) expect(Math.abs(a.x - 1200)).toBeLessThanOrEqual(o.half + 30);
        keys.add(a.key);
      }
  expect(keys.size).toBeGreaterThan(14);
});
