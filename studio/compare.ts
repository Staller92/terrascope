/* сравнение двух замеров: что изменилось на экране, в игре и в скорости. Без мнений, только числа */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { CRITERIA, VISUAL, type Config } from './config.ts';
import type { Gate } from './guard.ts';
import type { Measure } from './measure/index.ts';
import type { Judgement, Score, Task } from './schemas.ts';

export interface ShotDiff {
  id: string;
  scene: string;
  name: string;
  shows: string[];
  control: boolean;
  /* доля точек, которые стали другими */
  share: number;
}
export const diffShots = (before: string, a: Measure, after: string, b: Measure): ShotDiff[] =>
  b.browser.shots.map((s) => {
    const was = a.browser.shots.find((q) => q.id === s.id);
    let share = 1;
    if (was)
      try {
        const x = PNG.sync.read(readFileSync(join(before, `${was.file}.png`))),
          y = PNG.sync.read(readFileSync(join(after, `${s.file}.png`)));
        if (x.width === y.width && x.height === y.height) {
          const d = new PNG({ width: x.width, height: x.height });
          share =
            pixelmatch(x.data, y.data, d.data, x.width, x.height, { threshold: 0.1 }) /
            (x.width * x.height);
          if (share > 0) writeFileSync(join(after, `${s.file}-diff.png`), PNG.sync.write(d));
        }
      } catch {
        /* одного из снимков нет: считаем, что сцена новая */
      }
    return { id: s.id, scene: s.scene, name: s.name, shows: s.shows, control: s.control, share };
  });

const pc = (v: number) => `${Math.round(v * 100)}\u00a0%`;
const noise = (a: number, b: number, n: number) =>
  2 * Math.sqrt((a * (1 - a) + b * (1 - b)) / Math.max(1, n));

