/* окно Telegram: игра пользуется только тем, что умеет версия игрока, и ничего не ломает вне Telegram */
import { expect, test } from 'vitest';
import { hostOf } from '../src/app/host';
import { mergeJournals, parseJournal, type Journal } from '../src/meta/journal';

const fake = (version: string, extra: Record<string, unknown> = {}) => {
  const calls: string[] = [],
    note =
      (name: string) =>
      (...a: unknown[]) =>
        void calls.push(
          `${name}${a.length ? `:${a.filter((q) => typeof q !== 'function').join(',')}` : ''}`,
        ),
    num = (v: string) => v.split('.').map(Number),
    tg = {
      platform: 'ios',
      isVersionAtLeast: (v: string) => {
        const [a, b] = num(version),
          [c, d] = num(v);
        return a > c || (a === c && b >= d);
      },
      ready: note('ready'),
      expand: note('expand'),
      disableVerticalSwipes: note('noSwipes'),
      enableClosingConfirmation: note('confirm'),
      disableClosingConfirmation: note('noConfirm'),
      openLink: note('link'),
      openTelegramLink: note('tgLink'),
      setHeaderColor: note('header'),
      setBackgroundColor: note('back'),
      setBottomBarColor: note('bottom'),
      HapticFeedback: { impactOccurred: note('impact'), notificationOccurred: note('note') },
      CloudStorage: {
        getItem: (_k: string, done: (e: unknown, v?: string) => void) => done(null, '{"xp":5}'),
        setItem: note('cloud'),
      },
      ...extra,
    };
  return { tg: tg as any, calls };
};

test('вне Telegram всё молчит и ничего не падает', async () => {
  const h = hostOf(null);
  expect(h.inside).toBe(false);
  h.ready();
  h.busy(true);
  h.save('journal', '{}');
  expect(h.haptic('win')).toBe(false);
  expect(await h.load('journal')).toBeNull();
});
test('новый Telegram: окно раскрыто, свайп вниз не закрывает игру, шапка в цвет игры', () => {
  const { tg, calls } = fake('9.0');
  expect(hostOf(tg).inside).toBe(true);
  expect(calls).toEqual(['expand', 'noSwipes', 'header:#14100d', 'back:#14100d', 'bottom:#14100d']);
});
test('старый Telegram: чего версия не умеет, того игра не зовёт', () => {
  const { tg, calls } = fake('6.0');
  const h = hostOf(tg);
  expect(calls).toEqual(['expand']);
  h.busy(true);
  expect(h.haptic('win')).toBe(false);
  h.save('journal', '{}');
  expect(calls).toEqual(['expand']);
});
test('вопрос перед закрытием включается и выключается по разу', () => {
  const { tg, calls } = fake('9.0'),
    h = hostOf(tg);
  calls.length = 0;
  h.busy(true);
  h.busy(true);
  h.busy(false);
  h.busy(false);
  expect(calls).toEqual(['confirm', 'noConfirm']);
});
test('толчки: находка это успех, базальт жёсткий удар, незнакомое событие Telegram не берёт', () => {
  const { tg, calls } = fake('9.0'),
    h = hostOf(tg);
  calls.length = 0;
  expect(h.haptic('win')).toBe(true);
  expect(h.haptic('hard')).toBe(true);
  expect(h.haptic('order')).toBe(true);
  expect(h.haptic('nothing')).toBe(false);
  expect(calls).toEqual(['note:success', 'impact:rigid', 'impact:light']);
});
test('журнал в облаке: читается, пишется, слишком длинная запись не уходит', async () => {
  const { tg, calls } = fake('9.0'),
    h = hostOf(tg);
  calls.length = 0;
  expect(await h.load('journal')).toBe('{"xp":5}');
  h.save('journal', '{"xp":6}');
  h.save('journal', 'x'.repeat(5000));
  expect(calls).toEqual(['cloud:journal,{"xp":6}']);
});
test('облако ответило ошибкой или упало: игра идёт без него', async () => {
  const bad = fake('9.0', {
    CloudStorage: {
      getItem: (_k: string, done: (e: unknown) => void) => done('ERR'),
      setItem() {},
    },
  });
  expect(await hostOf(bad.tg).load('journal')).toBeNull();
  const broken = fake('9.0', {
    expand() {
      throw new Error('нет');
    },
  });
  expect(hostOf(broken.tg).inside).toBe(true);
});

const j = (q: Partial<Journal>): Journal => ({
  xp: 0,
  wins: 0,
  tasks: 0,
  relics: {},
  done: [],
  stage: 0,
  streak: 0,
  cash: 0,
  ...q,
});
test('журналы с двух устройств: берём того, кто ушёл дальше, и ничего не складываем', () => {
  const phone = j({
      xp: 12,
      wins: 3,
      tasks: 4,
      done: [0, 1, 2],
      stage: 3,
      cash: 9000,
      streak: 0,
      relics: { fern: 2 },
    }),
    tablet = j({
      xp: 9,
      wins: 2,
      tasks: 6,
      done: [0, 1],
      stage: 2,
      cash: 11000,
      streak: 1,
      relics: { fern: 1, tusk: 1 },
    });
  expect(mergeJournals(phone, tablet)).toEqual(
    j({
      xp: 12,
      wins: 3,
      tasks: 6,
      done: [0, 1, 2],
      stage: 3,
      cash: 11000,
      streak: 1,
      relics: { fern: 2, tusk: 1 },
    }),
  );
  expect(mergeJournals(phone, phone)).toEqual(phone);
});
test('чужая запись в облаке не журнал', () => {
  expect(parseJournal('не json')).toBeNull();
  expect(parseJournal('{"a":1}')).toBeNull();
  expect(parseJournal(null)).toBeNull();
  expect(parseJournal('{"xp":4,"relics":{}}')).toEqual(j({ xp: 4 }));
});

test('ссылки автора: страницу Telegram окно открывает у себя, остальное в браузере', () => {
  const { tg, calls } = fake('9.0'),
    h = hostOf(tg);
  calls.length = 0;
  h.open('https://t.me/bloodninja_31');
  h.open('https://www.instagram.com/likhtarovich_dzmitry');
  expect(calls).toEqual([
    'tgLink:https://t.me/bloodninja_31',
    'link:https://www.instagram.com/likhtarovich_dzmitry',
  ]);
});
