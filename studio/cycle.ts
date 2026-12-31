/* один цикл: замер → критика → выбор → задание → работа → проверка → сравнение → приёмка → память.
   После каждого шага всё записано на диск: остановился на любом месте и продолжил с него */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Speak } from './claude.ts';
import {
  diffShots,
  gates,
  honestScores,
  inspectScores,
  speedScore,
  total,
  type ShotDiff,
} from './compare.ts';
import { type Config, type Role } from './config.ts';
import { decide } from './decide.ts';
import { nameOf, type Repo } from './git.ts';
import { guard, readText, wrongTask, type Gate } from './guard.ts';
import { inspectionText } from './inspection.ts';
import { measure, readMeasure, type Maps, type Measure } from './measure/index.ts';
import {
  addChange,
  addDecision,
  addFailure,
  addIssues,
  closeIssues,
  failedBefore,
} from './memory.ts';
import { report } from './report.ts';
import type { Critique, Review, Score, Task } from './schemas.ts';
import type { Iteration, Store } from './store.ts';
import {
  Blocked,
  critique,
  develop,
  direct,
  inspect,
  judge,
  loadJson,
  review,
  saveJson,
  type Room,
} from './team.ts';

export interface Studio {
  root: string;
  config: Config;
  store: Store;
  repo: Repo;
  speak: Speak;
  maps: Maps;
  quick: boolean;
  stopping: () => boolean;
  say: (t: string) => void;
}
class Stopped extends Error {}
export const STEPS = [
  'baseline',
  'critique',
  'choose',
  'ask-task',
  'build',
  'test',
  'compare',
  'review',
  'ask-accept',
  'done',
];
export const STEP_NAMES: Record<string, string> = {
  baseline: 'Замер принятой версии',
  critique: 'Осмотр и критика',
  choose: 'Выбор задачи',
  'ask-task': 'Задание ждёт автора',
  build: 'Работа',
  test: 'Сборка и проверки',
  compare: 'QA и слепое сравнение',
  review: 'Приёмка',
  'ask-accept': 'Готовое ждёт автора',
  done: 'Готово',
};
export const runDir = (s: { config: Config }, id: number) =>
  join(s.config.home, 'runs', nameOf(id));

/* замер версии. Одна и та же игра второй раз не меряется */
export const measured = async (
  s: Studio,
  dir: string,
  tree: string,
): Promise<{ m: Measure; at: string }> => {
  const at = join(s.config.home, 'measures', `${tree}${s.quick ? '-quick' : ''}`),
    old = readMeasure(at);
  if (old && !old.blocked && (old.browser.speed || !old.build.ok || !old.check.ok))
    return { m: old, at };
  rmSync(at, { recursive: true, force: true });
  const m = await measure({
    config: s.config,
    maps: s.maps,
    dir,
    tree,
    out: at,
    quick: s.quick,
    stopping: s.stopping,
    say: (t) => s.say(`  ${t}`),
  });
  if (s.stopping()) {
    rmSync(at, { recursive: true, force: true });
    throw new Stopped();
  }
  if (m.blocked) throw new Blocked(m.blocked);
  return { m, at };
};
const past = (s: Studio) =>
  s.store
    .iterations()
    .filter((i) => i.title && i.ended)
    .slice(-15)
    .map(
      (i) =>
        `- Цикл ${i.id}, ${i.status === 'accepted' ? 'принят' : 'отвергнут'}: ${i.title} (\`${i.approach}\`, ${i.criterion}). ${i.reason}`,
    )
    .join('\n');
export const accepted = (s: { store: Store }) =>
  s.store.iterations().filter((i) => i.status === 'accepted').length;
export const scoresNow = (s: { store: Store }): Score[] =>
  JSON.parse(s.store.get('scores') ?? '[]');
export const wishes = (s: { store: Store }): string[] => JSON.parse(s.store.get('wishes') ?? '[]');

