import { expect, test } from 'vitest';
import type { ToolId } from '../src/core/types';
import { layout } from '../src/ui/panel/layout';

const all: ToolId[] = ['mag', 'grav', 'soil', 'rad', 'cur', 'ip', 'snd'];
test('дорожки не налезают друг на друга и помещаются в панель', () => {
  for (const screen of [480, 520, 738, 900, 1440])
    for (let m = 1; m < 1 << all.length; m++) {
      const { lanes, height } = layout(new Set(all.filter((_, i) => m & (1 << i))), screen);
      lanes.forEach((l, i) => {
        expect(l.height).toBeGreaterThan(13);
        if (i) expect(l.top).toBeGreaterThanOrEqual(lanes[i - 1].top + lanes[i - 1].height);
      });
      const last = lanes[lanes.length - 1];
      expect(last.top + last.height).toBeLessThanOrEqual(height);
      if (screen > 600) expect(height).toBeLessThanOrEqual((screen - 150) * 0.52);
      expect(lanes.filter((l) => l.id === 'axis')).toHaveLength(1);
    }
});
test('без снимков панели нет, порядок как на картинке автора', () => {
  expect(layout(new Set(), 900)).toEqual({ lanes: [], height: 0 });
  expect(layout(new Set(all), 900).lanes.map((l) => l.id)).toEqual([
    'soil',
    'rad',
    'section',
    'axis',
    'mag',
    'grav',
  ]);
  expect(layout(new Set<ToolId>(['mag']), 900).lanes.map((l) => l.id)).toEqual(['mag', 'axis']);
});
