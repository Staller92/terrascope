/* замок держит: правку закрытого файла охранник запрещает, открытого пропускает */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { filesOf, readLocks } from '../tools/locks-lib.mjs';

const root = resolve(import.meta.dirname, '..');
const guard = (file: string) =>
  spawnSync('node', [resolve(root, '.claude/hooks/guard.mjs')], {
    input: JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: resolve(root, file) } }),
    encoding: 'utf8',
  });

test('каждый замок держит свои файлы', () => {
  for (const lock of readLocks())
    for (const file of filesOf(lock.files)) {
      const out = guard(file);
      expect(out.status).toBe(0);
      expect(JSON.parse(out.stdout).hookSpecificOutput.permissionDecision).toBe('deny');
    }
});
test('незакрытый файл править можно', () => {
  expect(guard('docs/now.md').stdout).toBe('');
});
