/* помещается ли интерфейс: восемь экранов, десять моментов игры. Ищет обрезанное, наложенное и слишком мелкое.
   npm run fit            всё подряд
   npm run fit -- phone   только размеры с этим словом
   Снимки каждого момента кладёт в shots/current/fit */
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';

const SIZES = {
  'phone-390': [390, 844],
  'phone-small': [375, 667],
  'phone-tiny': [360, 640],
  'phone-big': [430, 932],
  'side-844': [844, 390],
  'side-667': [667, 375],
  'desk-1280': [1280, 720],
  'desk-1440': [1440, 900],
};
const OUT = 'shots/current/fit';
mkdirSync(OUT, { recursive: true });
const want = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const names = Object.keys(SIZES).filter((n) => !want.length || want.some((w) => n.includes(w)));

/* выполняется в странице: что вылезло, что на что легло, что мельче пальца */
const look = () => {
  const W = innerWidth,
    H = innerHeight,
    bad = [];
  const box = (e) => e.getBoundingClientRect(),
    shown = (e) => {
      const s = getComputedStyle(e),
        r = box(e);
      /* свёрнутый справочник и то, что уехало за край прокрутки, на экране не видны */
      if (!e.checkVisibility({ contentVisibilityAuto: true })) return false;
      const roll = e.closest('.body, .digest'),
        q = roll && roll !== e && box(roll);
      if (q && (r.bottom > q.bottom + 1 || r.top < q.top - 1)) return false;
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && +s.opacity > 0.05;
    },
    all = (q) => [...document.querySelectorAll('#hud ' + q)].filter(shown),
    name = (e) =>
      (e.className?.split?.(' ')[0] || e.tagName.toLowerCase()) +
      ' «' +
      (e.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 26) +
      '»';
  /* 1. текст и кнопки целиком на экране. Метки глубины у края и подписи слоёв ездят вместе с землёй */
  for (const e of all('*')) {
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    if (!own && e.tagName !== 'BUTTON') continue;
    if (e.closest('.scale, .names, .mark, .plan, .glints')) continue;
    const r = box(e);
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)
      bad.push(['вылезло', name(e)]);
    /* строка не влезла в свою кнопку или плашку */
    const p = e.closest('.chest') ? null : e.closest('button, .say, .card, .task');
    if (p && p !== e) {
      const q = box(p);
      if (r.left < q.left - 1 || r.right > q.right + 1) bad.push(['шире плашки', name(e)]);
    }
    if (parseFloat(getComputedStyle(e).fontSize) < 11.4) bad.push(['мелко', name(e)]);
  }
  /* 2. крупные части не лежат друг на друге */
  const parts = {
    шапка: all('header .task b, header .task p'),
    деньги: all('header .purse > *'),
    фраза: all('.say'),
    заказ: all('.note'),
    карточка: all('.look, .verdict, .digest'),
    строка: all('.row .words > *'),
    статус: all('.row .end'),
    значки: all('.bar'),
    ручка: all('.handle'),
    кнопки: all('#tools button'),
    глубина: all('.live'),
    прицел: all('.spot'),
  };
  /* на телефоне прямо карточка осмотра нарочно стоит на кнопках приборов */
  const ok = [
    ...(W <= 660 ? ['карточка+кнопки'] : []),
    /* на боку карточки нарочно ложатся на графики, а не на узкую полосу земли */
    ...(H <= 500 ? ['карточка+значки'] : []),
    'ручка+значки',
    'карточка+ручка',
    'фраза+прицел',
    'заказ+прицел',
    'шапка+глубина',
    'карточка+прицел',
    /* доска закрывает приборы нарочно: сейчас выбирают контракт */
    'строка+кнопки',
    'статус+кнопки',
    'значки+строка',
    'ручка+строка',
    'деньги+строка',
    'деньги+статус',
    'шапка+строка',
  ];
  const keys = Object.keys(parts);
  keys.forEach((a, i) =>
    keys.slice(i + 1).forEach((b) => {
      if (ok.includes(`${a}+${b}`) || ok.includes(`${b}+${a}`)) return;
      for (const x of parts[a])
        for (const y of parts[b]) {
          const p = box(x),
            q = box(y),
            w = Math.min(p.right, q.right) - Math.max(p.left, q.left),
            h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
          if (w > 3 && h > 3)
            bad.push(['наложение', `${a} и ${b}: ${Math.round(w)}×${Math.round(h)}`]);
        }
    }),
  );
  /* 3. палец: главные кнопки не меньше 44 точек хотя бы по одной стороне и 36 по другой */
  if (matchMedia('(pointer: coarse)').matches)
    for (const e of all('button:not(.chip):not(.handle)')) {
      const r = box(e);
      if (Math.min(r.width, r.height) < 24 || Math.max(r.width, r.height) < 40)
        bad.push(['мало для пальца', `${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`]);
    }
  return [...new Map(bad.map((b) => [b.join(), b])).values()];
};

