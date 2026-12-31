/* подбор чисел: четыре способа. Проверка дорогая, поэтому все берут одинаковое число попыток */
export interface Knob {
  key: string;
  min: number;
  max: number;
  step: number;
}
export interface Trial {
  x: Record<string, number>;
  /* по каждой цели: 0 плохо, 1 отлично */
  goals: Record<string, number>;
  facts: Record<string, number>;
}
export type Way = 'grid' | 'random' | 'bayes' | 'evolve';
type Try = (x: Record<string, number>) => Promise<Trial>;

/* повторяемая случайность: опыт с тем же зерном даёт те же попытки */
export const dice = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const snap = (k: Knob, v: number) =>
  +(k.min + Math.round((Math.min(k.max, Math.max(k.min, v)) - k.min) / k.step) * k.step).toFixed(6);
const key = (x: Record<string, number>) => JSON.stringify(Object.entries(x).sort());
export const mean = (t: Trial) => {
  const v = Object.values(t.goals);
  return v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
};
/* a не хуже b по всем целям и лучше хотя бы по одной */
export const beats = (a: Trial, b: Trial) => {
  const k = Object.keys(a.goals);
  return (
    k.every((g) => a.goals[g] >= b.goals[g] - 1e-9) && k.some((g) => a.goals[g] > b.goals[g] + 1e-9)
  );
};
/* сильные и разные: каждый лучший по-своему */
export const front = (all: Trial[]) => all.filter((a) => !all.some((b) => beats(b, a)));

/* предсказание по похожим попыткам: гауссов процесс без внешних библиотек */
const guess = (X: number[][], y: number[], q: number[]) => {
  const k = (a: number[], b: number[]) =>
      Math.exp(-a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / 0.18),
    n = X.length,
    L = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = k(X[i], X[j]) + (i === j ? 0.02 : 0);
      for (let m = 0; m < j; m++) s -= L[i][m] * L[j][m];
      L[i][j] = i === j ? Math.sqrt(Math.max(1e-9, s)) : s / L[j][j];
    }
  const solve = (b: number[]) => {
      const v = b.slice();
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < i; j++) v[i] -= L[i][j] * v[j];
        v[i] /= L[i][i];
      }
      return v;
    },
    mid = y.reduce((a, b) => a + b, 0) / n,
    a = solve(y.map((v) => v - mid)),
    c = solve(X.map((x) => k(x, q)));
  return {
    mu: mid + c.reduce((s, v, i) => s + v * a[i], 0),
    sd: Math.sqrt(Math.max(1e-6, 1 - c.reduce((s, v) => s + v * v, 0))),
  };
};
export const search = async (
  way: Way,
  knobs: Knob[],
  count: number,
  seed: number,
  run: Try,
  first?: Record<string, number>,
) => {
  const r = dice(seed),
    done: Trial[] = [],
    seen = new Set<string>(),
    any = () =>
      Object.fromEntries(knobs.map((k) => [k.key, snap(k, k.min + r() * (k.max - k.min))])),
    unit = (x: Record<string, number>) =>
      knobs.map((k) => (x[k.key] - k.min) / (k.max - k.min || 1));
  const go = async (x: Record<string, number>) => {
    if (seen.has(key(x)) || done.length >= count) return false;
    seen.add(key(x));
    done.push(await run(x));
    return true;
  };
  /* свежая точка: если всё рядом уже пробовали, не зацикливаемся */
  const fresh = async (make: () => Record<string, number>) => {
    for (let i = 0; i < 40; i++) if (await go(make())) return true;
    return false;
  };
  if (first) await go(Object.fromEntries(knobs.map((k) => [k.key, snap(k, first[k.key])])));
  if (way === 'grid') {
    const per = Math.max(2, Math.floor(count ** (1 / knobs.length))),
      walk = async (i: number, x: Record<string, number>): Promise<void> => {
        if (i === knobs.length) return void (await go(x));
        for (let q = 0; q < per; q++)
          await walk(i + 1, {
            ...x,
            [knobs[i].key]: snap(
              knobs[i],
              knobs[i].min + ((knobs[i].max - knobs[i].min) * q) / (per - 1),
            ),
          });
      };
    await walk(0, {});
  }
  if (way === 'random') while (done.length < count && (await fresh(any)));
  if (way === 'bayes') {
    while (done.length < Math.min(count, knobs.length * 2 + 3) && (await fresh(any)));
    while (done.length < count) {
      const X = done.map((t) => unit(t.x)),
        y = done.map(mean),
        best = Math.max(...y);
      const next = Array.from({ length: 300 }, any)
        .filter((x) => !seen.has(key(x)))
        .map((x) => {
          const { mu, sd } = guess(X, y, unit(x)),
            z = (mu - best) / sd;
          /* ожидаемая прибавка: и где хорошо, и где ещё не смотрели */
          return {
            x,
            gain: sd * (z * (0.5 * (1 + Math.tanh(0.8 * z))) + Math.exp((-z * z) / 2) / 2.5066),
          };
        })
        .sort((a, b) => b.gain - a.gain)[0];
      if (!next || !(await go(next.x))) break;
    }
  }
  if (way === 'evolve') {
    const size = Math.max(6, Math.min(14, Math.floor(count / 4)));
    while (done.length < Math.min(count, size) && (await fresh(any)));
    while (done.length < count) {
      const rank = (t: Trial) => done.filter((q) => beats(q, t)).length,
        pool = done
          .map((t) => ({ t, n: rank(t) }))
          .sort((a, b) => a.n - b.n || mean(b.t) - mean(a.t))
          .slice(0, size)
          .map((q) => q.t),
        pick = () => pool[Math.floor(r() ** 1.6 * pool.length)];
      const ok = await fresh(() => {
        const a = pick(),
          b = pick();
        return Object.fromEntries(
          knobs.map((k) => {
            const v = r() < 0.5 ? a.x[k.key] : b.x[k.key];
            return [k.key, snap(k, r() < 0.45 ? v + (r() + r() - 1) * (k.max - k.min) * 0.5 : v)];
          }),
        );
      });
      if (!ok && !(await fresh(any))) break;
    }
  }
  return done;
};
