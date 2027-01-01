/* сборка конвейера и длинный прогон: сколько циклов, сколько денег, когда остановиться */
import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { claude, type Speak } from './claude.ts';
import { loadConfig, per, type Config, type Role } from './config.ts';
import { accepted, cycle, settleDown, type Studio } from './cycle.ts';
import { nameOf, repo } from './git.ts';
import type { Maps } from './measure/index.ts';
import { openStore, type Store } from './store.ts';

export const ROOT = resolve(import.meta.dirname, '..');
const flag = (home: string) => join(home, 'stop');
/* сколько ещё можно потратить на этот вызов */
export const allowance = (c: Config, s: Store) => (role: Role) => {
  const it = s.open(),
    all = +(s.get('budget') ?? 0) - s.spent().cost,
    now = c.money.perIteration - (it ? s.spent(it.id).cost : 0);
  return Math.min(all, now, per(c.money.perCall, role));
};
export const open = (
  q: { root?: string; home?: string; quick?: boolean; speak?: Speak; quiet?: boolean } = {},
): Studio & { close: () => void } => {
  const root = q.root ?? ROOT,
    config = loadConfig(root, q.home),
    store = openStore(config.home);
  let sig = false,
    seen = 0,
    was = false;
  /* остановка приходит из другого окна файлом или Ctrl+C */
  const stopping = () => {
    if (sig) return true;
    if (was || Date.now() - seen > 500) {
      seen = Date.now();
      was = existsSync(flag(config.home));
    }
    return was;
  };
  const onSig = () => {
    if (sig) process.exit(130);
    sig = true;
    console.log('\nЗаканчиваю шаг и сохраняю. Ещё раз Ctrl+C: выйти сразу');
  };
  process.on('SIGINT', onSig);
  const s: Studio = {
    root,
    config,
    store,
    repo: repo(root, config.home),
    speak: q.speak ?? claude(config, allowance(config, store), stopping),
    maps: maps(config, store),
    quick: !!q.quick,
    stopping,
    say: (t) => {
      store.log(store.open()?.id ?? 0, t.trim());
      if (!q.quiet) console.log(t);
    },
  };
  return Object.assign(s, {
    close: () => {
      process.off('SIGINT', onSig);
      store.close();
    },
  });
};
/* контрольные карты выбирает жребий, лежат они вне проекта: разработчик их не увидит */
const maps = (c: Config, s: Store): Maps => {
  const old = s.get('maps');
  if (old) return JSON.parse(old);
  const m: Maps = {
    work: c.seeds.work.map((seed, i) => ({ seed, ore: c.seeds.ores[i % c.seeds.ores.length] })),
    control: Array.from({ length: c.seeds.controlCount }, (_, i) => ({
      seed: 1000 + randomInt(900_000),
      ore: c.seeds.ores[i % c.seeds.ores.length],
    })),
    robots: [1, 10_000 + randomInt(800_000)],
  };
  s.set('maps', JSON.stringify(m));
  return m;
};
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
export const busy = (s: Store) => {
  const pid = +(s.get('pid') ?? 0);
  return pid && pid !== process.pid && alive(pid) ? pid : 0;
};
export const stop = (home: string) => (
  mkdirSync(home, { recursive: true }),
  writeFileSync(flag(home), 'stop')
);

/* вести циклы, пока есть зачем и на что */
export const go = async (s: Studio, count: number, free = false) => {
  const { store, config: c } = s;
  if (busy(store))
    return s.say('Конвейер уже работает в другом окне. Посмотреть: ./terra dashboard');
  rmSync(flag(c.home), { force: true });
  store.set('pid', process.pid);
  store.set('left', count);
  store.set('pause', '');
  /* прошлый процесс мог упасть и не убрать за собой */
  store.set('active', null);
  try {
    for (;;) {
      const cur = store.open();
      if (cur?.status === 'wait')
        return s.say(
          `Цикл ${nameOf(cur.id)} ждёт твоего слова: ./terra accept или ./terra reject "почему"`,
        );
      const left = +(store.get('left') ?? 0);
      if (!cur && left <= 0) return s.say('Заказанные циклы закончились');
      if (!free && +(store.get('budget') ?? 0) - store.spent().cost < 0.05)
        return s.say('Денег больше нет. Добавить: ./terra budget 15');
      const last = store
        .iterations()
        .filter((i) => i.ended)
        .slice(-c.tries.emptyRow);
      if (
        !cur &&
        last.length === c.tries.emptyRow &&
        last.every((i) => i.status === 'rejected') &&
        +(store.get('emptyAt') ?? 0) !== last[last.length - 1].id
      ) {
        store.set('emptyAt', last[last.length - 1].id);
        store.set(
          'pause',
          `${c.tries.emptyRow} цикла подряд ничего не дали. Лучше посмотреть вместе, чем тратить дальше.`,
        );
        return s.say(store.get('pause')!);
      }
      const it = await cycle(s, cur ?? store.begin(s.repo.head()));
      if (it.status !== 'accepted' && it.status !== 'rejected') return;
      /* число могли убавить, пока цикл шёл: ./terra stop --after */
      store.set('left', Math.min(left, +(store.get('left') ?? 0)) - 1);
      if (it.status === 'accepted' && checkpoint(s)) return;
    }
  } finally {
    store.set('pid', null);
  }
};
/* каждые пять принятых работ автор смотрит игру целиком */
export const checkpoint = (s: Studio) => {
  const n = accepted(s);
  if (!n || n % s.config.checkpointEvery || s.store.get('checked') === String(n)) return false;
  s.store.set('checked', n);
  s.repo.mark(n, 'checkpoint');
  s.store.set('pause', `Принято уже ${n}. Отметка studio/checkpoint-${nameOf(n)}.`);
  s.say(`Контрольная точка: принято ${n}. Посмотри игру: ./terra play. Дальше: ./terra resume`);
  return true;
};
/* слово автора. Возвращает, что теперь делать */
export const answer = (s: Studio, yes: boolean, why = '', id?: number) => {
  const it = id ? s.store.iteration(id) : s.store.open();
  if (!it || it.status !== 'wait') throw new Error('Сейчас ничего не ждёт твоего слова');
  if (yes && it.step === 'ask-task') {
    s.store.update(it.id, { step: 'build', status: 'stopped', reason: 'Автор разрешил' });
    return 'Разрешено. Продолжить: ./terra resume';
  }
  settleDown(
    s,
    it,
    yes ? 'accepted' : 'rejected',
    why || (yes ? 'Принял автор' : 'Отклонил автор'),
    true,
  );
  s.store.set('left', Math.max(0, +(s.store.get('left') ?? 0) - 1));
  if (yes) checkpoint(s);
  return +(s.store.get('left') ?? 0) > 0
    ? `Осталось циклов: ${s.store.get('left')}. Продолжить: ./terra resume`
    : 'Готово';
};
