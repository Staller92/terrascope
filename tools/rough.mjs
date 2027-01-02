/* необычные случаи по одному: битые записи, запрет хранилища, обрыв сети, потеря видеокарты, две вкладки, смена контракта
   посреди съёмки, память за много контрактов. Каждый случай либо проходит, либо говорит, что сломалось.
   npm run rough [-- часть названия]      игра берётся из исходников, сервер поднимает сам */
import { chromium } from 'playwright';
import { createServer } from 'vite';

const only = process.argv[2] ?? '',
  PORT = 5197,
  URL = `http://localhost:${PORT}/`;
const server = await createServer({ server: { port: PORT, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const JOURNAL = 'terrascope.journal',
  CAMP = 'terrascope.camp';
/* отдельный игрок: своё хранилище, свой список ошибок */
const player = async ({ store = {}, init, route, size = [390, 844] } = {}) => {
  const context = await browser.newContext({
      viewport: { width: size[0], height: size[1] },
      hasTouch: true,
      isMobile: true,
    }),
    errors = [];
  await context.addInitScript(() => {
    window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 200);
    window.cancelAnimationFrame = clearTimeout;
  });
  await context.addInitScript((store) => {
    if (sessionStorage.getItem('put')) return;
    sessionStorage.setItem('put', '1');
    for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
  }, store);
  if (init) await context.addInitScript(init);
  if (route) await context.route(...route);
  const tab = async () => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  };
  const page = await tab();
  return { context, page, tab, errors };
};
const ready = (page, ms = 60000) => page.waitForSelector('html[data-ready]', { timeout: ms });
const open = async (page, q = '') => {
  await page.goto(URL + q, { waitUntil: 'commit' });
  await ready(page);
};
const pass = (page, s) => page.evaluate((s) => game.stage.advance(s, false), s);
const click = (page, name) =>
  page.evaluate((name) => {
    const b = [...document.querySelectorAll('#hud button')].find(
      (e) => e.checkVisibility() && !e.disabled && e.textContent.includes(name),
    );
    if (!b) throw new Error(`нет кнопки «${name}»`);
    b.click();
  }, name);
/* взять контракт с доски: n по счёту строка */
const take = async (page, n = 0) => {
  await click(page, 'контракт');
  await pass(page, 0.5);
  await page.evaluate((n) => document.querySelectorAll('.board .row')[n].click(), n);
  await pass(page, 0.5);
  await click(page, 'Принять контракт');
  await pass(page, 0.5);
};
const facts = (page) =>
  page.evaluate(() => ({
    seed: game.session.seed,
    ore: game.session.mineral,
    money: game.session.money,
    surveys: game.session.readings.length,
    walk: document.querySelector('#hud').classList.contains('stroll'),
  }));
const wrong = (ok, text) => {
  if (!ok) throw new Error(text);
};
const cases = {
  async 'битый журнал и битая экспедиция'() {
    for (const [j, c] of [
      ['{', '{'],
      ['null', '[]'],
      [
        '{"xp":5,"relics":null,"done":"что-то","wins":"много"}',
        '{"rules":1,"seed":1,"deeds":[null]}',
      ],
      [
        '{"xp":5,"relics":5,"done":[9,-1,null]}',
        '{"rules":1,"seed":1,"stage":0,"streak":0,"begun":true,"ore":"iron","deeds":[null]}',
      ],
      [
        '{"xp":-3}',
        '{"rules":1,"seed":7,"stage":1,"streak":0,"begun":true,"ore":"iron","deeds":[["spud"],["go",900]]}',
      ],
      [
        '{"xp":1e99}',
        '{"rules":1,"seed":7,"stage":2,"streak":null,"begun":true,"deeds":[["measure","нет такого",5]]}',
      ],
    ]) {
      const p = await player({ store: { [JOURNAL]: j, [CAMP]: c } });
      await open(p.page);
      await pass(p.page, 1);
      const text = await p.page.evaluate(() => document.querySelector('#hud').innerText);
      wrong(!/NaN|undefined|null/.test(text), `на экране мусор при ${j}: ${text.slice(0, 120)}`);
      wrong(!p.errors.length, `${p.errors[0]} при ${j} и ${c}`);
      await p.context.close();
    }
  },
  async 'хранилище запрещено'() {
    const p = await player({
      init: () =>
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('нельзя', 'SecurityError');
          },
        }),
    });
    await open(p.page);
    await take(p.page);
    wrong(!(await facts(p.page)).walk, 'контракт не начался');
    wrong(!p.errors.length, p.errors[0]);
    await p.context.close();
  },
  async 'картинка не пришла с первого раза'() {
    let n = 0;
    const p = await player({
      route: [/rock\/clay\.webp/, (r) => (n++ < 2 ? r.abort() : r.continue())],
    });
    await open(p.page);
    await p.page.waitForFunction(() => game.show.dug(), null, { timeout: 60000 });
    wrong(n >= 3, `запросов ${n}`);
    wrong(!p.errors.length, p.errors[0]);
    await p.context.close();
  },
  async 'картинки нет совсем: игрок читает почему'() {
    /* нет долины: видно сразу. Нет земли: когда взяли контракт */
    for (const art of [/land\/near\.webp/, /rock\/clay\.webp/]) {
      const p = await player({ route: [art, (r) => r.abort()] });
      await p.page.goto(URL);
      if (/rock/.test(art.source)) {
        await ready(p.page);
        await click(p.page, 'контракт');
        await p.page.evaluate(() => document.querySelectorAll('.board .row')[0].click());
        await click(p.page, 'Принять контракт');
      }
      await p.page.waitForSelector('#wait.failed', { timeout: 60000 });
      const text = await p.page.evaluate(() => document.querySelector('#wait .load').innerText);
      wrong(!/\[object|undefined/.test(text), `причина непонятна: ${text}`);
      wrong(/Ещё раз/.test(text), `нет кнопки: ${text}`);
      await p.context.close();
    }
  },
  async 'контракт взяли раньше, чем приехала земля'() {
    let free = () => {};
    const gate = new Promise((r) => (free = r)),
      p = await player({ route: [/\/rock\//, (r) => gate.then(() => r.continue())] });
    await open(p.page);
    wrong((await facts(p.page)).walk, 'долина не открылась без земли');
    await click(p.page, 'контракт');
    await p.page.evaluate(() => document.querySelectorAll('.board .row')[0].click());
    await click(p.page, 'Принять контракт');
    await p.page.waitForTimeout(400);
    wrong(
      await p.page.evaluate(() => !!document.querySelector('#wait:not(.gone)')),
      'нет заставки',
    );
    free();
    await p.page.waitForFunction(() => !document.querySelector('#wait'), null, { timeout: 60000 });
    await pass(p.page, 1);
    const q = await p.page.evaluate(() => ({
      walk: document.querySelector('#hud').classList.contains('stroll'),
      parts: game.stage.scene.children.length,
    }));
    wrong(!q.walk && q.parts > 7, JSON.stringify(q));
    wrong(!p.errors.length, p.errors[0]);
    await p.context.close();
  },
  async 'руда не догрузилась, а скважина попала'() {
    const p = await player({ route: [/\/ore\//, (r) => r.abort()] });
    await open(p.page, '?task=0&seed=5');
    const end = await p.page.evaluate(async () => {
      const s = game.session;
      let over = false;
      const w = { layer: () => 0 };
      /* развязка как она есть: сначала правда от правил, потом картинка */
      s.measure('mag', s.W / 2);
      while (s.state === 'play') {
        const b = s.spud({ x0: 200, aims: [{ x: 200, y: 900 }] });
        if (!b) break;
        b.go(20);
        b.lift();
        if (s.holes.length > 12) break;
      }
      const world = s.reveal() ?? null;
      if (!world) return 'не раскрылось';
      void game.show
        .reveal(world, { x: world.target.x, y: world.target.y })
        .then(() => (over = true));
      for (let i = 0; i < 60 && !over; i++) {
        game.stage.advance(0.5, false);
        await new Promise((r) => setTimeout(r, 300));
      }
      return over;
    });
    wrong(end === true, `развязка не закончилась: ${end}`);
    await p.context.close();
  },
  async 'видеокарта отвалилась'() {
    const p = await player();
    await open(p.page);
    await take(p.page);
    const was = await facts(p.page);
    await p.page.evaluate(() => {
      window.old = true;
      document
        .querySelector('#stage')
        .getContext('webgl2')
        .getExtension('WEBGL_lose_context')
        .loseContext();
    });
    await p.page.waitForFunction(
      () => !window.old && document.documentElement.dataset.ready,
      null,
      { timeout: 60000 },
    );
    const now = await facts(p.page);
    wrong(was.seed === now.seed && !now.walk, `участок ${was.seed} стал ${now.seed}`);
    await p.context.close();
  },
  async 'контракт сменили посреди съёмки и посреди скважины'() {
    const p = await player();
    await open(p.page);
    await take(p.page, 0);
    const swap = async (n) => {
      await p.page.evaluate(() => document.querySelector('#hud .task').click());
      await click(p.page, 'Все контракты');
      await p.page.evaluate((n) => document.querySelectorAll('.board .row')[n].click(), n);
      await click(p.page, 'Принять контракт');
      await click(p.page, 'Бросить участок');
    };
    await click(p.page, 'Гравика');
    await click(p.page, 'Измерить');
    await pass(p.page, 0.4);
    await swap(1);
    await pass(p.page, 8);
    let q = await facts(p.page);
    wrong(q.surveys === 0, `на новом участке чужих замеров ${q.surveys}`);
    await click(p.page, 'Бурить');
    await p.page.evaluate(() => game.boring.point(game.session.W / 2, 700));
    await click(p.page, 'Начать бурение');
    await pass(p.page, 3);
    await swap(2);
    await pass(p.page, 8);
    q = await p.page.evaluate(() => ({
      phase: game.boring.phase,
      bore: !!game.session.bore,
      holes: game.session.holes.length,
      tools: [...document.querySelectorAll('#tools button')].filter((b) => b.checkVisibility())
        .length,
    }));
    wrong(q.phase === 'off' && !q.bore && !q.holes && q.tools > 4, JSON.stringify(q));
    wrong(!p.errors.length, p.errors[0]);
    await p.context.close();
  },
  async 'две вкладки не теряют выполненное'() {
    const p = await player();
    await open(p.page);
    const b = await p.tab();
    await open(b);
    /* во второй вкладке контракт выполнен, первая про это не знает и пишет свой журнал */
    await b.evaluate(
      (k) =>
        localStorage.setItem(
          k,
          JSON.stringify({
            xp: 9,
            wins: 2,
            tasks: 2,
            relics: {},
            done: [0, 1],
            stage: 2,
            streak: 0,
            cash: 500,
          }),
        ),
      JOURNAL,
    );
    await p.page.waitForTimeout(300);
    await click(p.page, 'контракт');
    const done = await p.page.evaluate(
      () =>
        [...document.querySelectorAll('.board .row')].filter((r) => /Выполнен/i.test(r.textContent))
          .length,
    );
    wrong(done === 2, `на доске выполнено ${done}, а в записи 2`);
    await p.context.close();
  },
  async 'весь сезон подряд, провал, перезагрузка и свободная разведка'() {
    const p = await player();
    await open(p.page);
    /* ведёт скважину туда, куда велели, и на каждой развилке едет дальше */
    const drill = async (to) => {
      await click(p.page, 'Бурить');
      await p.page.evaluate((to) => {
        const s = game.session,
          t = to === 'руда' ? s._cheat().target : { x: 60 + ((s.holes.length * 97) % 500), y: 560 };
        game.boring.point(t.x, t.y);
      }, to);
      const ok = await p.page.evaluate(() => {
        const b = document.querySelector('#tools .main');
        if (!b || b.disabled) return false;
        b.click();
        return true;
      });
      if (!ok) return click(p.page, 'К приборам').then(() => false);
      for (let i = 0; i < 200; i++) {
        await pass(p.page, 1);
        const q = await p.page.evaluate((to) => {
          if (game.boring.phase === 'off') return 'всё';
          const list = [...document.querySelectorAll('#tools button')].filter((b) => !b.disabled),
            b =
              (to === 'руда' &&
                list.find((e) =>
                  /^(Дальше|Насквозь|Закрыть трубой|Ещё|Левее|Правее)/.test(e.textContent),
                )) ||
              list.find((e) => e.textContent.startsWith('Поднять'));
          b?.click();
          return '';
        }, to);
        if (q) return true;
      }
      throw new Error('скважина не кончается');
    };
    const card = () =>
      p.page.evaluate(() => document.querySelector('.verdict:not([hidden])')?.innerText ?? '');
    const done = () =>
      p.page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"done":[]}'), JOURNAL);
    await take(p.page, 0);
    /* провал: деньги уходят в пустые скважины, контракт остаётся за игроком */
    for (let i = 0; i < 40; i++) {
      if (await p.page.evaluate(() => game.session.state !== 'play')) break;
      if (!(await drill('мимо'))) {
        await p.page.evaluate(() => {
          const s = game.session;
          for (let x = 100; x < s.W; x += 130) s.measure('mag', x);
        });
      }
    }
    await pass(p.page, 6);
    await p.page.waitForTimeout(200);
    await pass(p.page, 3);
    wrong(/в земле/.test(await card()), `нет карточки провала: ${(await card()).slice(0, 80)}`);
    wrong((await done()).done.length === 0, 'провал засчитан как выполненный');
    await click(p.page, 'Другой участок').catch(() => click(p.page, 'участок'));
    await pass(p.page, 1);
    let again = true;
    for (let n = 0; n < 7; n++) {
      /* после неудачи контракт и так в работе */
      if (!again) await take(p.page, n < 6 ? n : 0);
      again = false;
      if (n === 3) {
        await open(p.page);
        wrong(!(await facts(p.page)).walk, 'после перезагрузки контракт пропал');
      }
      for (let k = 0; k < 12; k++) {
        if (await p.page.evaluate(() => game.session.state !== 'play')) break;
        await drill('руда');
      }
      for (let k = 0; k < 20 && !(await card()); k++) {
        await pass(p.page, 1);
        await p.page.waitForTimeout(60);
      }
      const j = await done(),
        won = await p.page.evaluate(() => game.session.state);
      if (won !== 'won') {
        /* честно не повезло с помехами: тот же контракт на новом участке */
        await click(p.page, 'участок');
        await pass(p.page, 1);
        again = true;
        n--;
        continue;
      }
      wrong(j.stage === n + 1, `выполнено ${j.stage}, а должно быть ${n + 1}`);
      wrong(!/NaN|undefined/.test(await card()), 'мусор в карточке');
      await p.page.evaluate(() => document.querySelector('#tools .main, #tools button').click());
      await pass(p.page, 1);
      await p.page.evaluate(() => document.querySelector('.board .x')?.click());
    }
    wrong(!p.errors.length, p.errors[0]);
    await p.context.close();
  },
  async 'память за тридцать контрактов'() {
    const p = await player();
    await open(p.page, '?task=0&seed=5');
    const r = await p.page.evaluate(() => {
      const go = (n) => {
        for (let i = 0; i < n; i++) {
          game.show.begin(game.session);
          for (const id of ['mag', 'grav', 'cur']) if (!i) game.session.measure(id, 700);
          game.show.restore();
          game.stage.advance(0.1, true);
        }
        const { shapes, textures } = game.stage.stats();
        return { shapes, textures };
      };
      return [go(6), go(24)];
    });
    wrong(
      r[1].shapes - r[0].shapes < 12 && r[1].textures - r[0].textures < 4,
      `растёт: ${JSON.stringify(r)}`,
    );
    await p.context.close();
  },
};
let bad = 0;
for (const [name, run] of Object.entries(cases)) {
  if (!name.includes(only)) continue;
  try {
    await run();
    console.log(`✓ ${name}`);
  } catch (e) {
    bad++;
    console.log(`✗ ${name}\n    ${e.message.split('\n').slice(0, 3).join('\n    ')}`);
  }
}
await browser.close();
await server.close();
process.exit(bad ? 1 : 0);
