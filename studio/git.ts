/* Git: принятая версия живёт в ветке studio/stable, каждая работа в своей копии папки.
   Ветки автора и main конвейер не трогает никогда */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, rmSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const STABLE = 'studio/stable';
export const nameOf = (id: number) => String(id).padStart(3, '0');

export const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trimEnd();
export const tryGit = (cwd: string, ...args: string[]) => {
  try {
    return git(cwd, ...args);
  } catch {
    return null;
  }
};
/* подпись конвейера: чужое имя в истории не появляется */
const AS = [
  '-c',
  'user.name=Terrascope Studio',
  '-c',
  'user.email=studio@terrascope.local',
  '-c',
  'commit.gpgsign=false',
];

const lend = (root: string, dir: string) => {
  const mods = join(dir, 'node_modules');
  if (!existsSync(mods)) symlinkSync(resolve(root, 'node_modules'), mods, 'dir');
};
export const repo = (root: string, home: string) => {
  const stable = join(home, 'stable'),
    work = (id: number, name = '') => join(home, 'work', nameOf(id) + (name && `-${name}`));
  return {
    stable,
    work,
    head: (dir = stable) => git(dir, 'rev-parse', 'HEAD'),
    /* отпечаток самой игры: память и отчёты его не меняют, поэтому прежние замеры остаются в силе */
    tree: (dir = stable) =>
      createHash('sha256')
        .update(
          ['src', 'public', 'index.html', 'package-lock.json', 'vite.config.ts']
            .map((p) => tryGit(dir, 'rev-parse', `HEAD:${p}`) ?? '-')
            .join(),
        )
        .digest('hex')
        .slice(0, 16),
    init() {
      if (!tryGit(root, 'rev-parse', '--verify', STABLE)) git(root, 'branch', STABLE, 'HEAD');
      if (!existsSync(stable)) git(root, 'worktree', 'add', stable, STABLE);
      lend(root, stable);
      if (!tryGit(root, 'rev-parse', '--verify', 'studio/ok-000'))
        git(root, 'tag', 'studio/ok-000', STABLE);
    },
    /* отдельная копия проекта для одной работы */
    open(id: number, name = '') {
      const dir = work(id, name),
        branch = `studio/iter-${nameOf(id)}${name && `-${name}`}`;
      if (!existsSync(dir)) {
        tryGit(root, 'worktree', 'prune');
        if (tryGit(root, 'rev-parse', '--verify', branch))
          git(root, 'worktree', 'add', dir, branch);
        else git(root, 'worktree', 'add', '-b', branch, dir, STABLE);
      }
      lend(root, dir);
      return dir;
    },
    close(id: number, name = '') {
      const dir = work(id, name);
      if (existsSync(dir)) {
        rmSync(join(dir, 'node_modules'), { force: true });
        tryGit(root, 'worktree', 'remove', '--force', dir);
      }
    },
    commit(dir: string, text: string) {
      git(dir, 'add', '-A');
      if (!git(dir, 'status', '--porcelain')) return git(dir, 'rev-parse', 'HEAD');
      git(dir, ...AS, 'commit', '-q', '--no-verify', '-m', text);
      return git(dir, 'rev-parse', 'HEAD');
    },
    /* попытки сложить в одну правку, ничего в файлах не меняя */
    squash: (dir: string, base: string) => git(dir, 'reset', '-q', '--soft', base),
    /* новое становится принятым: только перемоткой вперёд, без слияний */
    promote(id: number, dir: string) {
      git(stable, 'merge', '-q', '--ff-only', git(dir, 'rev-parse', 'HEAD'));
    },
    mark: (id: number, name = 'ok') =>
      git(root, 'tag', '-f', `studio/${name}-${nameOf(id)}`, STABLE),
    marks: () =>
      git(root, 'tag', '-l', 'studio/*', '--sort=creatordate').split('\n').filter(Boolean),
    /* назад: прежние отметки остаются, поэтому и это можно отменить */
    restore(to: string) {
      git(stable, 'reset', '-q', '--hard', to);
      git(stable, 'clean', '-fdq', '-e', 'node_modules');
      lend(root, stable);
    },
    changes(dir: string, base: string) {
      git(dir, 'add', '-A', '-N');
      return git(dir, 'diff', '--name-status', '--no-renames', base)
        .split('\n')
        .filter(Boolean)
        .map((l) => ({ kind: l[0] as 'A' | 'M' | 'D', path: l.split('\t')[1] }));
    },
    patch: (dir: string, base: string) =>
      git(dir, 'diff', base, '--', '.', ':!public', ':!art/refs'),
    size(dir: string, base: string) {
      return git(dir, 'diff', '--numstat', base)
        .split('\n')
        .filter(Boolean)
        .reduce(
          (n, l) =>
            n +
            l
              .split('\t')
              .slice(0, 2)
              .reduce((a, v) => a + (+v || 0), 0),
          0,
        );
    },
  };
};
export type Repo = ReturnType<typeof repo>;
