/* снимки экранов и сравнение с утверждёнными.
   npm run shots                 снять и сравнить
   npm run shots -- approve      сделать нынешние снимки образцом (только по слову автора) */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { createServer } from 'vite';

/* что снимаем: имя, адрес, размер, что нажать */
const SCENES = [
  { id: 'start', url: '?still&seed=12&ore=copper' },
  {
    id: 'readings',
    url: '?still&seed=12&ore=copper',
    tools: ['Гравика', 'ERT', 'IP', 'Сейсмика'],
  },
  { id: 'found', url: '?still&seed=12&ore=copper', drill: true },
  { id: 'work-mag', url: '?still&at=0.52&seed=12&ore=iron', tools: ['Магнитка'] },
  { id: 'work-ert', url: '?still&at=0.6&seed=12&ore=copper&task=2', tools: ['ERT'] },
  { id: 'work-seismic', url: '?still&at=0.45&seed=12&ore=copper&task=2', tools: ['Сейсмика'] },
  { id: 'hazards', url: '?still&seed=21&ore=uranium&task=3', drill: true },
];
/* браузер из окружения Claude, если Playwright своего не нашёл */
const spare = '/opt/pw-browsers/chromium';
const SIZES = { wide: [1440, 900], phone: [390, 844] };
const approve = process.argv.includes('approve');
mkdirSync('shots/current', { recursive: true });
mkdirSync('shots/approved', { recursive: true });

const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ??
    (existsSync(chromium.executablePath()) || !existsSync(spare) ? undefined : spare),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
let bad = 0;
for (const [size, [width, height]] of Object.entries(SIZES))
  for (const scene of SCENES) {
    /* у каждого снимка свой чистый журнал: иначе звание и счёт в карточке итога зависят от прежних сцен */
    const ctx = await browser.newContext({ viewport: { width, height } }),
      page = await ctx.newPage();
    page.on('pageerror', (e) => {
      bad++;
      console.log('✗ ошибка на странице:', e.message);
    });
    await page.goto(`http://localhost:5199/${scene.url}`);
    await page.waitForSelector('html[data-ready]');
    for (const name of scene.tools ?? []) {
      await page
        .locator('#tools')
        .getByRole('button', { name: new RegExp(`^${name}`) })
        .click();
      await page.mouse.click(width / 2, height * 0.3);
      await page.locator('.order:not(:disabled)').click();
    }
    if (scene.drill) {
      /* бурим точно в руду: место знает только тестовая лазейка в режиме разработки */
      const at = await page.evaluate(() => {
        const t = game.session._cheat().target;
        game.stage.look(t.x);
        game.stage.render();
        const a = game.stage.toWorld(0, 0),
          b = game.stage.toWorld(innerWidth, innerHeight);
        return [
          ((t.x - a.x) / (b.x - a.x)) * innerWidth,
          ((t.y - a.y) / (b.y - a.y)) * innerHeight,
        ];
      });
      await page.getByRole('button', { name: 'Бурить' }).click();
      await page.mouse.click(...at);
      await page.getByRole('button', { name: 'Начать' }).click();
      /* у каждой развилки берём первый ответ, пока не найдём */
      await page.evaluate(() => {
        for (let n = 0; n < 90 && game.boring.live; n++) {
          game.stage.advance(0.5);
          if (game.boring.phase === 'ask')
            document.querySelector('#tools button.main:not(:disabled)')?.click();
        }
      });
      await page
        .getByRole('button', { name: /Новый участок|Следующий контракт|Свободная разведка/ })
        .waitFor({ timeout: 60000 });
    }
    await page.waitForTimeout(300);
    /* карточки всплывают плавно: снимаем, когда всё встало, иначе снимок зависит от доли секунды */
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {})),
      ),
    );
    if (scene.drill) {
      await page.locator('.verdict:not([hidden])').waitFor({ timeout: 20000 });
      await page.waitForTimeout(700);
    }
    const name = `${scene.id}-${size}.png`,
      now = `shots/current/${name}`,
      ref = `shots/approved/${name}`;
    await page.screenshot({ path: now });
    await ctx.close();
    if (approve) {
      copyFileSync(now, ref);
      console.log('образец обновлён:', name);
    } else if (!existsSync(ref)) console.log('· снято, образца ещё нет:', now);
    else {
      const a = PNG.sync.read(readFileSync(ref)),
        b = PNG.sync.read(readFileSync(now)),
        diff = new PNG({ width: a.width, height: a.height });
      const share =
        a.width === b.width && a.height === b.height
          ? pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.12 }) /
            (a.width * a.height)
          : 1;
      if (share > 0.002) {
        bad++;
        writeFileSync(`shots/current/diff-${name}`, PNG.sync.write(diff));
        console.log(
          `✗ ${name}: отличается ${(share * 100).toFixed(1)} % картинки, см. shots/current/diff-${name}`,
        );
      } else console.log('✓', name);
    }
  }
await browser.close();
await server.close();
process.exit(bad ? 1 : 0);