/* ворота после замера. Красное нельзя перекрыть хорошей оценкой */
export const gates = (c: Config, a: Measure, b: Measure, shots: ShotDiff[], task: Task): Gate[] => {
  const g: Gate[] = [];
  const add = (id: string, name: string, ok: boolean, note: string, ask = false) =>
    g.push({ id, name, ok, note, ask });
  add('check', 'Типы, тесты, замки', b.check.ok, b.check.note);
  if (!b.check.ok) return g;
  add('build', 'Сборка', b.build.ok, b.build.note);
  if (!b.build.ok) return g;
  const bad = b.browser.scenarios.filter((s) => !s.ok),
    /* что не работало и раньше, новой версии в вину не ставим, но и не прячем */
    old = new Set(a.browser.scenarios.filter((s) => !s.ok).map((s) => s.id)),
    fresh = bad.filter((s) => !old.has(s.id)),
    lost = a.browser.scenarios.filter(
      (s) => s.ok && !b.browser.scenarios.some((q) => q.id === s.id),
    );
  add(
    'play',
    'Сценарии игры',
    !fresh.length && !lost.length,
    fresh.length || lost.length
      ? [...fresh.map((s) => `${s.name}: ${s.note}`), ...lost.map((s) => `${s.name}: не выполнен`)]
          .slice(0, 3)
          .join('; ')
      : `пройдено ${b.browser.scenarios.length - bad.length} из ${b.browser.scenarios.length}${bad.length ? `, прежние поломки: ${bad.map((s) => s.name).join(', ')}` : ''}`,
  );
  const p = c.players;
  for (const [key, title] of [
    ['players', 'Баланс'],
    ['hidden', 'Баланс на контрольных картах'],
  ] as const) {
    const E = b[key].Expert,
      R = b[key].Random,
      was = a[key].Expert,
      blind = a[key].Random;
    if (!E || !R || !was || !blind) {
      add(`balance-${key}`, title, false, 'роботы не доиграли');
      continue;
    }
    const drift = E.win - was.win,
      room = Math.max(p.drift, noise(E.win, was.win, E.n)),
      why = [
        E.win < p.geoMin && was.win >= p.geoMin && 'геологу стало слишком трудно',
        E.win > p.geoMax && was.win <= p.geoMax && 'геологу стало слишком легко',
        /* было так и до правки: это не её вина. На малом числе карт случай легко переходит черту */
        R.win > p.randomMax && blind.win <= p.randomMax && 'наугад стало выгодно',
        E.win - R.win < p.gapMin &&
          was.win - blind.win >= p.gapMin &&
          'думать почти не выгоднее, чем угадывать',
        !task.balance &&
          Math.abs(drift) > room &&
          `баланс сдвинулся на ${pc(Math.abs(drift))} без задания`,
      ].filter(Boolean);
    add(
      `balance-${key}`,
      title,
      !why.length,
      `геолог ${pc(was.win)} → ${pc(E.win)}, наугад ${pc(R.win)}${why.length ? `: ${why.join(', ')}` : ''}`,
    );
  }
  const L = c.limits,
    s0 = a.browser.speed,
    s1 = b.browser.speed;
  add(
    'weight',
    'Вес игры',
    b.build.mb <= Math.max(a.build.mb * L.weight, a.build.mb + 1) && b.build.mb <= L.weightMb,
    `${a.build.mb} → ${b.build.mb} МБ, предел ${L.weightMb}`,
  );
  if (s0 && s1) {
    const up = (x: number, y: number, k: number) => x > 0 && y > x * k + 5,
      why = [
        up(s0.calls, s1.calls, L.drawCalls) && `вызовов ${s0.calls} → ${s1.calls}`,
        up(s0.triangles, s1.triangles, L.triangles) &&
          `треугольников ${s0.triangles} → ${s1.triangles}`,
        !s1.software &&
          s1.frame95 > s0.frame95 * L.slower + 4 &&
          `кадр ${s0.frame95} → ${s1.frame95} мс`,
      ].filter(Boolean);
    add(
      'speed',
      'Скорость',
      !why.length,
      why.length
        ? why.join(', ')
        : `${s1.software ? 'без видеокарты кадры не считаем' : `${s0.fps} → ${s1.fps} кадров/с`}, вызовов ${s0.calls} → ${s1.calls}`,
    );
  } else add('speed', 'Скорость', false, 'не измерена');
  /* картинка изменилась там, где её не просили трогать */
  const wild = shots.filter((s) => s.share > L.shotChanged && !task.scenes.includes(s.scene));
  add(
    'calm',
    'Остальной вид на месте',
    !wild.length,
    wild.length
      ? wild
          .slice(0, 4)
          .map((s) => `${s.name} ${pc(s.share)}`)
          .join(', ')
      : 'лишних перемен нет',
  );
  if (task.scenes.length) {
    const moved = shots.filter((s) => task.scenes.includes(s.scene) && s.share > L.shotNoise);
    add(
      'seen',
      'Заказанное видно',
      moved.length > 0,
      moved.length
        ? `изменились: ${[...new Set(moved.map((s) => s.name))].slice(0, 4).join(', ')}`
        : 'на снимках ничего не изменилось',
    );
  }
  return g;
};
/* скорость оценивает программа: модель кадров не видит */
export const speedScore = (m: Measure): Score => {
  const s = m.browser.speed;
  if (!s) return { criterion: 'speed', score: 0, evidence: 'не измерена' };
  const calls = Math.max(0, Math.min(10, 10 - (s.calls - 60) / 40)),
    tri = Math.max(0, Math.min(10, 10 - (s.triangles - 100_000) / 150_000)),
    mb = Math.max(0, Math.min(10, 10 - (m.build.mb - 8) / 4));
  return {
    criterion: 'speed',
    /* кадры на видеокарте не видели: высшего балла нет */
    score: Math.round(Math.min(s.software ? 7 : 10, (calls + tri + mb) / 3) * 10) / 10,
    evidence: `вызовов ${s.calls}, треугольников ${s.triangles}, вес ${m.build.mb} МБ${s.software ? '. На настоящей видеокарте не измерено' : `, ${s.fps} кадров/с на этой машине`}`,
  };
};
/* оценка после принятой работы. Расти может только то, ради чего её делали, и только с доказательством.
   Вид: слепой судья дважды выбрал новое. Интерес, азарт и правдоподобность снимком не докажешь:
   их поднимет следующий осмотр, где критики не знают, что именно меняли */
