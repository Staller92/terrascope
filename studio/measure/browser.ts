/* проверка в настоящем браузере: сценарии, снимки, скорость, собранная игра.
   node studio/measure/browser.ts <задание.json>  → пишет ответ в job.out/browser.json */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { preview } from 'vite';
import {
  createDriver,
  drill,
  launch,
  look,
  order,
  plan,
  press,
  run,
  serve,
  survey,
  target,
} from './drive.ts';
import { SCENARIOS, type Outcome } from './scenarios.ts';
import { SCENES, SIZES, type Scene } from './scenes.ts';

export interface Job {
  root: string;
  out: string;
  cache: string;
  /* карты: зерно и руда. Первая снимается целиком, остальные только главными кадрами */
  maps: { seed: number; ore: string; control: boolean }[];
  /* быстрая проверка: меньше кадров и сценариев */
  quick: boolean;
  /* только эти сценарии и кадры: проверить одну вещь руками */
  only?: string[];
  dist: boolean;
}
export interface Shot {
  id: string;
  scene: string;
  name: string;
  shows: string[];
  file: string;
  control: boolean;
  /* что написано на экране: новичок читает это, а не документы */
  text: string;
}
export interface Speed {
  fps: number;
  frame95: number;
  loadMs: number;
  calls: number;
  triangles: number;
  textures: number;
  heapMb: number;
  /* рисует процессор, а не видеокарта: кадры в секунду ничего не говорят об игре */
  software: boolean;
}
export interface BrowserResult {
  scenarios: Outcome[];
  shots: Shot[];
  speed: Speed | null;
  faults: string[];
}
const QUICK = ['start', 'seed', 'methods', 'hit', 'phone', 'honest'];
const QUICK_SCENES = ['valley', 'panel', 'found', 'phone'];

