/* эталон ядра: 72 карты, показания приборов и партии робота совпадают с прототипом до четвёртого знака.
   Если правила меняются намеренно: npm run golden, и в memory/DECISIONS.md строка, что и зачем поменялось */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { goldenCase, goldenKeys } from '../tools/golden';

const golden = JSON.parse(readFileSync(new URL('./golden-core.json', import.meta.url), 'utf8'));

test('в эталоне те же карты', () => {
  expect(goldenKeys()).toEqual(Object.keys(golden));
});
test.each(Object.keys(golden))('карта %s', (key) => {
  expect(goldenCase(key)).toEqual(golden[key]);
});
