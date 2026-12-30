/* ═══ СЛЕПАЯ ИГРА В КОНСОЛИ ═══ для агента-игрока. Он видит только то, что увидел бы человек.
   npm run play -- new copper 12          новая задача
   npm run play -- measure ip 1200        замер
   npm run play -- drill 1100 1250 540    вышка, точка X, глубина
   npm run play -- drill 1100 1250 540 1300 250   то же с изгибом
   npm run play -- end                    сдаться и увидеть недра */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planWarnings, READ, WARNING_TEXT } from '../src/core/read';
import { createSession } from '../src/core/session';
import { listenTo } from '../src/signal/signal';
import type { OreId, Reading, ToolId, WellPlan } from '../src/core/types';
import { ORES } from '../src/content/ores';
import { ROCKS } from '../src/content/rocks';
import { TOOLS } from '../src/content/tools';

const FILE = join(tmpdir(), 'terrascope-play.json');
const [cmd, ...rest] = process.argv.slice(2);
type Save = { ore: OreId; seed: number; log: any[][] };
let save: Save;
if (cmd === 'new') {
  save = { ore: (rest[0] ?? 'copper') as OreId, seed: +(rest[1] ?? 1), log: [] };
} else {
  if (!existsSync(FILE)) {
    console.error('Сначала: npm run play -- new copper 12');
    process.exit(1);
  }
  save = JSON.parse(readFileSync(FILE, 'utf8'));
}
const g = listenTo(createSession({ seed: save.seed, mineral: save.ore }));
const planOf = ([x0, x, d, bx, by]: number[]): WellPlan => ({
  x0,
  end: { x, y: g.ground(x) + d },
  bend: bx === undefined ? null : { x: bx, y: g.ground(bx) + by },
});
const apply = (a: any[]) =>
  a[0] === 'measure'
    ? g.measure(a[1], a[2], a[3])
    : a[0] === 'drill'
      ? g.drill(planOf(a.slice(1)))
      : g.giveUp();
for (const a of save.log) apply(a);

const r1 = (v: number, k = 0) => v.toFixed(k);
const show = (o: Reading) => {
  const every = (n: number) => o.pts.filter((_: any, i: number) => i % n === 0);
  if (o.id === 'mag')
    return (
      every(6)
        .map((p: any) => `${p[0]}:${r1(p[1])}`)
        .join('  ') + '  нТл'
    );
  if (o.id === 'grav')
    return (
      every(6)
        .map((p: any) => `${p[0]}:${r1(p[1], 2)}`)
        .join('  ') + '  мГал'
    );
  if (o.id === 'soil') return o.pts.map((p: any) => `${p[0]}:×${r1(p[1], 1)}`).join('  ');
  if (o.id === 'rad')
    return every(3)
      .map((p: any) => `${p[0]}: U${r1(p[1], 1)} Th${r1(p[2], 1)} K${r1(p[3], 1)}`)
      .join('  ');
  if (o.id === 'log')
    return o.min
      ? `до похожего тела около ${r1(o.min[2])} м, сторона неизвестна`
      : 'в 200 м похожего тела нет';
  if (o.id === 'snd')
    return READ.arcs(o)
      .map(
        (a: any) =>
          `яркость ${r1(a.s, 1)} на ${r1(a.y - g.ground(a.x))} м у ${r1(a.x)}, ширина ${r1(a.a * 2)}`,
      )
      .join('\n  ');
  const spots = [1, -1].flatMap((s) => READ.blobs(g, o, s, 0.24).map((b: any) => ({ ...b, s })));
  return spots.length
    ? spots
        .map(
          (b) =>
            `${o.id === 'ip' ? 'заряд' : b.s > 0 ? 'проводит' : 'не проводит'} ${r1(b.v, 2)}: x ${r1(b.x)} ±${r1(b.a)}, глубина ${r1(b.y - g.ground(b.x))} ±${r1(b.b)}`,
        )
        .join('\n  ')
    : 'ничего заметного';
};

const act = cmd === 'new' ? null : [cmd, ...rest.map((v) => (Number.isNaN(+v) ? v : +v))];
if (act) {
  if (act[0] === 'drill')
    for (const w of planWarnings(g, g.plan(planOf(act.slice(1) as number[]))))
      console.log(`на пути около ${w.d} м: ${(WARNING_TEXT as any)[w.t]}`);
  const out: any = apply(act);
  if (act[0] === 'measure')
    console.log(
      out
        ? `${TOOLS[act[1] as ToolId].n}\n  ${show(out)}`
        : 'Замер не вышел: нет денег или нечего мерить',
    );
  if (act[0] === 'drill')
    console.log(
      out
        ? `Скважина: ${out.end === 'hit' ? `НАШЛИ, точность ${r1(out.acc * 100)} %` : out.end === 'miss' ? 'пусто' : `сломались: ${out.end}`}${out.near ? ', руда рядом' : ''}. Потрачено ${out.cost + out.lost}`
        : 'Не вышло: нет денег или труба так не гнётся',
    );
  if (out !== null) save.log.push(act);
}
const o = ORES[save.ore];
console.log(
  `\nИщем: ${o.what}. ${o.look}, ${o.habit}. Карта ${g.W} м, глубина до ${g.D} м. Денег ${g.money}, задача ${g.state}`,
);
if (cmd === 'new') {
  console.log(
    'Горы',
    g.flip ? 'справа' : 'слева',
    '| приметы:',
    g.signs.map((s) => `${s.k} у ${r1(s.x)}`).join(', ') || 'нет',
    '| разломы:',
    g.cracks.map((c) => `${r1(c.x)} уклон ${r1(c.k, 2)}`).join(', '),
  );
  console.log(
    'Кровля гранита:',
    [200, 1000, 1800, 2600, 3400]
      .map((x) => `${x}: ${r1(g.regional(5, x) - g.ground(x))} м`)
      .join(', '),
    '| слои:',
    ROCKS.map((q) => q.n).join(', '),
  );
  console.log(
    'Приборы:',
    (Object.keys(TOOLS) as ToolId[]).map((id) => `${id} ${TOOLS[id].n} $${g.price(id)}`).join(', '),
  );
}
const w = g.reveal();
if (w)
  console.log(
    `Недра: цель у ${r1(w.target.x)}, глубина ${r1(w.target.y - g.ground(w.target.x))}. Прибыль ${g.profit()}`,
  );
writeFileSync(FILE, JSON.stringify(save));