export const honestScores = (q: {
  before: Score[];
  said: Score[];
  goal: string;
  judged: 'better' | 'worse' | 'same';
  shots: ShotDiff[];
  noise: number;
  measure: Measure;
}): Score[] => {
  const moved = (k: string) => q.shots.some((s) => s.shows.includes(k) && s.share > q.noise);
  return q.before.map((b) => {
    if (b.criterion === 'speed') return speedScore(q.measure);
    const n = q.said.find((s) => s.criterion === b.criterion);
    if (!n || !n.evidence.trim() || n.score === b.score) return b;
    if (n.score > b.score) {
      const proven =
        b.criterion === q.goal &&
        VISUAL.includes(b.criterion) &&
        moved(b.criterion) &&
        q.judged === 'better';
      if (!proven) return b;
    }
    /* за один цикл не больше двух пунктов: чудес не бывает */
    const score = Math.max(b.score - 2, Math.min(b.score + 2, n.score));
    return { criterion: b.criterion, score: Math.round(score * 10) / 10, evidence: n.evidence };
  });
};
/* оценка после осмотра. Хуже: верим наполовину. Лучше: только там, где после прошлого осмотра приняли работу,
   и не больше чем на пункт: оценку поднимает работа, а не настроение критика */
export const inspectScores = (
  was: Score[],
  said: Score[],
  worked: string[],
  speed: Score,
): Score[] =>
  Object.keys(CRITERIA).map((k) => {
    if (k === 'speed') return speed;
    const old = was.find((q) => q.criterion === k),
      list = said.filter((q) => q.criterion === k),
      now = list.length && {
        criterion: k,
        score: Math.round((list.reduce((a, q) => a + q.score, 0) / list.length) * 10) / 10,
        evidence: list.map((q) => q.evidence).join(' '),
      };
    if (!old)
      return now || { criterion: k, score: 5, evidence: 'Критик не ответил, поставлена середина.' };
    if (!now || now.score === old.score) return old;
    if (now.score < old.score)
      return { ...now, score: Math.round(((now.score + old.score) / 2) * 10) / 10 };
    return worked.includes(k)
      ? { ...now, score: Math.round(Math.min(old.score + 1, now.score) * 10) / 10 }
      : old;
  });
export const total = (c: Config, scores: Score[]) => {
  const w = scores.reduce((a, s) => a + (c.weights[s.criterion] ?? 0), 0);
  return w
    ? Math.round(
        (scores.reduce((a, s) => a + s.score * (c.weights[s.criterion] ?? 0), 0) / w) * 100,
      ) / 100
    : 0;
};
/* судья смотрел пару дважды, в обоих порядках. Засчитываем только то, в чём он не противоречил себе */
export const settle = (
  first: Judgement,
  second: Judgement,
): {
  overall: 'better' | 'worse' | 'same';
  pairs: { scene: string; verdict: string; why: string }[];
} => {
  /* в первом показе новая версия B, во втором A */
  const one = (v: string, fresh: string) =>
      v === 'same' ? 'same' : v === fresh ? 'better' : 'worse',
    both = (a: string, b: string) => (a === b ? a : 'same') as 'better' | 'worse' | 'same';
  return {
    overall: both(one(first.overall, 'B'), one(second.overall, 'A')),
    pairs: first.pairs.map((p) => {
      const q = second.pairs.find((x) => x.scene === p.scene),
        v = q ? both(one(p.better, 'B'), one(q.better, 'A')) : 'same';
      return { scene: p.scene, verdict: v, why: p.why };
    }),
  };
};