/* осмотр одним документом: после критики черновик, после выбора задачи целиком */
const writeInspection = (s: Studio, it: Iteration, r: Room, t: Task | null) =>
  writeFileSync(
    file(r, 'inspection.md'),
    inspectionText({
      id: nameOf(it.id),
      day: new Date().toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }),
      m: readMeasure(loadJson<{ at: string }>(file(r, 'before.json'))!.at)!,
      critique: loadJson(file(r, 'critique.json'))!,
      scores: scoresNow(s),
      total: total(s.config, scoresNow(s)),
      task: t,
    }),
  );
const lastInspection = (s: Studio, before: number) => {
  for (let i = before - 1; i > 0; i--) {
    const t = readText(join(runDir(s, i), 'inspection.md'));
    if (t) return t;
  }
  return readText(join(s.repo.stable, 'memory/INSPECTION.md'));
};

type Step = (
  s: Studio,
  it: Iteration,
  r: Room,
) => Promise<string | { end: 'accepted' | 'rejected'; why: string }>;
const file = (r: Room, name: string) => join(r.run, name);
const chosen = (r: Room) => loadJson<{ name: string }>(file(r, 'chosen.json'))?.name ?? '';
const tryNo = (it: Iteration) => it.tries + 1;

const STEP: Record<string, Step> = {
  async baseline(s, it, r) {
    const { m, at } = await measured(s, s.repo.stable, s.repo.tree());
    /* принятая версия обязана собираться. Нет: чинить её, а не улучшать */
    if (!m.build.ok || !m.check.ok)
      throw new Blocked(
        `Принятая версия не проходит проверки: ${m.build.ok ? m.check.note : m.build.note}`,
      );
    saveJson(file(r, 'before.json'), { at });
    return 'critique';
  },

  /* осмотр на каждом цикле, даже если игра не изменилась: критики видят прошлый и смотрят в другие места */
  async critique(s, it, r) {
    const { at } = loadJson<{ at: string }>(file(r, 'before.json'))!,
      m = readMeasure(at)!,
      last = lastInspection(s, it.id),
      all: Record<string, Critique> = loadJson(file(r, 'critique.json')) ?? {};
    for (const role of s.config.critics) {
      if (all[role]) continue;
      const c = await critique(r, role, m, at, last);
      if (c) saveJson(file(r, 'critique.json'), Object.assign(all, { [role]: c }));
      if (s.stopping()) throw new Stopped();
    }
    if (!Object.keys(all).length) throw new Blocked('Ни один критик не ответил');
    s.store.set(
      'scores',
      JSON.stringify(
        inspectScores(
          scoresNow(s),
          Object.values(all).flatMap((c) => c.scores),
          JSON.parse(s.store.get('worked') ?? '[]'),
          speedScore(m),
        ),
      ),
    );
    s.store.set('worked', '[]');
    writeInspection(s, it, r, null);
    return 'choose';
  },

  async choose(s, it, r) {
    const { at } = loadJson<{ at: string }>(file(r, 'before.json'))!;
    let refuse = '';
    for (let k = 0; k < 3; k++) {
      const t = await direct(r, {
        m: readMeasure(at)!,
        shots: at,
        critique: loadJson(file(r, 'critique.json'))!,
        scores: scoresNow(s),
        accepted: accepted(s),
        wishes: wishes(s),
        past: past(s),
        refuse,
      });
      if (!t) continue;
      const n = s.store
          .iterations()
          .filter((i) => i.approach === t.approach && i.status === 'rejected').length,
        known = Math.max(n, failedBefore(s.repo.stable, t.approach));
      refuse =
        wrongTask(s.config, t) ||
        (known >= s.config.tries.approach
          ? `подход ${t.approach} уже отвергнут ${known} раз, нужен другой`
          : '');
      if (refuse) {
        s.say(`Задание вернули: ${refuse}`);
        continue;
      }
      saveJson(file(r, 'task.json'), t);
      writeInspection(s, it, r, t);
      s.store.update(it.id, { title: t.title, approach: t.approach, criterion: t.criterion });
      s.say(`Задача: ${t.title}`);
      if (s.config.askAuthor.includes(t.ask)) {
        s.say(`Нужно слово автора (${t.ask}): ./terra accept или ./terra reject`);
        return 'ask-task';
      }
      return 'build';
    }
    return { end: 'rejected', why: `Директор не дал годного задания. ${refuse}` };
  },

  async build(s, it, r) {
    const t = loadJson<Task>(file(r, 'task.json'))!,
      fix = loadJson<{ text: string }>(file(r, 'fix.json'))?.text ?? '';
    if (t.candidates.length > 1 && !existsSync(file(r, 'chosen.json'))) return contest(s, it, r, t);
    const dir = s.repo.open(it.id, chosen(r)),
      a = await develop(r, { dir, task: t, fix, begun: s.repo.changes(dir, it.base).length > 0 });
    if (s.stopping()) throw new Stopped();
    s.repo.commit(dir, `Цикл ${nameOf(it.id)}: ${t.title}${tryNo(it) > 1 ? ', исправление' : ''}`);
    saveJson(
      file(r, `work-${tryNo(it)}.json`),
      a?.data ?? { done: false, summary: 'Не ответил', changed: [], checked: [], doubts: [] },
    );
    if (a && !a.data.done)
      return {
        end: 'rejected',
        why: `Разработчик остановился: ${a.data.doubts.join('; ') || a.data.summary}`,
      };
    return 'test';
  },

  async test(s, it, r) {
    const q = await examine(s, it, r, chosen(r));
    saveJson(file(r, `gates-${tryNo(it)}.json`), q.gates);
    saveJson(file(r, `shots-${tryNo(it)}.json`), q.shots);
    if (q.at) saveJson(file(r, 'after.json'), { at: q.at });
    const bad = q.gates.filter((g) => !g.ok && !g.ask);
    s.say(
      bad.length
        ? `Красное: ${bad.map((g) => g.name).join(', ')}`
        : `Ворота зелёные: ${q.gates.length}`,
    );
    /* красное видно без моделей: не тратим на них деньги */
    return bad.length ? 'review' : 'compare';
  },

  async compare(s, it, r) {
    const n = tryNo(it),
      t = loadJson<Task>(file(r, 'task.json'))!,
      b = loadJson<{ at: string }>(file(r, 'before.json'))!.at,
      a = loadJson<{ at: string }>(file(r, 'after.json'))!.at,
      shots = loadJson<ShotDiff[]>(file(r, `shots-${n}.json`))!,
      g = loadJson<Gate[]>(file(r, `gates-${n}.json`))!,
      dir = s.repo.open(it.id, chosen(r));
    if (!existsSync(file(r, `qa-${n}.json`)))
      saveJson(
        file(r, `qa-${n}.json`),
        (await inspect(r, {
          task: t,
          patch: s.repo.patch(dir, it.base),
          gates: g,
          before: readMeasure(b)!,
          beforeDir: b,
          after: readMeasure(a)!,
          afterDir: a,
          shots,
          claim: loadJson<{ summary: string }>(file(r, `work-${n}.json`))?.summary ?? '',
        })) ?? {
          verdict: 'fail',
          defects: [{ title: 'QA не ответил', evidence: '', weight: 'major', repeat: '' }],
          untested: [],
        },
      );
    if (s.stopping()) throw new Stopped();
    if (!existsSync(file(r, `judge-${n}.json`)))
      saveJson(
        file(r, `judge-${n}.json`),
        (await judge(r, { shots, beforeDir: b, afterDir: a })) ?? {
          overall: 'same',
          pairs: [],
          problems: ['Судья не ответил'],
        },
      );
    return 'review';
  },

  async review(s, it, r) {
    const n = tryNo(it),
      t = loadJson<Task>(file(r, 'task.json'))!,
      g = loadJson<Gate[]>(file(r, `gates-${n}.json`))!,
      qa = loadJson<any>(file(r, `qa-${n}.json`)),
      j = loadJson<any>(file(r, `judge-${n}.json`)),
      shots = loadJson<ShotDiff[]>(file(r, `shots-${n}.json`)) ?? [],
      red = g.some((x) => !x.ok && !x.ask),
      b = loadJson<{ at: string }>(file(r, 'before.json'))!.at,
      a = loadJson<{ at: string }>(file(r, 'after.json'))?.at;
    let v = loadJson<Review>(file(r, `review-${n}.json`));
    if (!red && !v && a) {
      v = await review(r, {
        task: t,
        gates: g,
        qa,
        judged: j,
        scores: scoresNow(s),
        before: readMeasure(b)!,
        after: readMeasure(a)!,
        beforeDir: b,
        afterDir: a,
        shots,
      });
      if (v) saveJson(file(r, `review-${n}.json`), v);
    }
    const d = decide({
      config: s.config,
      task: t,
      gates: g,
      defects: qa?.defects ?? [],
      judged: j?.overall ?? 'none',
      review: v,
      attempt: n,
    });
    saveJson(file(r, `decision-${n}.json`), d);
    s.say(`Решение: ${VERDICT[d.what]}. ${d.reasons.slice(0, 2).join('; ')}`);
    if (a && v)
      saveJson(
        file(r, 'scores.json'),
        honestScores({
          before: scoresNow(s),
          said: v.scores,
          goal: t.criterion,
          judged: j?.overall === 'none' ? 'same' : j.overall,
          shots,
          noise: s.config.limits.shotNoise,
          measure: readMeasure(a)!,
        }),
      );
    if (d.what === 'RETRY') {
      saveJson(file(r, 'fix.json'), {
        text: [...d.reasons, v?.fix ?? '', ...(j?.problems ?? [])]
          .filter(Boolean)
          .map((x) => `- ${x}`)
          .join('\n'),
      });
      s.store.update(it.id, { tries: it.tries + 1 });
      return 'build';
    }
    if (d.what === 'HUMAN_REVIEW') {
      s.store.update(it.id, { reason: d.reasons.join('; ') });
      s.say('Работа готова и ждёт автора: ./terra dashboard, потом accept или reject');
      return 'ask-accept';
    }
    return d.what === 'ACCEPT'
      ? { end: 'accepted', why: d.reasons.join(' ') }
      : { end: 'rejected', why: d.reasons.join('; ') };
  },
};
export const VERDICT: Record<string, string> = {
  ACCEPT: 'принять',
  REJECT: 'отклонить',
  RETRY: 'исправить',
  HUMAN_REVIEW: 'спросить автора',
};

