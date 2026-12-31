/* высоту панели выбирает игрок: свёрнута, обычная, раскрыта. Подписи никогда не лежат на данных */
import { expect, test } from 'vitest';
import type { ToolId } from '../src/core/types';
import { layout, nearest, SIZES, TAG } from '../src/ui/panel/layout';

const all: ToolId[] = ['mag', 'grav', 'soil', 'rad', 'cur', 'ip', 'snd'],
  sets = Array.from(
    { length: (1 << all.length) - 1 },
    (_, m) => new Set(all.filter((_, i) => (m + 1) & (1 << i))),
  ),
  /* окно: высота и ширина. Компьютер, маленький компьютер, телефон прямо, старый телефон */
  WINDOWS = [
    [900, 1440],
    [800, 1280],
    [844, 390],
    [667, 375],
  ];

test('три высоты идут по порядку, и раскрытая оставляет место земле', () => {
  for (const [h, w] of WINDOWS)
    for (const has of sets) {
      const [low, mid, tall] = SIZES.map((size) => layout(has, h, w, { size }).height);
      expect(low).toBeLessThanOrEqual(mid);
      expect(tall).toBeGreaterThanOrEqual(mid);
      expect(low).toBeLessThan(100);
      if (h > 700) expect(h - 150 - tall).toBeGreaterThanOrEqual(190);
    }
});
test('подпись стоит в своей строке: ни одна дорожка под неё не заходит', () => {
  for (const [h, w] of WINDOWS)
    for (const has of sets)
      for (const size of SIZES)
        for (const live of [false, true]) {
          const { lanes, tags, height } = layout(has, h, w, { size, live });
          for (const t of tags)
            for (const l of lanes)
              expect(
                t.top + TAG.row <= l.top || t.top >= l.top + l.height,
                `${h}×${w} ${size}: ${t.ids} и ${l.id}`,
              ).toBe(true);
          for (const l of lanes) expect(l.top + l.height).toBeLessThanOrEqual(height);
        }
});
test('у каждого измеренного прибора есть подпись, кроме свёрнутой панели', () => {
  for (const [h, w] of [...WINDOWS, [390, 844]])
    for (const has of sets)
      for (const size of ['mid', 'tall'] as const) {
        const { tags, lanes } = layout(has, h, w, { size }),
          named = new Set(tags.flatMap((t) => t.ids));
        for (const id of has)
          expect(named.has(id) || lanes.some((l) => l.id === 'section')).toBe(true);
      }
});
test('на спуске графикам меньше места, чем обычно', () => {
  const has = new Set<ToolId>(['mag', 'grav', 'cur', 'ip', 'snd']);
  for (const [h, w] of WINDOWS)
    expect(layout(has, h, w, { live: true }).height).toBeLessThanOrEqual(layout(has, h, w).height);
});
test('ручку отпустили где попало: панель встаёт на ближайшую высоту', () => {
  const h = { low: 70, mid: 300, tall: 460 };
  expect(nearest(h, 10)).toBe('low');
  expect(nearest(h, 200)).toBe('mid');
  expect(nearest(h, 390)).toBe('tall');
});
test('раскрытая панель не выталкивает кнопки: шапка, фраза, графики и кнопки вместе не выше экрана', () => {
  /* сколько занимают сами кнопки, замерено npm run fit */
  for (const [h, w, buttons, least] of [
    [900, 1440, 88, 190],
    [720, 1280, 88, 190],
    [844, 390, 184, 190],
    [667, 375, 170, 170],
    [640, 360, 170, 165],
    [390, 844, 61, 104],
  ])
    for (const has of sets)
      for (const size of SIZES)
        expect(
          h - buttons - layout(has, h, w, { size, buttons }).height,
          `${w}×${h} ${size} ${[...has]}`,
        ).toBeGreaterThanOrEqual(least);
});