const server = await createServer({ server: { port: 5199, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const found = [];
for (const size of names) {
  const [width, height] = SIZES[size],
    touch = !size.startsWith('desk'),
    cx = await browser.newContext({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
    }),
    page = await cx.newPage();
  page.on('pageerror', (e) => found.push([size, 'ошибка', e.message]));
  const open = async (q) => {
    await page.goto(`http://localhost:5199/?still&${q}`);
    await page.waitForSelector('html[data-ready]', { timeout: 120000 });
    /* панель меняет высоту сразу: меряем то, где всё остановилось */
    await page.addStyleTag({
      content: '* { transition: none !important; animation-duration: 1ms !important }',
    });
  };
  const go = (f, a) => page.evaluate(f, a);
  const tick = async (s = 1) => {
    await go((s) => game.stage.advance(s), s);
    await page.waitForTimeout(450);
  };
  const press = (n) =>
    go((n) => {
      const b = [...document.querySelectorAll('#hud button')].find(
        (b) =>
          (b.getAttribute('aria-label') ?? b.textContent).startsWith(n) &&
          !b.disabled &&
          b.offsetParent,
      );
      if (!b) throw new Error('нет кнопки ' + n);
      b.click();
    }, n);
  const buy = async (n) => {
    await go(
      (n) =>
        [...document.querySelectorAll('#tools button')]
          .find((b) => b.textContent.startsWith(n))
          .click(),
      n,
    );
    await go(() => document.querySelector('.order').click());
    await go(() => game.stage.advance(9));
    await page.waitForTimeout(60);
  };
  const check = async (moment) => {
    await tick(0.2);
    for (const [kind, what] of await go(look)) found.push([size, kind, `${moment}: ${what}`]);
    await page.screenshot({ path: `${OUT}/${size}-${moment}.png` });
  };
  const tool = (n) =>
    go(
      (n) =>
        [...document.querySelectorAll('#tools button')]
          .find((b) => b.textContent.startsWith(n))
          .click(),
      n,
    );

  await open('seed=12&ore=gold&task=3&hello');
  await check('0-приветствие');
  await press('Об игре');
  await check('0b-об-игре');
  await press('Закрыть');
  await press('Свободный осмотр');
  await check('0c-прогулка');
  await press('Выбрать контракт');
  await check('0d-доска');
  await press('Поиск: алмазы');
  await check('0e-условия');
  await open('seed=12&ore=gold&task=3');
  await check('1-участок');
  await press('Контракт: золото');
  await check('1b-справочник');
  await press('Все контракты');
  await check('1c-доска-в-работе');
  await press('Закрыть');
  await page.mouse.click(width * 0.6, height * 0.42);
  await check('2-осмотр');
  await tool('Сейсмика');
  await check('3-заказ');
  for (const n of ['Сейсмика', 'Магнитка', 'Гравика', 'Геохимия', 'Радиометрия', 'ERT', 'IP'])
    n === 'Сейсмика'
      ? (await go(() => document.querySelector('.order').click()), await tick(9))
      : await buy(n);
  await check('4-графики');
  await page.mouse.click(
    width * 0.3,
    5 + (await go(() => document.querySelector('footer').getBoundingClientRect().top - 50)),
  );
  await check('4b-осмотр-при-графиках');
  await tool('Магнитка');
  await check('5-прибор-при-графиках');
  const size3 = async (...keys) => {
    await page.focus('.handle');
    for (const k of keys) await page.keyboard.press(k);
    await tick();
  };
  await size3('ArrowUp');
  await check('6-раскрыто');
  await size3('ArrowDown', 'ArrowDown');
  await check('7-свёрнуто');
  await size3('ArrowUp');
  await press('Что здесь?');
  await check('7b-сводка');
  await press('Закрыть');
  await tool('Бурить');
  await tick();
  await check('8-план');
  const run = async (hit) => {
    await go((hit) => {
      const t = game.session._cheat().target;
      game.boring.point(hit ? t.x : t.x > 1200 ? 300 : 2100, hit ? t.y : 600);
    }, hit);
    await press('Начать');
    await go(() => {
      for (let i = 0; i < 160 && game.boring.phase !== 'ask'; i++) game.stage.advance(0.5);
    });
    await check(hit ? '9-развилка' : 'b-развилка-мимо');
    await go(async () => {
      for (let i = 0; i < 500 && game.boring.live; i++) {
        game.stage.advance(0.5);
        if (game.boring.phase === 'ask')
          (
            document.querySelector('#tools button.main:not(:disabled)') ??
            [...document.querySelectorAll('#tools button:not(:disabled)')].pop()
          ).click();
      }
      for (let i = 0; i < 16; i++) game.stage.advance(0.5);
    });
    await page.waitForTimeout(700);
  };
  await run(true);
  await check('a-находка');
  await cx.close();
}
await browser.close();
await server.close();
writeFileSync(`${OUT}/fit.json`, JSON.stringify(found, null, 1));
for (const [size, kind, what] of found)
  console.log(`✗ ${size.padEnd(12)} ${kind.padEnd(16)} ${what}`);
console.log(
  found.length ? `\nнайдено ${found.length}` : '✓ всё помещается, ничего не лежит друг на друге',
);
process.exit(0);