/* сторож и замер одной рабочей копии */
const examine = async (s: Studio, it: Iteration, r: Room, name: string) => {
  const t = loadJson<Task>(file(r, 'task.json'))!,
    dir = s.repo.open(it.id, name),
    first = guard({
      config: s.config,
      task: t,
      changes: s.repo.changes(dir, it.base),
      patch: s.repo.patch(dir, it.base),
      size: s.repo.size(dir, it.base),
      before: s.repo.stable,
      after: dir,
    });
  /* вышла за границы: запускать чужую правку незачем */
  if (first.some((g) => !g.ok && !g.ask)) return { gates: first, shots: [] as ShotDiff[], at: '' };
  const b = loadJson<{ at: string }>(file(r, 'before.json'))!.at,
    a = await measured(s, dir, s.repo.tree(dir)),
    shots = diffShots(b, readMeasure(b)!, a.at, a.m);
  return { gates: [...first, ...gates(s.config, readMeasure(b)!, a.m, shots, t)], shots, at: a.at };
};

/* турнир: несколько путей к одной цели, каждый в своей папке, условия одинаковые, судья слепой */
const contest = async (s: Studio, it: Iteration, r: Room, t: Task) => {
  s.say(`Турнир: ${t.candidates.map((c) => c.name).join(', ')}`);
  const list =
    loadJson<{ name: string; green: boolean; at: string; red: string[]; wins: number }[]>(
      file(r, 'contest.json'),
    ) ?? [];
  for (const c of t.candidates) {
    if (list.some((q) => q.name === c.name)) continue;
    const dir = s.repo.open(it.id, c.name),
      a = await develop(r, { dir, task: t, way: c.approach, fix: '' });
    if (s.stopping()) throw new Stopped();
    s.repo.commit(dir, `Цикл ${nameOf(it.id)}, путь ${c.name}: ${t.title}`);
    const q = a?.data.done ? await examine(s, it, r, c.name) : { gates: [], shots: [], at: '' },
      red = q.gates.filter((g) => !g.ok && !g.ask).map((g) => `${g.name}: ${g.note}`);
    list.push({
      name: c.name,
      green: !!q.at && !red.length,
      at: q.at,
      red: a?.data.done ? red : ['не сделан'],
      wins: 0,
    });
    saveJson(file(r, 'contest.json'), list);
    s.say(
      `Путь ${c.name}: ${list[list.length - 1].green ? 'прошёл ворота' : (red[0] ?? 'не сделан')}`,
    );
  }
  const alive = list.filter((q) => q.green);
  for (let i = 0; i < alive.length; i++)
    for (let k = i + 1; k < alive.length; k++) {
      const j = await judge(r, {
        shots: diffShots(
          alive[i].at,
          readMeasure(alive[i].at)!,
          alive[k].at,
          readMeasure(alive[k].at)!,
        ),
        beforeDir: alive[i].at,
        afterDir: alive[k].at,
      });
      if (j?.overall === 'better') alive[k].wins++;
      if (j?.overall === 'worse') alive[i].wins++;
    }
  const win = alive.sort((a, b) => b.wins - a.wins)[0];
  saveJson(file(r, 'contest.json'), list);
  for (const c of t.candidates) if (c.name !== win?.name) s.repo.close(it.id, c.name);
  if (!win)
    return {
      end: 'rejected' as const,
      why: `Ни один путь не прошёл ворота: ${list.map((q) => `${q.name}: ${q.red[0]}`).join('; ')}`,
    };
  saveJson(file(r, 'chosen.json'), { name: win.name });
  saveJson(file(r, 'work-1.json'), {
    done: true,
    summary: `Победил путь ${win.name} из ${list.length}`,
    changed: [],
    checked: [],
    doubts: [],
  });
  s.say(`Победил путь ${win.name}`);
  return 'test';
};

