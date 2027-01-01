/* подпись автора одна и та же везде, где она стоит: в разделе «Об игре», в README и в LICENSE */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { AUTHOR } from '../src/content/author';

test('каждая ссылка автора стоит в README и в LICENSE', () => {
  expect(AUTHOR.links.length).toBeGreaterThan(0);
  for (const file of ['README.md', 'LICENSE']) {
    const text = readFileSync(file, 'utf8');
    for (const a of AUTHOR.links) expect(text, `${file}: ${a.where}`).toContain(a.url);
  }
});
test('в README подпись это ссылки, а на заставке имени автора нет: оно в разделе «Об игре»', () => {
  const page = readFileSync('index.html', 'utf8'),
    readme = readFileSync('README.md', 'utf8');
  for (const a of AUTHOR.links) {
    expect(page.slice(page.indexOf('<body>'))).not.toContain(a.nick);
    expect(readme).toContain(`](${a.url})`);
  }
  expect(readFileSync('src/ui/about.ts', 'utf8')).toContain('AUTHOR.links');
  expect(readFileSync('LICENSE', 'utf8')).toContain(String(AUTHOR.year));
});
