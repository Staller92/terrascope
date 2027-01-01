/* подпись автора одна и та же везде, где она стоит: в игре, на заставке, в README и в LICENSE */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { AUTHOR } from '../src/content/author';

test('каждая ссылка автора стоит на заставке, в README и в LICENSE', () => {
  expect(AUTHOR.links.length).toBeGreaterThan(0);
  for (const file of ['index.html', 'README.md', 'LICENSE']) {
    const text = readFileSync(file, 'utf8');
    for (const a of AUTHOR.links) expect(text, `${file}: ${a.where}`).toContain(a.url);
  }
});
test('на заставке и в README подпись это ссылки, а не просто слова', () => {
  const page = readFileSync('index.html', 'utf8'),
    readme = readFileSync('README.md', 'utf8');
  for (const a of AUTHOR.links) {
    expect(page).toContain(`<a href="${a.url}"`);
    expect(readme).toContain(`](${a.url})`);
  }
  expect(readFileSync('LICENSE', 'utf8')).toContain(String(AUTHOR.year));
});
