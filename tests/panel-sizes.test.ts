/* одна пластина на все графики: полосы стоят вплотную, помещаются на любом экране и оставляют место земле */
import { expect, test } from 'vitest';
import type { Reading, ToolId } from '../src/core/types';
import { curvesOf } from '../src/ui/panel/lanes';
import { layout, LOW, nearest, SIZES } from '../src/ui/panel/layout';
import { ORDINARY } from '../src/ui/profile';

const all: ToolId[] = ['mag', 'grav', 'soil', 'rad', 'cur', 'ip', 'snd'],
  sets = Array.from(
    { length: (1 << all.length) - 1 },
    (_, m) => new Set(all.filter((_, i) => (m + 1) & (1 << i))),
  ),
  /* высота, ширина, сколько внизу берут значки и кнопки, сколько должно остаться земле.
     393×728: настоящий iPhone автора в окне Telegram, снимок от 1 января 2027 */
  WINDOWS = [
    [900, 1440, 140, 190],
    [720, 1280, 140, 190],
    [844, 390, 190, 190],
    [728, 393, 190, 190],
    [667, 375, 190, 165],
    [640, 360, 190, 165],
    [390, 844, 100, 90],
    [320, 568, 100, 84],
  ] as const;

test('полосы идут вплотную сверху вниз, кривые делят одну полосу', () => {
  for (const [h, w, buttons] of WINDOWS)
    for (const has of sets)
      for (const size of ['mid', 'tall'] as const)
        for (const live of [false, true]) {
          const { lanes, height } = layout(has, h, w, { size, live, buttons }),
            bands = lanes.filter((l, i) => !i || l.top !== lanes[i - 1].top);
          let y = 0;
          for (const l of bands) {
            expect(l.top).toBe(y);
            expect(l.height).toBeGreaterThan(12);
            y += l.height;
          }
          expect(y).toBe(height);
          expect(lanes.filter((l) => l.id === 'axis')).toHaveLength(1);
          expect(lanes.at(-1)!.id).toBe('axis');
          if (has.has('mag') && has.has('grav')) expect(lanes[0].top).toBe(lanes[1].top);
        }
});
test('порядок один: что на поверхности, то выше, разрез под ним', () => {
  expect(layout(new Set(all), 900, 1440).lanes.map((l) => l.id)).toEqual([
    'mag',
    'grav',
    'soil',
    'rad',
    'section',
    'axis',
  ]);
  expect(layout(new Set(), 900)).toEqual({ lanes: [], height: 0 });
});
test('убранные графики не занимают ничего, раскрытые не меньше обычных', () => {
  for (const [h, w, buttons] of WINDOWS)
    for (const has of sets) {
      const [low, mid, tall] = SIZES.map((size) => layout(has, h, w, { size, buttons }).height);
      expect(low).toBe(0);
      expect(mid).toBeGreaterThan(40);
      expect(tall).toBeGreaterThanOrEqual(mid);
    }
});
test('земле остаётся место, кнопки не уходят за край', () => {
  for (const [h, w, buttons, least] of WINDOWS)
    for (const has of sets)
      for (const size of SIZES)
        expect(
          h - buttons - layout(has, h, w, { size, buttons }).height,
          `${w}×${h} ${size} ${[...has]}`,
        ).toBeGreaterThanOrEqual(least);
});
test('на телефоне обычная пластина занимает меньше трети окна', () => {
  for (const [h, w, buttons] of WINDOWS.filter((q) => q[1] < q[0]))
    expect(layout(new Set(all), h, w, { buttons }).height / h).toBeLessThan(0.33);
});
test('на спуске графикам не больше места, чем обычно', () => {
  for (const [h, w, buttons] of WINDOWS)
    expect(layout(new Set(all), h, w, { live: true, buttons }).height).toBeLessThanOrEqual(
      layout(new Set(all), h, w, { buttons }).height,
    );
});
test('ручку отпустили где попало: панель встаёт на ближайшую высоту', () => {
  const h = { low: 0, mid: 200, tall: 400 };
  expect(nearest(h, 10)).toBe('low');
  expect(nearest(h, 190)).toBe('mid');
  expect(nearest(h, 320)).toBe('tall');
});
test('низкое окно: счёт пластины и hud.css знают один и тот же порог', async () => {
  const { readFileSync } = await import('node:fs'),
    css = readFileSync('src/ui/hud.css', 'utf8'),
    [, screen, wide] = css.match(/@media \(max-height: (\d+)px\) and \(min-width: (\d+)px\)/)!;
  expect([Number(screen), Number(wide)]).toEqual([LOW.screen, LOW.wide]);
});

const line = (id: ToolId, v: number[]) =>
  ({ id, x: 0, half: 100, pts: v.map((q, i) => [i * 10, q]) }) as unknown as Reading;
test('у кривых одна серая полоса: обычное у магнитки и у гравики на одной высоте', () => {
  const f = { top: 10, height: 60 },
    c = curvesOf([line('mag', [0, 900, -200]), line('grav', [0, 0.4, -0.1])], f);
  for (const k of [-1, -0.5, 0, 0.5, 1])
    expect(c.Y('mag', k * ORDINARY.mag)).toBeCloseTo(c.Y('grav', k * ORDINARY.grav));
  expect(c.Y('mag', ORDINARY.mag)).toBeCloseTo(c.band[0]);
  /* самое сильное место упирается в верх, глубокая яма не вылезает вниз */
  expect(c.Y('mag', 900)).toBeCloseTo(f.top + 4);
  expect(c.Y('mag', -200)).toBeLessThanOrEqual(f.top + f.height);
  /* больше значит выше: горб остаётся горбом */
  for (let v = -200; v < 900; v += 25) expect(c.Y('mag', v + 25)).toBeLessThan(c.Y('mag', v));
});
test('слабая кривая не растягивается до находки', () => {
  const f = { top: 0, height: 60 },
    c = curvesOf([line('mag', [0, 45, -20])], f);
  expect(c.Y('mag', 45)).toBeGreaterThan(f.top + f.height * 0.4);
});
