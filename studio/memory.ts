/* память проекта: конвейер сам дописывает неполадки, неудачи и принятое. Формат строк простой, автор правит их руками */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const file = (dir: string, name: string) => join(dir, 'memory', name);
const read = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8') : '');
const day = () => new Date().toLocaleDateString('sv-SE');
/* одна строка без переводов: список остаётся списком */
const flat = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]*$/, '.');

const nextId = (text: string, letter: string) =>
  Math.max(
    0,
    ...[...text.matchAll(new RegExp(`\\*\\*${letter}(\\d+)\\*\\*`, 'g'))].map((m) => +m[1]),
  ) + 1;
/* вставить строку в конец раздела, а без раздела в конец файла */
const into = (text: string, section: string, line: string) => {
  if (!section) return `${text.trimEnd()}\n${line}\n`;
  const at = text.indexOf(`## ${section}`);
  if (at < 0) return `${text.trimEnd()}\n\n## ${section}\n${line}\n`;
  const next = text.indexOf('\n## ', at + 4),
    end = next < 0 ? text.length : next;
  return `${text.slice(0, end).trimEnd()}\n${line}\n${next < 0 ? '' : text.slice(end)}`;
};
const words = (s: string) => new Set(s.toLowerCase().match(/[a-zа-яё0-9]{5,}/g) ?? []);
/* та же неполадка другими словами: больше половины общих длинных слов */
export const alike = (a: string, b: string) => {
  const x = words(a),
    y = words(b),
    common = [...x].filter((w) => y.has(w)).length;
  return common >= 3 && common / Math.max(1, Math.min(x.size, y.size)) > 0.5;
};

export const addIssues = (dir: string, list: { area: string; weight: string; text: string }[]) => {
  const path = file(dir, 'KNOWN_ISSUES.md');
  let t = read(path);
  const added: string[] = [];
  for (const q of list) {
    if (t.split('\n').some((l) => l.startsWith('- **K') && alike(l, q.text))) continue;
    const id = `K${nextId(t, 'K')}`;
    t = into(t, 'Открыто', `- **${id}** (${q.area}, ${q.weight}). ${flat(q.text)}`);
    added.push(id);
  }
  if (added.length) writeFileSync(path, t);
  return added;
};
/* закрытое уходит вниз, номер остаётся */
export const closeIssues = (dir: string, ids: string[], by: string) => {
  const done: string[] = [];
  for (const [name, letter] of [
    ['KNOWN_ISSUES.md', 'K'],
    ['BACKLOG.md', 'B'],
  ] as const) {
    const path = file(dir, name);
    let t = read(path);
    for (const id of ids.filter((q) => q.startsWith(letter))) {
      const line = t.split('\n').find((l) => l.startsWith(`- **${id}**`)),
        shut = t.indexOf('## Закрыто');
      if (!line || (shut >= 0 && t.indexOf(line) > shut)) continue;
      t = into(t.replace(`${line}\n`, ''), 'Закрыто', `${line} Закрыто: ${by}, ${day()}.`);
      done.push(id);
    }
    writeFileSync(path, t);
  }
  return done;
};
export const addFailure = (dir: string, approach: string, title: string, why: string) => {
  const path = file(dir, 'FAILED_APPROACHES.md'),
    t = read(path);
  writeFileSync(
    path,
    into(t, '', `- **F${nextId(t, 'F')}** \`${approach}\`. ${flat(title)} ${flat(why)} ${day()}.`),
  );
};
export const addChange = (dir: string, mark: string, title: string, why: string) => {
  const path = file(dir, 'CHANGELOG.md'),
    t = read(path),
    at = t.indexOf('\n- ');
  const line = `- ${day()}. ${flat(title)} ${flat(why)} \`${mark}\``;
  writeFileSync(
    path,
    at < 0 ? `${t.trimEnd()}\n\n${line}\n` : `${t.slice(0, at)}\n${line}${t.slice(at)}`,
  );
};
export const addDecision = (dir: string, text: string) => {
  const path = file(dir, 'DECISIONS.md');
  writeFileSync(path, into(read(path), '', `- ${day()}. ${flat(text)}`));
};
/* сколько раз этот подход уже отвергнут: и записано в памяти, и в базе */
export const failedBefore = (dir: string, approach: string) =>
  read(file(dir, 'FAILED_APPROACHES.md')).split(`\`${approach}\``).length - 1;
export const openIssues = (dir: string) => {
  const t = read(file(dir, 'KNOWN_ISSUES.md')),
    shut = t.indexOf('## Закрыто');
  return (shut < 0 ? t : t.slice(0, shut))
    .split('\n')
    .filter((l) => l.startsWith('- **K'))
    .map((l) => ({ id: l.match(/\*\*(K\d+)\*\*/)![1], text: l.replace(/^- \*\*K\d+\*\* ?/, '') }));
};
