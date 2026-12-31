/* настройки конвейера: общие в studio/config.json, личные поправки в <дом>/config.json */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type Role =
  | 'art'
  | 'design'
  | 'geology'
  | 'ux'
  | 'newcomer'
  | 'research'
  | 'director'
  | 'developer'
  | 'qa'
  | 'judge'
  | 'reviewer';
type PerRole<T> = { default: T } & Partial<Record<Role, T>>;
export interface Config {
  home: string;
  money: { perIteration: number; perCall: PerRole<number> };
  tokensPerIteration: number;
  minutes: PerRole<number> & { iteration: number };
  turns: PerRole<number>;
  models: PerRole<string>;
  effort: PerRole<string>;
  settingSources: string;
  tries: { task: number; approach: number; emptyRow: number };
  approval: 'important' | 'every';
  askAuthor: string[];
  checkpointEvery: number;
  maxIterations: number;
  critics: Role[];
  seeds: { work: number[]; ores: string[]; controlCount: number };
  players: {
    maps: number;
    geoMin: number;
    geoMax: number;
    randomMax: number;
    gapMin: number;
    drift: number;
  };
  limits: {
    lines: number;
    files: number;
    drawCalls: number;
    triangles: number;
    weight: number;
    weightMb: number;
    slower: number;
    shotNoise: number;
    shotChanged: number;
  };
  weights: Record<string, number>;
  protected: string[];
  stages: { to: number; name: string; about: string }[];
}

export const CRITERIA: Record<string, string> = {
  landscape: 'Пейзаж',
  realism: 'Фотореализм',
  play: 'Интерес игры',
  geology: 'Разнообразие геологии',
  thrill: 'Азарт',
  style: 'Целостность стиля',
  phone: 'Телефон',
  science: 'Правдоподобность',
  speed: 'Скорость',
};
/* эти оценки ставятся по картинке: без новой картинки они не растут */
export const VISUAL = ['landscape', 'realism', 'style', 'geology', 'phone'];

const merge = (a: any, b: any): any => {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b === undefined ? a : b;
  const out = { ...a };
  for (const k of Object.keys(b)) out[k] = merge(a?.[k], b[k]);
  return out;
};
export const loadConfig = (root: string, home?: string): Config => {
  const base = JSON.parse(readFileSync(resolve(root, 'studio/config.json'), 'utf8')) as Config;
  base.home = home ?? resolve(root, base.home);
  const own = resolve(base.home, 'config.json');
  return existsSync(own)
    ? { ...merge(base, JSON.parse(readFileSync(own, 'utf8'))), home: base.home }
    : base;
};
/* личная поправка: режим подтверждения и прочее, что автор меняет командой */
export const saveOwn = (home: string, patch: object) => {
  mkdirSync(home, { recursive: true });
  const own = resolve(home, 'config.json');
  writeFileSync(
    own,
    JSON.stringify(
      merge(existsSync(own) ? JSON.parse(readFileSync(own, 'utf8')) : {}, patch),
      null,
      2,
    ) + '\n',
  );
};
export const per = <T>(t: PerRole<T>, role: Role): T => t[role] ?? t.default;
export const stageOf = (c: Config, accepted: number) =>
  c.stages.find((s) => accepted < s.to) ?? c.stages[c.stages.length - 1];
