/* случайный игрок: жмёт что попало, листает, крутит экран, сворачивает и перезагружает игру в любую секунду.
   Правил не знает и играть не умеет: его дело найти место, где игра ломается или застревает.
   npm run monkey -- [партий] [шагов] [первое зерно]      один и тот же номер повторяет одну и ту же партию */
import { chromium } from 'playwright';
import { createServer } from 'vite';

const [runs = 6, steps = 120, first = 1] = process.argv.slice(2).map(Number),
  PORT = 5196;
const server = await createServer({ server: { port: PORT, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
/* свой генератор: партия повторяется по номеру */
const dice = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const SCREENS = [
  [360, 640],
  [390, 844],
  [844, 390],
  [1280, 720],
];
/* всё, что видно снаружи, одной строкой */
const look = () => {
  const s = game.session,
    seen = (q) =>
      [...document.querySelectorAll(q)].filter((e) => e.checkVisibility() && !e.disabled);
  return {
    seed: s.seed,
    ore: s.mineral,
    money: s.money,
    state: s.state,
    surveys: s.readings.length,
    holes: s.holes.length,
    bore: game.boring.bore ? Math.round(game.boring.bore.s) : null,
    phase: game.boring.phase,
    walk: document.querySelector('#hud').classList.contains('stroll'),
    buttons: seen('#hud button').length,
    acts: seen(
      '#tools button, .walk button, .hello button, .board .row, .brief button, .digest button',
    ).length,
    sheets: seen('.board, .brief').length,
    camp: !!localStorage.getItem('terrascope.camp'),
    done: JSON.parse(localStorage.getItem('terrascope.journal') ?? '{"done":[]}').done,
    clock: game.stage.stats().calls,
  };
};
const party = async (n) => {
  const r = dice(n * 7919),
    pick = (a) => a[Math.floor(r() * a.length)],
    found = [],
    trail = [];
  const phone = r() < 0.75,
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: phone,
      isMobile: phone,
    }),
    page = await context.newPage();
  /* рисуем редко: кадры здесь не нужны, время игры двигает сам тест */
  await page.addInitScript(() => {
    window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 3000);
    window.cancelAnimationFrame = clearTimeout;
  });
  const note = (t) => found.push(`${t}\n      до этого: ${trail.slice(-7).join(' → ')}`);
  page.on('pageerror', (e) => note(`ошибка: ${e.message} ${(e.stack ?? '').split('\n')[1] ?? ''}`));
  page.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !/404|favicon/.test(m.text()) &&
      note(`консоль: ${m.text().slice(0, 200)}`),
  );
  const open = async () => {
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'commit', timeout: 120000 });
    await page.waitForSelector('html[data-ready]', { timeout: 120000 });
  };
  /* время в игре идёт быстрее настоящего: сцены не ждём */
  const pass = (s) => page.evaluate((s) => game.stage.advance(s, false), s);
  let size = [390, 844];
  const land = async () => {
    const foot = await page.evaluate(
      () => document.querySelector('footer').getBoundingClientRect().top || innerHeight,
    );
    return [8 + r() * (size[0] - 16), 8 + r() * Math.max(40, foot - 20)];
  };
  const tap = (x, y) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const moves = {
    async button() {
      const all = await page.evaluate(() =>
        [...document.querySelectorAll('#hud button, #hud summary')]
          .filter((e) => e.checkVisibility() && !e.disabled)
          .map((e) => {
            const q = e.getBoundingClientRect();
            return [
              q.x + q.width / 2,
              q.y + q.height / 2,
              (e.getAttribute('aria-label') ?? e.textContent).slice(0, 26),
              !!e.closest('#tools, .hello .acts, .board .body, .brief, .order'),
            ];
          })
          .filter((q) => q[0] > 0 && q[1] > 0 && q[0] < innerWidth && q[1] < innerHeight),
      );
      const main = all.filter((q) => q[3]),
        b = pick(main.length && r() < 0.7 ? main : all);
      if (!b) return 'нет кнопок';
      await tap(b[0], b[1]);
      return `«${b[2]}»`;
    },
    async land() {
      const [x, y] = await land();
      await tap(x, y);
      return 'земля';
    },
    async twice() {
      await tap(size[0] * 0.5, 84);
      await tap(size[0] * 0.5, 84);
      return 'дважды по долине';
    },
    async drag() {
      const [x, y] = await land();
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + (r() - 0.5) * 300, y + (r() - 0.5) * 120, { steps: 4 });
      if (r() < 0.8) await page.mouse.up();
      return 'протяжка';
    },
    async wheel() {
      await page.mouse.move(...(await land()));
      await page.mouse.wheel((r() - 0.5) * 200, (r() - 0.5) * 600).catch(() => {});
      return 'колесо';
    },
    async key() {
      const k = pick([
        'Escape',
        'Enter',
        ' ',
        'Tab',
        'ArrowLeft',
        'ArrowUp',
        'ArrowDown',
        '+',
        '-',
      ]);
      await page.keyboard.press(k);
      return `клавиша ${k}`;
    },
    async turn() {
      size = pick(SCREENS);
      await page.setViewportSize({ width: size[0], height: size[1] });
      return `экран ${size.join('×')}`;
    },
    async reload() {
      const was = await page.evaluate(look);
      await open();
      const now = await page.evaluate(look);
      /* контракт в работе: участок, руда, замеры и деньги те же. На спуске долото могло пройти ещё чуть-чуть */
      if (was.camp && was.state === 'play') {
        for (const k of ['seed', 'ore', 'surveys', 'holes'])
          if (was[k] !== now[k])
            note(
              `после перезагрузки ${k}: было ${was[k]}, стало ${now[k]} (${JSON.stringify(was)})`,
            );
        if (Math.abs(was.money - now.money) > (was.bore === null ? 0 : 60))
          note(
            `после перезагрузки деньги: было ${was.money}, стало ${now.money}, долото ${was.bore} и ${now.bore}`,
          );
      }
      return 'перезагрузка';
    },
    async hide() {
      await page.evaluate(() => {
        dispatchEvent(new Event('pagehide'));
        document.dispatchEvent(new Event('visibilitychange'));
      });
      return 'свернул';
    },
    async wait() {
      await pass(1 + r() * 5);
      return 'подождал';
    },
  };
  const bag = [
    'button',
    'button',
    'button',
    'button',
    'button',
    'button',
    'land',
    'land',
    'land',
    'drag',
    'twice',
    'wheel',
    'key',
    'turn',
    'wait',
    'wait',
    'hide',
    'reload',
  ];
  let done = 0;
  try {
    await open();
    for (let i = 0; i < steps && found.length < 4; i++) {
      trail.push(await moves[pick(bag)]());
      await pass(0.4 + r());
      let q = await page.evaluate(look);
      if (!(q.money >= 0) || !Number.isFinite(q.money)) note(`деньги ${q.money}`);
      if (q.sheets > 1) note('доска и условия открыты вместе');
      if (q.done.length < done)
        note(`пропали выполненные контракты: было ${done}, стало ${q.done.length}`);
      done = q.done.length;
      /* тупик: нажать нечего, и ожидание не помогает */
      for (let k = 0; !q.acts && k < 12; k++) {
        await pass(1);
        await page.waitForTimeout(60);
        q = await page.evaluate(look);
      }
      if (!q.acts) note(`тупик, нажать нечего: ${JSON.stringify(q)}`);
    }
  } catch (e) {
    note(`партия оборвалась: ${e.message.split('\n')[0]}`);
  }
  const end = await page.evaluate(look).catch(() => null);
  await context.close();
  return { n, found, end };
};
let bad = 0;
const list = Array.from({ length: runs }, (_, i) => first + i);
const worker = async () => {
  for (let n = list.shift(); n !== undefined; n = list.shift()) {
    const { found, end } = await party(n);
    bad += found.length;
    console.log(
      `${found.length ? '✗' : '✓'} партия ${n}: ${end ? `${end.ore}, замеров ${end.surveys}, скважин ${end.holes}, выполнено ${end.done.length}` : ''}`,
    );
    for (const f of found) console.log(`    ${f}`);
  }
};
await Promise.all([worker(), worker()]);
console.log(bad ? `найдено: ${bad}` : 'ничего не сломалось');
await browser.close();
await server.close();
process.exit(bad ? 1 : 0);
