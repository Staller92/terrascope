/* замки: что автор утвердил и что поэтому нельзя менять без его слова */
import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { matchesGlob, relative, resolve, sep } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..');
const FILE = resolve(ROOT, 'locks.json');
export const readLocks = () => JSON.parse(readFileSync(FILE, 'utf8')).locks;
export const writeLocks = (locks) => writeFileSync(FILE, JSON.stringify({ locks }, null, 2) + '\n');

const slash = (p) => p.split(sep).join('/');
/* какой замок держит этот файл */
export const lockOf = (path, locks = readLocks()) => {
  const rel = slash(relative(ROOT, resolve(ROOT, path)));
  if (rel.startsWith('..')) return null;
  return locks.find((l) => l.files.some((g) => rel === g || matchesGlob(rel, g))) ?? null;
};
export const filesOf = (globs) =>
  [...new Set(globs.flatMap((g) => globSync(g, { cwd: ROOT })))]
    .map(slash)
    .filter((f) => existsSync(resolve(ROOT, f)) && statSync(resolve(ROOT, f)).isFile())
    .sort();
/* отпечаток содержимого: ловит правку в обход редактора, например командой в консоли */
export const printOf = (globs) => {
  const h = createHash('sha256');
  for (const f of filesOf(globs))
    h.update(f)
      .update('\0')
      .update(readFileSync(resolve(ROOT, f)))
      .update('\0');
  return h.digest('hex').slice(0, 16);
};
