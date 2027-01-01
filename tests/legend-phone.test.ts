/* телефон прямо: ответ каждого прибора разреза стоит в своей строке и виден целиком */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { DEPTHS } from '../src/content/depths';
import type { ToolId } from '../src/core/types';
import { IN_SECTION, layout, legend, NARROW, TAG } from '../src/ui/panel/layout';

/* самые длинные ответы. Точек на знак берём с запасом: на снимке panel-12 выходит 6,5 */
const SIGN = 7,
  LONG: Partial<Record<ToolId, [string, string]>> = {
    cur: ['ERT', 'до 1 500 м обычно'],
    ip: ['IP', 'заряд, 1 300–1 700 м'],
    snd: ['Сейсмика', 'эхо ≈ 300, 600, 1 100, 1 200 м'],
  };
const css = readFileSync(new URL('../src/ui/hud.css', import.meta.url), 'utf8'),
  rule = (name: string) => css.slice(css.indexOf(`\n${name} {`)).match(/\{([\s\S]*?)\n\}/)![1],
  chip = rule('#hud .chip'),
  gap = Number(chip.match(/gap: (\d+)px/)![1]),
  [, right, left] = chip.match(/padding: 1px (\d+)px 1px (\d+)px/)!.map(Number),
  icon = Number(rule('.swatch').match(/width: (\d+)px/)![1]);
/* поля, значок, название, ответ */
const wide = (id: ToolId) => {
  const [name, answer] = LONG[id]!;
  return left + icon + gap + name.length * SIGN + gap + answer.length * SIGN + right;
};
const sets = Array.from({ length: 7 }, (_, m) => IN_SECTION.filter((_, i) => (m + 1) & (1 << i)));
const others: ToolId[][] = [[], ['mag', 'grav', 'soil', 'rad']];

test('390 точек: при любом сочетании каждый ответ целиком в своей строке', () => {
  expect(sets).toHaveLength(7);
  for (const ids of sets) {
    const l = legend(new Set(ids), 390);
    expect(l.stack).toBe(true);
    expect(l.rows).toBe(ids.length);
    /* шкала глубин начинается за 62 точки до правого края */
    for (const id of ids) expect(wide(id)).toBeLessThanOrEqual(390 - 62);
    /* рядом два ответа не встали бы: строк ровно столько, сколько нужно */
    if (ids.length > 1) expect(ids.reduce((n, id) => n + wide(id), 0)).toBeGreaterThan(390);
  }
});
test('панель растёт вверх под строки, а разрез прежней высоты', () => {
  for (const ids of sets)
    for (const more of others) {
      const has = new Set([...ids, ...more]),
        was = layout(has, 844),
        now = layout(has, 844, 390),
        add = now.height - was.height;
      expect(add).toBe(legend(has, 390).add);
      if (ids.length === 1 && ids[0] !== 'snd') expect(add).toBe(0);
      expect(add).toBeLessThanOrEqual([0, 10, 28, 46][ids.length]);
      expect(now.lanes.map((l) => [l.id, l.height])).toEqual(
        was.lanes.map((l) => [l.id, l.height]),
      );
      /* вниз съезжают только разрез и то, что под ним */
      const at = now.lanes.findIndex((l) => l.id === 'section');
      now.lanes.forEach((l, i) => expect(l.top - was.lanes[i].top).toBe(i < at ? 0 : add));
    }
});
test('короткий телефон: и при всех семи приборах разрез не сжат ради строк', () => {
  const tall = (l: ReturnType<typeof layout>) => l.lanes.find((q) => q.id === 'section')!.height;
  for (const screen of [667, 740, 800, 844])
    for (const ids of sets) {
      const has = new Set([...ids, ...others[1]]),
        was = layout(has, screen),
        now = layout(has, screen, 360);
      expect(tall(now)).toBeGreaterThanOrEqual(tall(was));
      expect(now.height).toBeLessThanOrEqual(was.height + legend(has, 360).add);
    }
});
test('легенда не лезет на соседнюю дорожку и не закрывает линии эха', () => {
  for (const ids of sets)
    for (const more of others) {
      const { lanes } = layout(new Set([...ids, ...more]), 844, 390),
        at = lanes.findIndex((l) => l.id === 'section'),
        s = lanes[at],
        { rows, row, up } = s.legend!,
        top = s.top - up,
        floor = at ? lanes[at - 1].top + lanes[at - 1].height : 0;
      expect(top).toBeGreaterThanOrEqual(floor);
      if (!ids.includes('snd')) continue;
      /* выше 250 м сейсмика не слышит. Самая толстая белая линия 2,5 точки, половина с запасом 1,5 */
      expect(top + rows * row).toBeLessThanOrEqual(
        s.top + (DEPTHS.snd[0] / DEPTHS.map) * s.height - 1.5,
      );
    }
});
test('компьютер и телефон на боку: подписи в один ряд', () => {
  for (const [screen, width] of [
    [390, 844],
    [900, 1440],
  ])
    for (const ids of sets) {
      const has = new Set(ids);
      expect(legend(has, width)).toEqual({ stack: false, rows: 1, row: 22, up: 0, add: 0 });
      const all = layout(has, screen, width),
        s = all.lanes[0];
      /* на боку разрез низкий, и подписи закрыли бы верхние 500 м: у них своя строка */
      expect([s.id, s.top]).toEqual(['section', screen < 500 ? 2 + TAG.low : 2]);
      expect(all.height).toBe(layout(has, screen).height);
    }
  /* граница узкого экрана */
  expect(legend(new Set(IN_SECTION), NARROW.wide).rows).toBe(3);
  expect(legend(new Set(IN_SECTION), NARROW.wide + 1).rows).toBe(1);
});
test('стили берут высоту строки и подъём из того же счёта', () => {
  expect(rule('.stack .legend')).toContain('margin-top: calc(-1 * var(--up))');
  expect(rule('#hud .stack .legend .chip')).toContain('min-height: var(--row)');
  /* пустое место легенды пропускает палец в разрез, названия приборов нажимаются */
  expect(rule('.stack .legend')).toContain('pointer-events: none');
  expect(rule('#hud .stack .legend .chip')).toContain('pointer-events: auto');
  /* шрифт у легенды один на всех экранах */
  expect(chip).toContain('font-size: 13px');
  expect(rule('#hud .stack .legend .chip')).not.toContain('font-size');
});
