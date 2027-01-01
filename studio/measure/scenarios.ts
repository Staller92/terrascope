/* сценарии: что игрок обязан уметь в любой версии. Каждый проверяет программа, без моделей */
import type { Page } from 'playwright';
import {
  drill,
  facts,
  look,
  order,
  plan,
  press,
  run,
  survey,
  target,
  type Driver,
} from './drive.ts';
import { SIZES } from './scenes.ts';

export interface Outcome {
  id: string;
  name: string;
  ok: boolean;
  note: string;
}
const METHODS = ['Магнитка', 'Гравика', 'Геохимия', 'Радиометрия', 'ERT', 'IP', 'Сейсмика'];
const must = (ok: unknown, text: string) => {
  if (!ok) throw new Error(text);
};
const secret = (page: Page) =>
  page.evaluate(() => {
    const w = (window as any).game.session._cheat();
    return JSON.stringify([w.target.x, w.target.y, w.bodies.length, w.faults, w.flat(3, 1234)]);
  });
/* запись игрока из первой версии с журналом: новые версии обязаны её читать */
const OLD = JSON.stringify({ xp: 21, wins: 5, tasks: 8, relics: { tooth: 2 } });

type Test = { id: string; name: string; run: (d: Driver) => Promise<string> };
/* время стоит и перематывается по команде: так сценарий идёт одинаково быстро на любой машине */
const Q = 'still&seed=12&ore=copper&task=2',
  LIVE = 'seed=12&ore=copper&task=2',
  /* для правил картинка поменьше: быстрее без видеокарты */
  DESK = [1100, 700] as const;
