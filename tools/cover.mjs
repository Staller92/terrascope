/* заставка: та же долина, что встретит игрока, снятая в самой игре. Поменялся пейзаж: npm run cover */
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';

const server = await createServer({ server: { port: 5197, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
mkdirSync('public/cover', { recursive: true });
for (const [name, width, height, scale] of [
  ['tall', 430, 900, 2],
  ['wide', 1280, 760, 1.25],
]) {
  const page = await (
    await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale })
  ).newPage();
  /* участок без примет: на заставке только природа */
  await page.goto('http://localhost:5197/?still&hello&seed=12&ore=copper&task=1');
  await page.waitForSelector('html[data-ready]', { timeout: 120000 });
  await page.addStyleTag({ content: '#hud, #wait { display: none !important }' });
  await page.evaluate(() => game.stage.advance(1));
  await page.waitForTimeout(1200);
  const png = (await page.screenshot()).toString('base64');
  const webp = await page.evaluate(async (src) => {
    const i = new Image();
    i.src = `data:image/png;base64,${src}`;
    await i.decode();
    const c = document.createElement('canvas');
    c.width = i.width;
    c.height = i.height;
    c.getContext('2d').drawImage(i, 0, 0);
    return c.toDataURL('image/webp', 0.72).split(',')[1];
  }, png);
  writeFileSync(`public/cover/${name}.webp`, Buffer.from(webp, 'base64'));
  console.log(name, Math.round((webp.length * 0.75) / 1024), 'КБ');
}
await browser.close();
await server.close();
process.exit(0);