/* конец цикла: принять или отклонить, и в обоих случаях запомнить */
export const settleDown = (
  s: Studio,
  it: Iteration,
  how: 'accepted' | 'rejected',
  why: string,
  byAuthor = false,
) => {
  const run = runDir(s, it.id),
    t = loadJson<Task>(join(run, 'task.json')),
    v = loadJson<Review>(join(run, `review-${tryNo(it)}.json`)),
    name = loadJson<{ name: string }>(join(run, 'chosen.json'))?.name ?? '',
    before = scoresNow(s),
    after = how === 'accepted' ? (loadJson<Score[]>(join(run, 'scores.json')) ?? before) : before,
    who = byAuthor ? 'автор' : 'конвейер',
    lesson = v?.lesson ?? '';
  let head = it.base;
  /* свежий осмотр всегда под рукой: и у автора, и у следующего разговора */
  const seen = readText(join(run, 'inspection.md')),
    keepSeen = (dir: string) => seen && writeFileSync(join(dir, 'memory/INSPECTION.md'), seen);
  if (how === 'accepted' && t) {
    const dir = s.repo.open(it.id, name);
    /* один принятый кусок, один понятный коммит: попытки складываем вместе */
    s.repo.squash(dir, it.base);
    keepSeen(dir);
    const shut = closeIssues(dir, t.closes, `цикл ${nameOf(it.id)}`);
    addIssues(dir, [...(v?.issues ?? []), ...t.issues]);
    addChange(dir, `studio/ok-${nameOf(it.id)}`, t.title, t.goal);
    if (lesson) addDecision(dir, `Цикл ${nameOf(it.id)}, решил ${who}: ${t.title}. ${lesson}`);
    head = s.repo.commit(
      dir,
      `${t.title}\n\n${t.why}\n\nЦикл ${nameOf(it.id)}, решил ${who}. Закрыто: ${shut.join(', ') || 'нет'}.`,
    );
    s.repo.promote(it.id, dir);
    s.repo.mark(it.id);
    s.store.set('scores', JSON.stringify(after));
    s.store.set('worked', JSON.stringify([t.criterion]));
    const left = wishes(s).filter((_, i) => !t.closes.includes(`W${i + 1}`));
    s.store.set('wishes', JSON.stringify(left));
  } else if (t) {
    writeFileSync(
      join(run, 'rejected.patch'),
      safely(() => s.repo.patch(s.repo.open(it.id, name), it.base)) ?? '',
    );
    keepSeen(s.repo.stable);
    addFailure(s.repo.stable, t.approach, t.title, `${why} ${lesson}`);
    addIssues(s.repo.stable, t.issues);
    s.repo.commit(s.repo.stable, `Память: цикл ${nameOf(it.id)} отклонён, ${t.title}`);
  }
  s.repo.close(it.id, name);
  s.store.finish(it.id, how, why, {
    head,
    before: JSON.stringify(before),
    after: JSON.stringify(after),
  });
  s.say(
    how === 'accepted'
      ? `Принято: ${t?.title}. Оценка ${total(s.config, before)} → ${total(s.config, after)}`
      : `Отклонено, игра осталась прежней. ${why}`,
  );
  report(s, it.id);
};
const safely = <T>(f: () => T): T | null => {
  try {
    return f();
  } catch {
    return null;
  }
};

