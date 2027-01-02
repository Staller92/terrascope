/* нажимается ли всё с первого раза: настоящая мышь, движок Safari (на нём Telegram на Mac и все айфоны).
   npm run press          нужен один раз: npx playwright install webkit
   Каждую кнопку держим 140 мс, как живой человек, и целимся прямо в слово */
import { webkit } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({ server: { port: 5198, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await webkit.launch();
let bad = 0;
const fail = (size, what) => (bad++, console.log(`  ${size}: ${what}`));
for (const [size, width, height] of [
  ['телефон', 393, 728],
  ['окно Telegram на Mac', 420, 700],
  ['компьютер', 1280, 720],
]) {
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  page.on('pageerror', (e) => fail(size, e.message));
  await page.goto('http://localhost:5198/?hello&seed=26&ore=copper&task=1');
  await page.waitForSelector('html[data-ready]', { timeout: 120000 });
  const is = (f) => page.evaluate(f),
    wait = (ms) => page.waitForTimeout(ms);
  const at = async (x, y) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await wait(140);
    await page.mouse.up();
    await wait(260);
  };
  /* нажать один раз и убедиться, что что-то случилось */
  const hit = async (what, where, done) => {
    const r = await where
      .first()
      .boundingBox({ timeout: 6000 })
      .catch(() => null);
    if (!r) return fail(size, `нет на экране: ${what}`);
    await at(r.x + r.width / 2, r.y + r.height / 2);
    for (let i = 0; i < 12 && !(await is(done)); i++) await wait(150);
    if (!(await is(done))) fail(size, `не сработало с первого раза: ${what}`);
  };
  const word = (t) => page.locator('#hud').getByText(t, { exact: true });
  /* дважды по долине и обратно */
  const twice = async () => {
    await page.mouse.dblclick(width * 0.5, 110);
    await wait(400);
  };
  /* первая встреча: приветствие, доска, условия, справочник */
  const gone = () => !document.querySelector('.brief:not([hidden])'),
    terms = () => !!document.querySelector('.brief:not([hidden])'),
    board = () => !!document.querySelector('.board:not([hidden])');
  await hit('Выбрать контракт', page.locator('.hello .go'), board);
  await hit('строка доски', word('Поиск: медь'), terms);
  await hit(
    'Полевой справочник',
    word('Полевой справочник'),
    () => document.querySelector('.guide').open,
  );
  await hit('Все контракты', word('Все контракты'), board);
  await hit('строка доски второй раз', word('Поиск: медь'), terms);
  await hit('Принять контракт', word('Принять контракт'), gone);
  await wait(900);
  await hit('контракт в шапке', page.locator('#hud .task'), terms);
  await hit('К работе', page.locator('.brief .go'), gone);
  await twice();
  if (!(await is(() => document.querySelector('#hud').classList.contains('stroll'))))
    fail(size, 'двойное нажатие не открыло прогулку');
  else
    await hit(
      'К работе',
      page.locator('.walk button'),
      () => !document.querySelector('#hud').classList.contains('stroll'),
    );
  await at(width * 0.55, height * 0.45);
  /* карточка находки стоит на кнопках: сначала закрываем её */
  if (await page.locator('.look:not([hidden]) .x').isVisible())
    await hit(
      'закрыть карточку',
      page.locator('.look .x'),
      () => !document.querySelector('.look:not([hidden])'),
    );
  const n = () => page.evaluate(() => game.session.readings.length);
  for (const t of ['Магнитка', 'Сейсмика']) {
    const was = await n();
    await hit(
      t,
      page.locator('#tools').getByText(t, { exact: true }),
      () => !!document.querySelector('#tools [aria-pressed="true"]'),
    );
    await hit(
      `${t}: Измерить`,
      word('Измерить'),
      was ? () => game.session.readings.length === 2 : () => game.session.readings.length === 1,
    );
    await wait(3500);
  }
  await hit(
    'Что здесь?',
    page.locator('.bar .ask'),
    () => !!document.querySelector('.digest:not([hidden])'),
  );
  await hit(
    'закрыть «Что здесь?»',
    page.locator('.digest .x'),
    () => !document.querySelector('.digest:not([hidden])'),
  );
  await hit(
    'Бурить',
    page.locator('#tools').getByText('Бурить', { exact: true }),
    () => document.querySelector('#hud').dataset.mode === 'drill',
  );
  await at(width * 0.55, height * 0.42);
  await hit('Начать бурение', page.locator('#tools button.main'), () => game.session.money < 5000);
  await page.close();
}
console.log(bad ? `не нажимается: ${bad}` : 'всё нажимается с первого раза');
await browser.close();
await server.close();
process.exit(bad ? 1 : 0);
