/* в начале каждого разговора Claude сразу видит, где мы остановились и что закрыто */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readLocks, ROOT } from '../../tools/locks-lib.mjs';

console.log(readFileSync(resolve(ROOT, 'docs/now.md'), 'utf8').trim());
console.log('\nЗакрыто автором:');
for (const l of readLocks()) console.log(`- ${l.id}: ${l.words} (${l.files.join(', ')})`);
