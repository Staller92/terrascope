/* карта для Blender: линии слоёв и тела. npm run world -- copper 12 art/out/world.json */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { cloneConfig } from '../src/core/config';
import type { OreId } from '../src/core/types';
import { solveWorld } from '../src/core/well';
import { makeWorld } from '../src/core/world';

const [ore = 'copper', seed = '12', file = 'art/out/world.json'] = process.argv.slice(2);
const w = makeWorld(+seed, ore as OreId, cloneConfig());
const xs = Array.from({ length: w.W / 20 + 1 }, (_, i) => i * 20);
const r = (v: number) => +v.toFixed(1);
mkdirSync(dirname(file), { recursive: true });
writeFileSync(
  file,
  JSON.stringify({
    ore,
    seed: +seed,
    W: w.W,
    D: w.D,
    flip: w.flip,
    xs,
    layers: [0, 1, 2, 3, 4, 5].map((k) => xs.map((x) => r(w.layer(k, x)))),
    faults: w.faults,
    route:
      solveWorld(w)
        ?.r.pts.filter((_: any, i: number) => i % 4 === 0)
        .map((p: number[]) => p.map(r)) ?? [],
    bodies: w.bodies.map((b) => ({
      type: b.type,
      x: r(b.x),
      y: r(b.y),
      a: r(b.a),
      b: r(b.b),
      t: r(b.t * 100) / 100,
      target: b === w.target,
    })),
  }),
);
console.log('Записал', file);
