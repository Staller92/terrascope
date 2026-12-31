/* низкое окно, телефон на боку: кнопки в один ряд и всегда на экране */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { ToolId } from '../src/core/types';
import { layout, LOW } from '../src/ui/panel/layout';

const all: ToolId[] = ['mag', 'grav', 'soil', 'rad', 'cur', 'ip', 'snd'];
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
    [, screen, wide, block] = css.match(
      /@media \(max-height: (\d+)px\) and \(min-width: (\d+)px\) \{([\s\S]*?)\n\}/,
    )!,
    px = (rule: RegExp) => Number(block.match(rule)![1]);
  expect(Number(screen)).toBe(LOW.screen);
  expect(Number(wide)).toBe(LOW.wide);
  /* узкое низкое окно живёт по обычным правилам и в счёте, и в стилях */
  expect(layout(new Set(all), 480, 540)).not.toEqual(layout(new Set(all), 480, 844));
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
