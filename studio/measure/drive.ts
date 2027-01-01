/* руки проверяющего: открывает игру, нажимает кнопки, ведёт скважину. Время в игре перематывает */
import { existsSync } from 'node:fs';
import { createServer, type ViteDevServer } from 'vite';
import { chromium, type Browser, type Page } from 'playwright';

const spare = '/opt/pw-browsers/chromium';
export const launch = () =>
  chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ??
      (existsSync(chromium.executablePath()) || !existsSync(spare) ? undefined : spare),
    args:
      process.platform === 'darwin'
        ? ['--use-angle=metal', '--ignore-gpu-blocklist']
        : ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
export const serve = async (
  root: string,
  cache: string,
): Promise<{ url: string; server: ViteDevServer }> => {
  const server = await createServer({
    root,
    configFile: false,
    base: './',
    cacheDir: cache,
    logLevel: 'error',
    server: {
      port: 5200 + Math.floor(Math.random() * 600),
      host: '127.0.0.1',
      watch: null,
      hmr: false,
    },
  });
  await server.listen();
  return { url: server.resolvedUrls!.local[0], server };
};
const slow = 90_000;
export const createDriver = (browser: Browser, url: string, faults: string[]) => ({
  async open(query: string, [width, height]: readonly [number, number], touch = false) {
    const cx = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
      }),
      page = await cx.newPage();
    page.setDefaultTimeout(slow);
    page.on('pageerror', (e) => faults.push(`${query}: ${e.message.slice(0, 200)}`));
    page.on(
      'console',
      (m) => m.type() === 'error' && faults.push(`${query}: ${m.text().slice(0, 200)}`),
    );
    await page.goto(`${url}?${query}`);
    await page.waitForSelector('html[data-ready]', { timeout: slow });
    return page;
  },
});
export type Driver = ReturnType<typeof createDriver>;

export const press = (page: Page, name: string) =>
  page
    .locator('#tools')
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .first()
    .click({ timeout: 20_000 });
/* перемотать. Без показа: без видеокарты каждый кадр стоит полсекунды */
export const run = (page: Page, seconds: number, show = false) =>
  page.evaluate(([s, v]) => (window as any).game.stage.advance(s, v), [seconds, show] as [
    number,
    boolean,
  ]);
/* где на экране эта точка карты. depth: единицы карты под землёй */
export const spot = (page: Page, x: number, depth: number) =>
  page.evaluate(
    ([x, d]) => {
      const { stage, session } = (window as any).game;
      return stage.toScreen(x, session.ground(x) + d);
    },
    [x, depth],
  );
export const target = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).game,
      t = g.session._cheat().target;
    return { x: t.x, depth: t.y - g.session.ground(t.x), y: t.y, w: g.session.W, d: g.session.D };
  });
export const look = async (page: Page, x: number) => {
  await page.evaluate((x) => {
    const { stage } = (window as any).game;
    stage.look(x);
    stage.advance(2, false);
  }, x);
};
export const facts = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).game,
      s = g.session;
    return {
      money: s.money,
      state: s.state,
      readings: s.readings.map((o: any) => o.id),
      holes: s.holes.length,
      found: s.found,
      phase: g.boring.phase,
      say: document.querySelector('.say')?.textContent ?? '',
      center: g.stage.center(),
      span: g.stage.span(),
    };
  });
/* нажать «Измерить» у прицела: только она и тратит деньги */
export const order = (page: Page) =>
  page.locator('.order:not(:disabled)').click({ timeout: 20_000 });
/* купить съёмку в точке карты и дождаться конца сцены */
export const survey = async (page: Page, name: string, x: number) => {
  await look(page, x);
  await press(page, name);
  const p = await spot(page, x, 40);
  await page.mouse.click(p.x, p.y);
  await run(page, 0.1, true);
  await order(page);
  await page.evaluate(() => {
    const { stage, show } = (window as any).game;
    for (let i = 0; i < 24 && show.working(); i++) stage.advance(0.5, false);
  });
  await run(page, 0.2, true);
};
/* поставить план: сверху вниз в точку, при желании с изгибом */
export const plan = async (page: Page, x: number, y: number, bend = 0) => {
  await look(page, x);
  await press(page, 'Бурить');
  await run(page, 0.4);
  await page.evaluate(([x, y]) => (window as any).game.boring.point(x, y), [x, y]);
  await run(page, 0.3);
  if (bend) {
    const g = await page.locator('.grip.mid').first().boundingBox();
    if (!g) return false;
    const cx = g.x + g.width / 2,
      cy = g.y + g.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + bend / 2, cy, { steps: 3 });
    await page.mouse.move(cx + bend, cy, { steps: 3 });
    await page.mouse.up();
    await run(page, 0.3);
  }
  return true;
};
/* бурить, пока не кончится скважина или время. На развилке жмём главную кнопку */
export const drill = async (page: Page, seconds = 120, stopAt = Infinity) => {
  await press(page, 'Начать');
  for (let t = 0; t < seconds;) {
    /* крутим время внутри страницы, пока не понадобится кнопка */
    const [phase, spent] = await page.evaluate(
      ([left]) => {
        const g = (window as any).game;
        let n = 0;
        do {
          g.stage.advance(0.5, false);
          n += 0.5;
        } while (n < left && g.boring.phase === 'run');
        return [g.boring.phase as string, n];
      },
      [Math.min(6, stopAt - t, seconds - t)],
    );
    t += Math.max(0.5, spent);
    if (phase === 'off') return true;
    if (t >= stopAt && phase !== 'scene') return true;
    if (phase === 'ask')
      await page.evaluate(() =>
        (
          document.querySelector<HTMLElement>('#tools button.main:not(:disabled)') ??
          document.querySelector<HTMLElement>('#tools button:not(:disabled)')
        )?.click(),
      );
  }
  return false;
};
