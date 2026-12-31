/* npm run lock -- <имя> "<что понравилось, словами автора>" <файлы или маски>
   npm run unlock -- <имя> "<зачем открываем>"
   npm run locks                                     всё ли закрытое на месте */
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { filesOf, printOf, readLocks, ROOT, writeLocks } from './locks-lib.mjs';

const [cmd, id, words, ...globs] = process.argv.slice(2);
const day = new Date().toISOString().slice(0, 10);
const locks = readLocks();
const note = (t) => appendFileSync(resolve(ROOT, 'memory/DECISIONS.md'), `\n- ${day}. ${t}`);
const stop = (t) => {
  console.error(t);
  process.exit(1);
};

if (cmd === 'lock') {
  if (!id || !words || !globs.length)
    stop('Нужно: npm run lock -- <имя> "<что понравилось>" <файлы>');
  if (!filesOf(globs).length) stop(`Таких файлов нет: ${globs.join(', ')}`);
  const next = locks.filter((l) => l.id !== id);
  next.push({ id, words, since: day, files: globs, print: printOf(globs) });
  writeLocks(next);
  note(`🔒 **${id}**: ${words}. Файлы: ${globs.map((g) => `\`${g}\``).join(', ')}`);
  console.log(`Закрыто: ${id}, файлов ${filesOf(globs).length}`);
} else if (cmd === 'unlock') {
  const l = locks.find((q) => q.id === id);
  if (!l)
    stop(`Нет такого замка: ${id}. Есть: ${locks.map((q) => q.id).join(', ') || 'ни одного'}`);
  if (!words) stop('Напиши, зачем открываем: это попадёт в журнал решений');
  writeLocks(locks.filter((q) => q !== l));
  note(`🔓 **${id}**: ${words}`);
  console.log(`Открыто: ${id}`);
} else {
  let bad = 0;
  for (const l of locks) {
    const ok = printOf(l.files) === l.print;
    if (!ok) bad++;
    console.log(
      ok ? '✓' : '✗',
      l.id,
      '·',
      l.words,
      ok ? '' : '\n   содержимое изменилось: верни файлы из git или спроси автора и закрой заново',
    );
  }
  if (!locks.length) console.log('Замков пока нет');
  process.exit(bad ? 1 : 0);
}
