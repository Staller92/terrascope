/* отпечаток ядра. npm run golden переписывает эталон, делать это можно только по слову автора */
import { writeFileSync } from 'node:fs';
import { cloneConfig } from '../src/core/config';
import { createSession } from '../src/core/session';
import type { OreId, ToolId } from '../src/core/types';
import { makeWorld } from '../src/core/world';
import { ORES } from '../src/content/ores';
import { playOne } from '../src/lab/arena';

const round = (v: any) => (typeof v === 'number' ? +v.toFixed(4) + 0 : (v ?? null));
const LINE_TOOLS: ToolId[] = ['mag', 'grav', 'cur', 'ip', 'snd', 'soil', 'rad'];

export const goldenKeys = () =>
  Object.keys(ORES).flatMap((m) => Array.from({ length: 12 }, (_, i) => `${m}:${i + 1}`));

export const goldenCase = (key: string) => {
  const [m, n] = key.split(':'),
    ore = m as OreId,
    seed = +n,
    cfg = cloneConfig(),
    w = makeWorld(seed, ore, cfg);
  const session = createSession({ seed, mineral: ore, cfg });
  const read = LINE_TOOLS.map((id) => {
    const o = session.measure(id, 1800)!;
    const values: number[] = o.pts
      ? o.pts.flat()
      : o.v
        ? Array.from(o.v as Float32Array, (v) => (Number.isNaN(v) ? 9 : v))
        : o.lines.flatMap((l: any) => [l.s, ...l.p.flat()]);
    return [
      id,
      values.length,
      values.reduce((h, v) => (h * 31 + Math.round(v * 1000)) % 1000003, 0),
    ];
  });
  const g = playOne('geo', ore, seed, cfg, undefined);
  return {
    bodies: w.bodies.map((b) => [b.type, ...[b.x, b.y, b.a, b.b, b.t].map(round)]),
    layers: [400, 1700, 3100].map((x) => [0, 1, 2, 3, 4, 5].map((k) => round(w.layer(k, x)))),
    signs: w.signs.map((q: any) => [q.k, round(q.x)]),
    read,
    geo: [g.win, g.profit, g.holes, g.tools],
  };
};

if (process.argv[2] === '--write') {
  const all = Object.fromEntries(goldenKeys().map((k) => [k, goldenCase(k)]));
  writeFileSync(new URL('../tests/golden-core.json', import.meta.url), JSON.stringify(all));
  console.log('Эталон переписан:', Object.keys(all).length, 'карт');
}
