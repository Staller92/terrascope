/* моды меняют облик, но не механику */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { dress, type Mod, type Skin } from '../src/skins/skin';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith('.ts') ? [join(dir, f.name)] : [],
  );
const imports = (file: string) =>
  [
    ...readFileSync(file, 'utf8').matchAll(
      /^(?:import|export)\s+(type\s+)?[^;]*?from\s+'([^']+)'/gms,
    ),
  ].map((m) => ({ type: !!m[1], from: m[2] }));

test('механика не знает про облик: правила, сигнал и роботы не берут ничего из картинки', () => {
  for (const dir of ['core', 'content', 'signal', 'agents', 'lab'])
    for (const f of files(`src/${dir}`))
      for (const i of imports(f)) expect(`${f}: ${i.from}`).not.toMatch(/\/(view|ui|skins|app)\//);
});
test('облик не достаёт до недр: из правил ему видны только типы', () => {
  for (const dir of ['view', 'ui', 'skins'])
    for (const f of files(`src/${dir}`))
      for (const i of imports(f))
        if (/\/core\//.test(i.from) && !i.type) expect(`${f}: ${i.from}`).toMatch(/core\/math$/);
});
test('мод меняет только то, что назвал', () => {
  const base = {
    art: {},
    frame: { drone: [140, 96, 4, 0], truck: [190, 88, 6, 0] },
    aim: {},
    scene: {},
    trace: {},
    tone: { mag: '#111111', grav: '#222222' },
    name: {},
    lesson: { ip: 'как было' },
    word: {},
    icon: {},
    sound: {},
  } as unknown as Skin;
  const mod: Mod = {
    id: 'ocean',
    title: 'Океан',
    art: { 'gear/drone': 'mods/ocean/submarine' },
    frame: { drone: [200, 90, 10, 0] },
    tone: { mag: '#00ffcc' } as Skin['tone'],
  };
  const s = dress(base, mod);
  expect(s.art['gear/drone']).toBe('mods/ocean/submarine');
  expect(s.frame).toEqual({ drone: [200, 90, 10, 0], truck: [190, 88, 6, 0] });
  expect(s.tone).toEqual({ mag: '#00ffcc', grav: '#222222' });
  expect(s.lesson.ip).toBe('как было');
  expect(dress(base)).toEqual(base);
  expect(base.frame.drone).toEqual([140, 96, 4, 0]);
});