/* провести цикл до конца, до вопроса автору или до остановки */
export const cycle = async (s: Studio, it: Iteration): Promise<Iteration> => {
  const run = runDir(s, it.id),
    t0 = Date.now();
  mkdirSync(run, { recursive: true });
  s.store.update(it.id, { status: 'run', reason: '' });
  const r: Room = {
    config: s.config,
    store: s.store,
    speak: s.speak,
    run,
    id: it.id,
    stable: s.repo.stable,
    say: s.say,
  };
  try {
    for (;;) {
      it = s.store.iteration(it.id)!;
      if (it.step === 'ask-task' || it.step === 'ask-accept') {
        it = s.store.update(it.id, { status: 'wait' });
        report(s, it.id);
        return it;
      }
      if (s.stopping()) throw new Stopped();
      if (Date.now() - t0 > s.config.minutes.iteration * 60000)
        throw new Blocked('Цикл не уложился в отведённое время');
      if (s.store.spent(it.id).tokens > s.config.tokensPerIteration)
        throw new Blocked('Цикл съел больше токенов, чем разрешено');
      s.say(`── ${nameOf(it.id)} · ${STEP_NAMES[it.step]}`);
      const next = await STEP[it.step](s, it, r);
      if (typeof next === 'string') s.store.update(it.id, { step: next });
      else {
        settleDown(s, s.store.iteration(it.id)!, next.end, next.why);
        return s.store.iteration(it.id)!;
      }
    }
  } catch (e: any) {
    const stop = e instanceof Stopped,
      block = e instanceof Blocked;
    s.store.update(it.id, {
      status: stop ? 'stopped' : 'blocked',
      reason: stop ? 'Остановлено, можно продолжить' : String(e.message).slice(0, 400),
    });
    s.say(stop ? 'Остановлено. Продолжить: ./terra resume' : `Дальше нельзя: ${e.message}`);
    if (!stop && !block) s.store.log(it.id, String(e.stack).slice(0, 1500));
    report(s, it.id);
    return s.store.iteration(it.id)!;
  }
};