export const SCENARIOS: Test[] = [
  {
    id: 'start',
    name: 'Новая задача',
    async run(d) {
      const p = await d.open(Q, DESK),
        f = await facts(p),
        head = p.locator('#hud .task'),
        card = p.locator('.brief');
      must(/Найди/.test(await head.innerText()), 'в шапке нет контракта, который в работе');
      must(!(await card.isVisible()), 'условия открылись сами');
      await head.click();
      const terms = await card.innerText();
      must(/Найди/.test(terms) && /\$/.test(terms), `в условиях нет цели или бюджета: ${terms}`);
      must(
        await card.locator('.guide').evaluate((e) => (e as HTMLDetailsElement).open),
        'у контракта в работе справочник свёрнут',
      );
      await card.locator('.go').click();
      must(
        f.money > 0 && f.state === 'play' && !f.readings.length,
        'задача началась не с чистого листа',
      );
      for (const m of [...METHODS, 'Бурить'])
        must(
          await p
            .locator('#tools')
            .getByRole('button', { name: new RegExp(`^${m}`) })
            .count(),
          `нет кнопки ${m}`,
        );
      await press(p, 'Бурить');
      await p.context().close();
      return `деньги $${f.money}, восемь кнопок на месте`;
    },
  },
  {
    id: 'hello',
    name: 'Доска: выбрал сам, сменил с подтверждением, вернулся в ту же экспедицию',
    async run(d) {
      const p = await d.open('', DESK),
        hello = p.locator('.hello'),
        board = p.locator('.board'),
        card = p.locator('.brief'),
        now = () =>
          p.evaluate(() => {
            const s = (window as any).game.session;
            return JSON.stringify([s.mineral, s.seed, s.money, s.readings.length]);
          });
      must(await hello.isVisible(), 'новичка никто не встретил');
      must(!(await board.isVisible()) && !(await card.isVisible()), 'что-то открылось само');
      await hello.getByText('Выбрать контракт').click();
      must((await board.locator('.row').count()) === 6, 'на доске не шесть контрактов');
      must(
        /железо/.test(await board.locator('.best').innerText()),
        'новичку не посоветовали железо',
      );
      await board.locator('.row', { hasText: 'нефть' }).click();
      await card.locator('.go').click();
      must(!(await board.isVisible()) && !(await card.isVisible()), 'доска не закрылась');
      must(/^\["oil"/.test(await now()), `выбрал нефть, а досталось ${await now()}`);
      await p.evaluate(() => (window as any).game.session.measure('cur', 1500));
      const was = await now();
      await p.locator('#hud .task').click();
      await card.getByText('Все контракты').click();
      await board.locator('.row', { hasText: 'золото' }).click();
      await card.locator('.go').click();
      must((await now()) === was, 'участок сменился без подтверждения');
      await card.getByText('Остаться на участке').click();
      must((await now()) === was, 'остался, а участок другой');
      await p.reload();
      await p.waitForSelector('html[data-ready]', { timeout: 120000 });
      must((await now()) === was, `экспедиция не продолжилась: ${was} и ${await now()}`);
      must(!(await hello.isVisible()) && !(await board.isVisible()), 'вернувшегося задержали');
      return 'выбор, подтверждение и возвращение на месте';
    },
  },
  {
    id: 'moved',
    name: 'Старые сохранения переходят на доску',
    async run(d) {
      const p = await d.open('', DESK);
      const load = async (journal: object, camp: object | null) => {
        await p.evaluate(
          ([j, c]) => {
            localStorage.setItem('terrascope.journal', j!);
            if (c) localStorage.setItem('terrascope.camp', c);
            else localStorage.removeItem('terrascope.camp');
          },
          [JSON.stringify(journal), camp && JSON.stringify(camp)],
        );
        /* уходя, страница дописывает свою экспедицию: открываем чистую вкладку того же сайта */
        await p.goto('about:blank');
      };
      const url = p.url(),
        board = p.locator('.board'),
        open = async () => {
          await p.goto(url);
          await p.waitForSelector('html[data-ready]', { timeout: 120000 });
        },
        old = { xp: 21, wins: 5, tasks: 8, relics: { tooth: 2 }, streak: 0, cash: 9100 };
      /* прошёл три по порядку, экспедиции нет */
      await load({ ...old, stage: 3 }, null);
      await open();
      await p.locator('.hello .go').click();
      must((await board.locator('.done').count()) === 3, 'три пройденных контракта не отмечены');
      must(/3 \/ 6/.test(await board.innerText()), 'счёт на доске не сошёлся');
      must(/9\s100/.test(await board.innerText()), 'счёт экспедиции потерялся');
      /* был посреди четвёртого: сразу к нему */
      const money = 6000;
      await load(
        { ...old, stage: 3 },
        { rules: 1, seed: 77, ore: 'gold', stage: 3, streak: 0, begun: true, deeds: [], money },
      );
      await open();
      const now = await p.evaluate(() => {
        const s = (window as any).game.session;
        return `${s.mineral} ${s.seed} ${s.money}`;
      });
      must(now === `gold 77 ${money}`, `начатый контракт не продолжился: ${now}`);
      /* закрыл сезон: на доске появляется свободная разведка */
      await load({ ...old, stage: 9 }, null);
      await open();
      await p.locator('.hello .go').click();
      must((await board.locator('.done').count()) === 6, 'сезон не отмечен целиком');
      must(
        /Свободная разведка/.test(await board.locator('.row').first().innerText()),
        'нет свободной разведки',
      );
      await board.locator('.row').first().click();
      await p.locator('.brief .go').click();
      must(!(await board.isVisible()), 'свободная разведка не началась');
      return 'три по порядку, начатый четвёртый и закрытый сезон';
    },
  },
  {
    id: 'seed',
    name: 'Одно зерно, одна карта',
    async run(d) {
      const say: string[] = [];
      for (const q of [Q, Q, 'still&seed=13&ore=copper&task=2']) {
        const p = await d.open(q, DESK);
        say.push(await secret(p));
        await p.context().close();
      }
      must(say[0] === say[1], 'карта с тем же зерном получилась другой');
      must(say[0] !== say[2], 'разные зёрна дают одну карту');
      return 'повтор совпал, другое зерно отличается';
    },
  },
  {
    id: 'live',
    name: 'Живая игра без перемотки',
    async run(d) {
      const p = await d.open(LIVE, DESK);
      await press(p, 'IP');
      await p.mouse.click(360, 300);
      await order(p);
      await p.waitForFunction(
        () => {
          const g = (window as any).game;
          return g.session.readings.length === 1 && !g.show.working();
        },
        null,
        { timeout: 80_000 },
      );
      await p.context().close();
      return 'съёмка прошла в настоящем времени';
    },
  },
  {
    id: 'camera',
    name: 'Камера: вбок и ближе',
    async run(d) {
      const p = await d.open(Q, DESK);
      /* весь участок помещается на экран: двигать есть что только вблизи */
      await p.mouse.move(700, 300);
      await p.mouse.wheel(0, -400);
      await run(p, 1.5);
      const a = await facts(p);
      await p.mouse.move(900, 300);
      await p.mouse.down();
      await p.mouse.move(500, 300, { steps: 5 });
      await p.mouse.up();
      await run(p, 1.5);
      const b = await facts(p);
      must(Math.abs(b.center - a.center) > 50, 'протяжка не двигает карту');
      must(!b.readings.length, 'протяжка купила съёмку');
      await p.mouse.wheel(0, -600);
      await run(p, 1.5);
      const c = await facts(p);
      must(c.span < b.span * 0.9, 'колесо не приближает');
      await p.mouse.wheel(0, 3000);
      await run(p, 1.5);
      must((await facts(p)).span > c.span, 'колесо не отдаляет');
      await p.context().close();
      return `сдвиг ${Math.round(Math.abs(b.center - a.center))}, приближение в ${(b.span / c.span).toFixed(1)} раза`;
    },
  },
  {
    id: 'aim',
    name: 'Выбор места ничего не тратит',
    async run(d) {
      const p = await d.open(Q, DESK),
        a = await facts(p);
      await press(p, 'ERT');
      await p.mouse.move(500, 300);
      await run(p, 0.5);
      await p.mouse.move(800, 320);
      await run(p, 0.5);
      await p.mouse.dblclick(620, 330);
      await p.mouse.dblclick(760, 280);
      await run(p, 0.5, true);
      const b = await facts(p);
      must(a.money === b.money && !b.readings.length, 'наведение стоило денег');
      await p.context().close();
      return 'наведение и нажатия на землю бесплатны';
    },
  },
  {
    id: 'double',
    name: 'Двойное нажатие покупает одну съёмку',
    async run(d) {
      const p = await d.open(LIVE, DESK),
        a = await facts(p);
      await press(p, 'Магнитка');
      await p.mouse.click(360, 300);
      await p.locator('.order:not(:disabled)').dblclick();
      await p.waitForTimeout(700);
      const b = await facts(p);
      must(b.readings.length === 1, `съёмок ${b.readings.length} вместо одной`);
      must(a.money - b.money === 100, `списано ${a.money - b.money} вместо 100`);
      await p.context().close();
      return 'одна съёмка, одна оплата';
    },
  },
  {
    id: 'modes',
    name: 'После замера снова осмотр, график бесплатный',
    async run(d) {
      const p = await d.open(Q, DESK);
      await survey(p, 'Магнитка', 1200);
      const mode = () =>
        p.evaluate(() => document.querySelector<HTMLElement>('#hud')!.dataset.mode);
      must((await mode()) === 'look', `после замера режим ${await mode()}`);
      const a = await facts(p),
        g = (await p.locator('#graph').boundingBox())!;
      for (const k of [0.2, 0.5, 0.8])
        await p.mouse.dblclick(g.x + g.width * k, g.y + g.height / 2);
      await p.mouse.click(500, 330);
      await run(p, 0.5, true);
      const b = await facts(p);
      must(a.money === b.money && b.readings.length === 1, 'нажатие на график стоило денег');
      must(await p.locator('.look:not([hidden])').count(), 'осмотр породы не открылся');
      await press(p, 'Гравика');
      must((await mode()) === 'survey', 'прибор выбран, а режим не разведка');
      must(!(await p.locator('.look:not([hidden])').count()), 'карточка мешает выбрать место');
      await p.keyboard.press('Escape');
      must((await mode()) === 'look', 'Escape не возвращает к осмотру');
      await p.context().close();
      return 'осмотр, разведка и обратно, списаний нет';
    },
  },
  {
    id: 'panel',
    name: 'Три высоты графиков, при плане скважины они остаются',
    async run(d) {
      const p = await d.open(Q, DESK),
        t = await target(p);
      for (const m of ['Магнитка', 'Геохимия', 'IP']) await survey(p, m, 1200);
      const tall = () =>
          p.evaluate(() => parseInt(document.querySelector<HTMLElement>('.panel')!.style.height)),
        /* панель едет плавно: спрашиваем, куда она едет */
        press3 = async (key: string) => {
          await p.focus('.handle');
          await p.keyboard.press(key);
          return tall();
        };
      const mid = await tall(),
        most = await press3('ArrowUp'),
        back = await press3('ArrowDown'),
        least = await press3('ArrowDown');
      must(most > mid + 40 && back === mid && least < mid - 40, `высоты ${least}, ${mid}, ${most}`);
      await press3('ArrowUp');
      await plan(p, t.x, t.y);
      const names = await p.locator('.bar .chip').allInnerTexts();
      for (const m of ['Магнитка', 'Геохимия', 'IP'])
        must(
          names.some((n) => n.startsWith(m)),
          `при плане пропал график: ${m}`,
        );
      await p.context().close();
      return `высоты ${least}, ${mid}, ${most}, при плане все графики на месте`;
    },
  },
  {
    id: 'together',
    name: 'Потянул цель скважины, и вертикаль на графиках едет с ней',
    async run(d) {
      const p = await d.open(Q, DESK);
      await survey(p, 'Магнитка', 1200);
      await press(p, 'Бурить');
      await p.mouse.click(440, 250);
      await run(p, 0.5, true);
      const value = () => p.locator('.bar .chip em').first().innerText(),
        before = await value(),
        grip = (await p.locator('.grip.aim').last().boundingBox())!;
      await p.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
      await p.mouse.down();
      await p.mouse.move(700, 260, { steps: 6 });
      await run(p, 0.3, true);
      const at = (await p.locator('.grip.aim').last().boundingBox())!,
        after = await value();
      await p.mouse.up();
      must(Math.abs(at.x + at.width / 2 - 700) < 8, 'цель не поехала за мышью');
      must(before !== after, `подпись магнитки не изменилась: ${before}`);
      await p.context().close();
      return `магнитка под целью: «${before}» → «${after}»`;
    },
  },
  {
    id: 'methods',
    name: 'Семь приборов и деньги',
    async run(d) {
      const p = await d.open(Q, DESK),
        t = await target(p);
      let left = (await facts(p)).money;
      for (const [i, m] of METHODS.entries()) {
        const price = +(
          await p
            .locator('#tools')
            .getByRole('button', { name: new RegExp(`^${m}`) })
            .first()
            .innerText()
        ).replace(/\D/g, '');
        await survey(p, m, Math.min(t.w - 700, 700 + i * 380));
        const f = await facts(p);
        must(f.readings.length === i + 1, `${m}: нет ответа`);
        must(f.money === left - price, `${m}: списано ${left - f.money} вместо ${price}`);
        left = f.money;
      }
      await p.context().close();
      return `семь ответов, осталось $${left}`;
    },
  },
  {
    id: 'layers',
    name: 'Слои на одной панели',
    async run(d) {
      const p = await d.open(Q, DESK);
      for (const m of ['Магнитка', 'IP', 'Сейсмика']) await survey(p, m, 2000);
      const hidden = () => p.evaluate(() => (window as any).game.show.hidden.size);
      const tag = p.locator('.bar .chip').filter({ hasText: 'Сейсмика' });
      must(!(await hidden()), 'слой спрятан сразу');
      await tag.click();
      must((await hidden()) === 2, 'прибор не остался на графиках один');
      await tag.click();
      must(!(await hidden()), 'остальные приборы не вернулись');
      await p.context().close();
      return 'прибор остаётся один, потом возвращаются все';
    },
  },
  {
    id: 'hit',
    name: 'Прямая скважина и находка',
    async run(d) {
      const p = await d.open(Q, DESK),
        t = await target(p),
        a = await facts(p);
      await p.evaluate(() => ((window as any).game.session.money = 20000));
      await plan(p, t.x, t.y);
      must(await drill(p), 'скважина не закончилась за две минуты');
      const f = await facts(p);
      must(f.holes === 1, 'скважина не записана');
      must(f.state === 'won' && f.found > 0, 'бурили точно в руду, а находки нет');
      must(await p.locator('.verdict:not([hidden])').count(), 'нет карточки итога');
      const xp = await p.evaluate(
        () => JSON.parse(localStorage.getItem('terrascope.journal') ?? '{}').xp,
      );
      must(xp > 0, 'опыт не записан');
      await press(p, 'К контрактам');
      const done = p.locator('.board .done');
      must((await done.count()) === 1, 'на доске отмечен не один контракт');
      /* адрес проверки просит третий контракт с медью: отметка должна стоять у третьей строки */
      must(/нефть/.test(await done.innerText()), `отмечен не тот: ${await done.innerText()}`);
      await p.locator('.board .row', { hasText: 'железо' }).click();
      await p.locator('.brief .go').click();
      await run(p, 0.5);
      must((await facts(p)).state === 'play', 'новый участок не начался');
      await p.context().close();
      return `находка $${f.found}, начали с $${a.money}`;
    },
  },
  {
    id: 'miss',
    name: 'Наклонная скважина и промах',
    async run(d) {
      const p = await d.open(Q, DESK),
        t = await target(p),
        x = t.x > t.w / 2 ? 500 : t.w - 500;
      await p.evaluate(() => ((window as any).game.session.money = 20000));
      const straight = await plan(p, x, 560).then(() =>
        p.evaluate(() => (window as any).game.boring.view()?.line.length),
      );
      await press(p, 'К приборам');
      must(await plan(p, x, 560, 30), 'нет ручки, чтобы согнуть план');
      const v = await p.evaluate(() => {
        const l = (window as any).game.boring.view().line;
        return Math.max(...l.map((q: any) => q.x)) - Math.min(...l.map((q: any) => q.x));
      });
      must(v > 8, `план не согнулся: ${Math.round(v)}`);
      await drill(p, 120);
      const f = await facts(p);
      must(f.holes === 1 && f.state === 'play' && !f.found, `промах засчитан неверно: ${f.state}`);
      await p.context().close();
      return `план согнут на ${Math.round(v)} точек, точек в прямой ${straight}, промах засчитан`;
    },
  },
  {
    id: 'poor',
    name: 'Не хватает денег',
    async run(d) {
      const p = await d.open(Q, DESK);
      await press(p, 'Сейсмика');
      await p.evaluate(() => ((window as any).game.session.money = 120));
      await p.mouse.click(360, 300);
      await run(p, 0.5, true);
      await p.locator('.order').click({ force: true });
      const f = await facts(p);
      must(f.money === 120 && !f.readings.length, 'прибор сработал в долг');
      must(
        await p
          .locator('#tools')
          .getByRole('button', { name: /^Сейсмика/ })
          .first()
          .isDisabled(),
        'дорогая кнопка не погасла',
      );
      await p.context().close();
      return 'в долг не меряет, кнопка погасла';
    },
  },
  {
    id: 'save',
    name: 'Сохранение переживает версию',
    async run(d) {
      const p = await d.open(Q, DESK);
      await p.evaluate((s) => localStorage.setItem('terrascope.journal', s), OLD);
      await p.reload();
      await p.waitForSelector('html[data-ready]');
      const t = await target(p);
      await p.evaluate(() => ((window as any).game.session.money = 20000));
      await plan(p, t.x, t.y);
      await drill(p);
      const j = await p.evaluate(() => JSON.parse(localStorage.getItem('terrascope.journal')!));
      must(
        j.xp > 21 && j.tasks === 9 && j.relics.tooth >= 2,
        `старая запись испорчена: ${JSON.stringify(j)}`,
      );
      await p.evaluate(() => localStorage.setItem('terrascope.journal', '{битая'));
      await p.reload();
      await p.waitForSelector('html[data-ready]');
      await p.context().close();
      return `опыт 21 → ${j.xp}, битая запись не роняет игру`;
    },
  },
  {
    id: 'phone',
    name: 'Телефон: касания',
    async run(d) {
      const p = await d.open(Q, SIZES.phone, true);
      await look(p, 2000);
      await p.locator('#tools').getByRole('button', { name: /^IP/ }).first().tap();
      await p.touchscreen.tap(195, 260);
      await run(p, 0.2, true);
      must(!(await facts(p)).readings.length, 'касание земли купило съёмку');
      await p.locator('.order:not(:disabled)').tap();
      await run(p, 8);
      must((await facts(p)).readings.length === 1, 'касание не сделало съёмку');
      const bad = await p.evaluate(() => {
        const out: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push('страница шире экрана');
        for (const b of document.querySelectorAll<HTMLElement>('#tools button')) {
          const r = b.getBoundingClientRect();
          if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1)
            out.push(`${b.innerText.split('\n')[0]} за краем`);
          if (r.height < 40) out.push(`${b.innerText.split('\n')[0]} ниже 40 точек`);
        }
        return out;
      });
      must(!bad.length, bad.slice(0, 3).join(', '));
      await p.context().close();
      return 'съёмка касанием, кнопки помещаются и достаточно крупные';
    },
  },
  {
    id: 'side',
    name: 'Телефон на боку',
    async run(d) {
      const p = await d.open(Q, SIZES.side, true);
      /* где кнопки, где кончается земля. Меряем до съёмок, после первой и после всех */
      const look = () =>
        p.evaluate(() => {
          const b = [...document.querySelectorAll('#tools button')].map((q) => {
              const r = q.getBoundingClientRect();
              return { top: r.top, bottom: r.bottom, w: r.width, h: r.height };
            }),
            q = document.querySelector('.panel')?.getBoundingClientRect();
          return {
            h: innerHeight,
            n: b.length,
            top: Math.min(...b.map((r) => r.top)),
            bottom: Math.max(...b.map((r) => r.bottom)),
            small: Math.min(...b.map((r) => Math.min(r.w, r.h))),
            panel: q && q.height > 1 ? { top: q.top, bottom: q.bottom } : null,
          };
        });
      const clean = await look(),
        seen: number[] = [];
      must(clean.n === 8, `кнопок ${clean.n} вместо восьми`);
      for (const m of ['IP', 'Сейсмика', 'ERT', 'Магнитка', 'Гравика', 'Геохимия', 'Радиометрия']) {
        await survey(p, m, 2000);
        const r = await look();
        must(r.bottom <= r.h + 1, `${m}: кнопки уходят за нижний край`);
        must(r.small >= 44, `${m}: кнопка меньше 44 точек`);
        must(Math.abs(r.top - clean.top) < 2, `${m}: ряд кнопок сдвинулся после съёмки`);
        must(!r.panel || r.panel.bottom <= r.top + 1, `${m}: панель лезет на кнопки`);
        seen.push(r.panel?.top ?? r.top);
      }
      const land = Math.round(Math.min(...seen));
      must(land >= clean.h * 0.3, `земле осталось ${land} точек из ${clean.h}`);
      await p.locator('#tools').getByRole('button', { name: 'Бурить' }).tap();
      await p.waitForTimeout(400);
      must(
        await p.locator('#tools').getByRole('button', { name: 'К приборам' }).isVisible(),
        '«Бурить» после съёмки не открывает план скважины',
      );
      await p.context().close();
      return `восемь кнопок на месте при всех семи приборах, земле не меньше ${land} точек из ${clean.h}`;
    },
  },
  {
    id: 'honest',
    name: 'До конца задачи недра закрыты',
    async run(d) {
      const p = await d.open(Q, DESK);
      for (const m of ['Гравика', 'IP']) await survey(p, m, 1800);
      const r = await p.evaluate(() => {
        const s = (window as any).game.session;
        return { open: s.reveal(), keys: Object.keys(s).join(), text: document.body.innerText };
      });
      must(r.open === null, 'недра открылись раньше времени');
      must(!/target|bodies|dust/.test(r.keys), 'в сессии видны недра');
      must(!/руда здесь|бури здесь/i.test(r.text), 'игра подсказывает место');
      await p.context().close();
      return 'сессия молчит, на экране подсказки места нет';
    },
  },
];
