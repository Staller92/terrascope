/* в какой форме отвечает каждая роль. Claude Code сверяет ответ с формой сам */
import { CRITERIA } from './config.ts';

const text = { type: 'string' } as const,
  texts = { type: 'array', items: text } as const,
  obj = (properties: Record<string, any>, optional: string[] = []) => ({
    type: 'object',
    additionalProperties: false,
    properties,
    required: Object.keys(properties).filter((k) => !optional.includes(k)),
  }),
  list = (items: object, maxItems = 8) => ({ type: 'array', items, maxItems }),
  one = (...v: string[]) => ({ type: 'string', enum: v }),
  crit = one(...Object.keys(CRITERIA));

export interface Score {
  criterion: string;
  score: number;
  evidence: string;
}
export interface Issue {
  title: string;
  detail: string;
  where: string;
  evidence: string;
  criterion: string;
  weight: 'blocker' | 'major' | 'minor';
  /* к чему это приводит у игрока */
  leads: string;
  fix: string;
}
export interface Critique {
  /* что хорошо и должно остаться. Без доказательства похвала не считается */
  good: { what: string; evidence: string }[];
  issues: Issue[];
  scores: Score[];
  /* что стало с замечаниями прошлого осмотра */
  progress: { what: string; state: 'исправлено' | 'осталось' | 'хуже'; evidence: string }[];
  /* ход мыслей новичка, только у него */
  thoughts?: { shot: string; thought: string }[];
}
export interface Task {
  title: string;
  /* короткое имя подхода латиницей: по нему узнаём повтор */
  approach: string;
  problem: string;
  evidence: string;
  goal: string;
  criterion: string;
  why: string;
  /* нужно ли слово автора и какого рода */
  ask: string;
  allow: string[];
  remove?: string[];
  keep: string[];
  limits: string[];
  accept: string[];
  tests: string[];
  visual: string;
  /* какие сцены должны измениться. Пусто: картинка меняться не должна */
  scenes: string[];
  balance: boolean;
  closes: string[];
  candidates: { name: string; approach: string }[];
  issues: { area: string; weight: string; text: string }[];
  /* что делать после этой задачи, по важности */
  next: { title: string; why: string; rank: 'P0' | 'P1' | 'P2' }[];
}
export interface Judgement {
  pairs: { scene: string; better: 'A' | 'B' | 'same'; why: string }[];
  overall: 'A' | 'B' | 'same';
  problems: { scene: string; side: 'A' | 'B'; text: string }[];
}
export interface Review {
  decision: 'ACCEPT' | 'REJECT' | 'RETRY' | 'HUMAN_REVIEW';
  reasons: string[];
  scores: Score[];
  regressions: string[];
  fix: string;
  lesson: string;
  issues: { area: string; weight: string; text: string }[];
}
const score = obj({
    criterion: crit,
    score: { type: 'number', minimum: 0, maximum: 10 },
    evidence: text,
  }),
  known = obj({ area: text, weight: one('важное', 'мелкое'), text });

export const SCHEMAS = {
  critique: obj(
    {
      good: { ...list(obj({ what: text, evidence: text }), 6), minItems: 1 },
      issues: list(
        obj({
          title: text,
          detail: text,
          where: text,
          evidence: text,
          criterion: crit,
          weight: one('blocker', 'major', 'minor'),
          leads: text,
          fix: text,
        }),
        6,
      ),
      scores: list(score, 9),
      progress: list(
        obj({ what: text, state: one('исправлено', 'осталось', 'хуже'), evidence: text }),
        8,
      ),
      thoughts: list(obj({ shot: text, thought: text }), 10),
    },
    ['thoughts'],
  ),
  task: obj(
    {
      title: text,
      approach: { type: 'string', pattern: '^[a-z0-9-]{3,48}$' },
      problem: text,
      evidence: text,
      goal: text,
      criterion: crit,
      why: text,
      ask: one(
        'none',
        'concept',
        'engine',
        'ui-major',
        'art-direction',
        'removal',
        'protected',
        'spend',
        'irreversible',
      ),
      allow: { type: 'array', items: text, minItems: 1, maxItems: 12 },
      remove: texts,
      keep: texts,
      limits: texts,
      accept: { type: 'array', items: text, minItems: 1, maxItems: 8 },
      tests: texts,
      visual: text,
      scenes: texts,
      balance: { type: 'boolean' },
      closes: texts,
      candidates: list(
        obj({ name: { type: 'string', pattern: '^[a-z0-9-]{2,24}$' }, approach: text }),
        5,
      ),
      issues: list(known, 6),
      next: list(obj({ title: text, why: text, rank: one('P0', 'P1', 'P2') }), 8),
    },
    ['remove'],
  ),
  work: obj({
    done: { type: 'boolean' },
    summary: text,
    changed: texts,
    checked: texts,
    doubts: texts,
  }),
  qa: obj({
    verdict: one('pass', 'fail'),
    defects: list(
      obj({ title: text, evidence: text, weight: one('blocker', 'major', 'minor'), repeat: text }),
      8,
    ),
    untested: texts,
  }),
  judge: obj({
    pairs: list(obj({ scene: text, better: one('A', 'B', 'same'), why: text }), 30),
    overall: one('A', 'B', 'same'),
    problems: list(obj({ scene: text, side: one('A', 'B'), text }), 12),
  }),
  review: obj({
    decision: one('ACCEPT', 'REJECT', 'RETRY', 'HUMAN_REVIEW'),
    reasons: texts,
    scores: list(score, 9),
    regressions: texts,
    fix: text,
    lesson: text,
    issues: list(known, 6),
  }),
  research: obj({
    findings: list(
      obj({
        name: text,
        url: text,
        solves: text,
        how: text,
        pros: text,
        cons: text,
        use: text,
        effort: one('низкая', 'средняя', 'высокая'),
        speed: text,
        license: text,
        kind: one('факт', 'наблюдение', 'догадка'),
      }),
      10,
    ),
    ideas: texts,
    recheck: text,
  }),
};