const pose = async (p: Page, s: Scene) => {
  const q = s.do ?? {},
    t = await target(p);
  if (q.place !== undefined) {
    /* −1 к горам, 1 к озеру: какая сторона чья, видно по высоте земли */
    const x = await p.evaluate((side) => {
      const { session: g } = (window as any).game,
        hill = g.ground(g.W * 0.08) < g.ground(g.W * 0.92) ? 0.1 : 0.9;
      return g.W * (side < 0 ? hill : 1 - hill);
    }, q.place);
    await look(p, x);
  }
  if (q.zoom)
    await p.evaluate(
      ([k, y]) => {
        const { stage } = (window as any).game;
        stage.zoom(k, innerWidth / 2, innerHeight * y);
        stage.advance(2);
      },
      q.zoom as [number, number],
    );
  /* съёмки ставим рядом с рудой, но не над ней: иначе кадр сам был бы подсказкой */
  const x = Math.min(t.w - 500, Math.max(500, t.x + 220));
  for (const r of q.read ?? []) {
    await press(p, r);
    await look(p, x);
    const at = await p.evaluate((x) => {
      const { stage, session } = (window as any).game;
      return stage.toScreen(x, session.ground(x) + 40);
    }, x);
    await p.mouse.click(at.x, at.y);
    await run(p, 0.1, true);
    await order(p);
    await run(p, 0.2);
  }
  if (q.pick) {
    await press(p, q.pick);
    const [w, h] = SIZES[s.size];
    await p.mouse.move(w * 0.5, h * 0.35);
    await run(p, 0.5);
  }
  if (q.plan) await plan(p, x, q.plan, 25);
  if (q.drill) {
    await p.evaluate(() => ((window as any).game.session.money = 20000));
    await plan(p, t.x, t.y);
    await drill(p, 120, q.drill === 'end' ? Infinity : q.drill);
    if (q.drill === 'end') await run(p, 6, true);
  }
};
const main = async (job: Job) => {
  mkdirSync(join(job.out, 'shots'), { recursive: true });
  const faults: string[] = [],
    { url, server } = await serve(job.root, job.cache),
    browser = await launch(),
    d = createDriver(browser, url, faults),
    out: BrowserResult = { scenarios: [], shots: [], speed: null, faults };
  const save = () => writeFileSync(join(job.out, 'browser.json'), JSON.stringify(out, null, 1));

  for (const s of SCENARIOS.filter((s) =>
    job.only ? job.only.includes(s.id) : !job.quick || QUICK.includes(s.id),
  )) {
    const was = faults.length;
    let r: Outcome;
    try {
      r = { id: s.id, name: s.name, ok: true, note: await s.run(d) };
    } catch (e: any) {
      r = {
        id: s.id,
        name: s.name,
        ok: false,
        note: String(e.message).split('\n')[0].slice(0, 220),
      };
    }
    if (faults.length > was) r = { ...r, ok: false, note: `ошибка на странице: ${faults[was]}` };
    out.scenarios.push(r);
    for (const c of browser.contexts()) await c.close();
    save();
  }
  for (const [i, m] of job.maps.entries())
    for (const s of SCENES.filter((s) =>
      job.only
        ? !i && job.only.includes(s.id)
        : i === 0
          ? !job.quick || QUICK_SCENES.includes(s.id)
          : s.everywhere && (!job.quick || s.id === 'valley'),
    )) {
      const id = `${s.id}-${m.seed}`;
      try {
        const p = await d.open(
          `still${s.at ? `&at=${s.at}` : ''}&seed=${m.seed}&ore=${m.ore}&task=2`,
          SIZES[s.size],
        );
        await pose(p, s);
        await p.evaluate(() => (window as any).game.stage.render());
        await p.waitForTimeout(150);
        await p.screenshot({ path: join(job.out, 'shots', `${id}.png`) });
        await p.screenshot({
          path: join(job.out, 'shots', `${id}.jpg`),
          type: 'jpeg',
          quality: 84,
        });
        out.shots.push({
          id,
          scene: s.id,
          name: s.name,
          shows: s.shows,
          file: `shots/${id}`,
          control: m.control,
          text: (await p.evaluate(() => document.body.innerText))
            .replace(/\n{2,}/g, '\n')
            .slice(0, 900),
        });
      } catch (e: any) {
        out.scenarios.push({
          id: `shot-${id}`,
          name: `Кадр «${s.name}»`,
          ok: false,
          note: String(e.message).split('\n')[0].slice(0, 200),
        });
      }
      for (const c of browser.contexts()) await c.close();
      save();
    }
  /* скорость: живая сцена после трёх съёмок, три секунды */
  {
    const t0 = Date.now(),
      p = await d.open('seed=12&ore=copper&task=2', SIZES.wide),
      loadMs = Date.now() - t0;
    for (const m of ['IP', 'Сейсмика']) await survey(p, m, 2000);
    const s = await p.evaluate(
      () =>
        new Promise<any>((done) => {
          const gaps: number[] = [];
          let last = performance.now();
          const t0 = last,
            f = () => {
              const t = performance.now();
              gaps.push(t - last);
              last = t;
              if (t - t0 < 3000) return requestAnimationFrame(f);
              gaps.sort((a, b) => a - b);
              const g = (window as any).game,
                gl = document.createElement('canvas').getContext('webgl2'),
                tell = gl?.getExtension('WEBGL_debug_renderer_info'),
                card = String(tell && gl ? gl.getParameter(tell.UNMASKED_RENDERER_WEBGL) : '');
              done({
                software: /swiftshader|llvmpipe|software/i.test(card),
                fps: Math.round((gaps.length / (t - t0)) * 10000) / 10,
                frame95: Math.round(gaps[Math.floor(gaps.length * 0.95)] * 10) / 10,
                heapMb: Math.round(((performance as any).memory?.usedJSHeapSize ?? 0) / 1e5) / 10,
                ...(g.stage.stats?.() ?? { calls: 0, triangles: 0, textures: 0 }),
              });
            };
          requestAnimationFrame(f);
        }),
    );
    out.speed = { ...s, loadMs };
    await p.context().close();
    save();
  }
  await server.close();
  /* собранная игра: открывается, не шумит и не держит дверь для проверяющих */
  if (job.dist) {
    const s = await preview({
      root: job.root,
      configFile: false,
      base: './',
      logLevel: 'error',
      preview: { port: 5900 + Math.floor(Math.random() * 90), host: '127.0.0.1' },
    });
    let r: Outcome = {
      id: 'built',
      name: 'Собранная игра',
      ok: true,
      note: 'открывается, проверочной двери нет',
    };
    const was = faults.length;
    try {
      const p = await createDriver(browser, s.resolvedUrls!.local[0], faults).open(
        'seed=12&ore=copper',
        SIZES.wide,
      );
      if (await p.evaluate(() => 'game' in window))
        r = { ...r, ok: false, note: 'в собранной игре осталась проверочная дверь к недрам' };
      await p.waitForTimeout(500);
    } catch (e: any) {
      r = { ...r, ok: false, note: String(e.message).split('\n')[0].slice(0, 200) };
    }
    if (faults.length > was) r = { ...r, ok: false, note: `ошибка: ${faults[was]}` };
    out.scenarios.push(r);
    await s.close();
  }
  await browser.close();
  save();
};
main(JSON.parse(readFileSync(process.argv[2], 'utf8'))).then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(2);
  },
);
