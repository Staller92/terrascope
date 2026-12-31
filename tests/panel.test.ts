import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Reading, ToolId } from '../src/core/types';
import { layout, LOW } from '../src/ui/panel/layout';
import { say } from '../src/ui/profile';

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
test('телефон на боку: панель и ряд кнопок помещаются, земля остаётся', () => {
  for (let m = 1; m < 1 << all.length; m++) {
    const { lanes, height } = layout(new Set(all.filter((_, i) => m & (1 << i))), 390);
    expect(height + LOW.row).toBeLessThanOrEqual(390 - 120);
    lanes.forEach((l, i) => {
      expect(l.height).toBeGreaterThan(13);
      if (i) expect(l.top).toBeGreaterThanOrEqual(lanes[i - 1].top + lanes[i - 1].height);
    });
  }
  expect(layout(new Set(all), 390).lanes).toHaveLength(6);
  /* и на самом низком телефоне кнопки не уходят за край */
  expect(layout(new Set(all), 320).height + LOW.row).toBeLessThan(320);
});
test('низкое окно: счёт панели и hud.css знают одни и те же числа', () => {
  const css = readFileSync(new URL('../src/ui/hud.css', import.meta.url), 'utf8'),
    [, screen, block] = css.match(/@media \(max-height: (\d+)px\)[^{]*\{([\s\S]*?)\n\}/)!,
    px = (rule: RegExp) => Number(block.match(rule)![1]);
  expect(Number(screen)).toBe(LOW.screen);
  /* рамка, зазор под панелью, кнопка, поле снизу */
  expect(
    1 + px(/margin-bottom: (\d+)px/) + px(/\n\s+height: (\d+)px/) + px(/padding-bottom: (\d+)px/),
  ).toBe(LOW.row);
});
test('телефон прямо и компьютер под низкое окно не попадают', () => {
  for (const screen of [738, 844, 900]) expect(screen).toBeGreaterThan(LOW.screen);
  const sizes = (screen: number) => layout(new Set(all), screen).lanes.map((l) => l.height);
  expect(sizes(844)).toEqual([21, 24, 165, 18, 41, 41]);
  expect(sizes(900)).toEqual([24, 27, 186, 18, 46, 46]);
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

test('подпись под курсором берёт ту съёмку, что достала глубже', () => {
  const nx = 40,
    ny = 40,
    st = 10;
  const shot = (gx: number, floor: (i: number) => number, hot: number) => {
    const v = new Float32Array(nx * ny).fill(NaN);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < floor(i); j++) v[j * nx + i] = j > 25 ? hot : 0.02;
    return { id: 'ip', gx, nx, ny, st, v } as unknown as Reading;
  };
  const deep = shot(0, () => 38, 1),
    shallow = shot(0, () => 15, 0);
  expect(say([deep, shallow], 'ip', 200)).toMatch(/^заряд/);
  expect(say([shallow], 'ip', 200)).toBe('до 300 м нет заряда');
});
