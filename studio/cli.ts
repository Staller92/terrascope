/* ./terra: команды конвейера */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { environment } from './audit.ts';
import { saveOwn } from './config.ts';
import { accepted, runDir, scoresNow, STEP_NAMES, wishes } from './cycle.ts';
import { git, nameOf, STABLE, tryGit } from './git.ts';
import { report } from './report.ts';
import { total } from './compare.ts';
import { answer, busy, go, open, ROOT, stop } from './studio.ts';

const HELP = `Конвейер Terrascope. Сам критикует, правит, проверяет и принимает или отклоняет.

  Начать
    ./terra init              завести принятую версию от нынешней ветки
    ./terra audit             проверить окружение и игру, денег не тратит
    ./terra rehearse          прогнать весь цикл на подставных ролях, бесплатно
    ./terra budget 15         разрешить потратить всего 15 $ (без числа: показать)

  Работать
    ./terra run               один цикл
    ./terra run 5             пять циклов, run 100: до ста
    ./terra run 5 --ask       каждую правку подтверждаешь ты
    ./terra stop              остановить, работа сохранится
    ./terra stop --after      закончить нынешний цикл и остановиться
    ./terra resume            продолжить с того же места
    ./terra wish "озеро шире" сказать директору, чего хочешь

  Решать
    ./terra status            где мы
    ./terra dashboard         панель в браузере: до и после, оценки, расход
    ./terra accept            принять то, что ждёт
    ./terra reject "почему"   отклонить
    ./terra play              поиграть в принятую версию, play 7: в работу цикла 7
    ./terra report 7          отчёт цикла
    ./terra marks             все принятые версии
    ./terra restore studio/ok-003 --yes   вернуть прежнюю
    ./terra update            взять в работу то, что ты сделал в своей ветке
    git merge studio/stable   забрать принятое в свою ветку

  Узнавать
    ./terra research "вода в 2D"          найти, как это решили другие
    ./terra lab                           опыты с числами игры, бесплатно`;

const [cmd = 'help', ...rest] = process.argv.slice(2),
  flags = new Set(rest.filter((a) => a.startsWith('--'))),
  args = rest.filter((a) => !a.startsWith('--'));
const say = (t: string) => console.log(t);
const fail = (t: string): never => {
  console.error(t);
  process.exit(1);
};
const browse = (url: string) =>
  spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], {
    stdio: 'ignore',
    detached: true,
  })
    .on('error', () => {})
    .unref();

const main = async () => {
  if (['help', '-h', '--help'].includes(cmd)) return say(HELP);
  if (cmd === 'rehearse') return (await import('./rehearse.ts')).rehearse(flags.has('--keep'));
  if (cmd === 'lab') return (await import('./lab/index.ts')).lab(args);
  const s = open({ quick: flags.has('--quick') }),
    { store, config, repo } = s,
    home = config.home,
    ready = () => tryGit(s.root, 'rev-parse', '--verify', STABLE) || fail('Сначала: ./terra init');
  if (cmd !== 'init') ready();
  if (existsSync(repo.stable) === false && cmd !== 'init') repo.init();
  switch (cmd) {
    case 'init': {
      if (git(s.root, 'status', '--porcelain'))
        fail('Есть незаписанные правки. Сначала сохрани их: git add -A && git commit');
      const was = tryGit(s.root, 'rev-parse', '--verify', STABLE);
      repo.init();
      say(
        was
          ? `Уже готово: ${STABLE}`
          : `Принятая версия заведена от ветки ${tryGit(s.root, 'branch', '--show-current')}`,
      );
      say(`Рабочая папка: ${home}\nДальше: ./terra audit`);
      break;
    }
    case 'audit': {
      const { audit } = await import('./audit.ts'),
        a = await audit(s, !flags.has('--env'));
      say(`\n${a.text}\n\nЗаписано: ${a.path}`);
      if (a.env.some((e) => e.need && !e.ok)) process.exitCode = 1;
      break;
    }
    case 'budget':
      if (args[0] !== undefined) {
        const v = +args[0].replace(',', '.').replace('$', '');
        if (!(v >= 0)) fail('Нужно число, например ./terra budget 15');
        store.set('budget', v);
      }
      say(
        `Разрешено всего $${(+(store.get('budget') ?? 0)).toFixed(2)}, потрачено $${store.spent().cost.toFixed(2)}, токенов ${store.spent().tokens}. На один цикл не больше $${config.money.perIteration}`,
      );
      say(
        'Суммы считает Claude Code на твоём компьютере, счёт может немного отличаться. С подпиской Claude деньги не списываются, но лимиты подписки тратятся.',
      );
      break;
    case 'run': {
      const n = Math.floor(+(args[0] ?? 1));
      if (!(n >= 1 && n <= config.maxIterations))
        fail(`Можно от 1 до ${config.maxIterations} циклов`);
      if (!(+(store.get('budget') ?? 0) > store.spent().cost))
        fail('Сначала разреши расход: ./terra budget 15');
      if (
        n > 5 &&
        accepted(s) + store.iterations().filter((i) => i.status === 'rejected').length < 5 &&
        !flags.has('--yes')
      )
        fail(
          'Больше пяти за раз только после пробы: сначала ./terra run 1, потом ./terra run 5. Если уверен, добавь --yes',
        );
      const lack = environment(s.root).filter((e) => e.need && !e.ok);
      if (lack.length) fail(lack.map((e) => `✗ ${e.name}: ${e.note}`).join('\n'));
      if (flags.has('--ask')) (saveOwn(home, { approval: 'every' }), (config.approval = 'every'));
      if (flags.has('--auto'))
        (saveOwn(home, { approval: 'important' }), (config.approval = 'important'));
      await go(s, n);
      break;
    }
    case 'resume': {
      const cur = store.open();
      if (!cur && !(+(store.get('left') ?? 0) > 0))
        fail('Продолжать нечего. Новый цикл: ./terra run');
      await go(s, Math.max(cur ? 1 : 0, +(store.get('left') ?? 1)));
      break;
    }
    case 'stop':
      if (!busy(store)) return say('Конвейер и так стоит');
      if (flags.has('--after')) {
        store.set('left', 1);
        return say('Закончит нынешний цикл и остановится');
      }
      stop(home);
      say('Останавливается. Текущий шаг прервётся, сделанное сохранится');
      break;
    case 'status': {
      const it = store.open(),
        done = store.iterations();
      say(busy(store) ? 'Работает' : 'Стоит');
      if (it)
        say(
          `Цикл ${nameOf(it.id)}: ${it.title || 'задача ещё не выбрана'}\n  ${STEP_NAMES[it.step] ?? it.step}${it.reason ? `. ${it.reason}` : ''}`,
        );
      if (store.get('pause')) say(store.get('pause')!);
      say(
        `Принято ${accepted(s)}, отклонено ${done.filter((i) => i.status === 'rejected').length}, осталось заказанных ${store.get('left') ?? 0}`,
      );
      say(
        `Потрачено $${store.spent().cost.toFixed(2)} из $${(+(store.get('budget') ?? 0)).toFixed(2)}`,
      );
      const sc = scoresNow(s);
      if (sc.length) say(`Общая оценка ${total(config, sc)} из 10`);
      for (const i of done.slice(-6))
        say(
          `  ${nameOf(i.id)} ${{ accepted: '✓', rejected: '✗', wait: '?', run: '…', stopped: '‖', blocked: '!' }[i.status]} ${i.title || 'без задачи'}`,
        );
      break;
    }
    case 'accept':
    case 'reject': {
      if (busy(store)) fail('Конвейер работает. Подожди или останови: ./terra stop');
      const id = /^\d+$/.test(args[0] ?? '') ? +args.shift()! : undefined;
      say(answer(s, cmd === 'accept', args.join(' '), id));
      break;
    }
    case 'wish': {
      const t = args.join(' ').trim();
      if (t) store.set('wishes', JSON.stringify([...wishes(s), t]));
      if (flags.has('--clear')) store.set('wishes', '[]');
      say(
        wishes(s)
          .map((w, i) => `W${i + 1}. ${w}`)
          .join('\n') || 'Пожеланий нет',
      );
      break;
    }
    case 'report': {
      const id = +(args[0] ?? store.iterations().at(-1)?.id ?? 0);
      if (!id || !store.iteration(id)) fail('Такого цикла нет');
      report(s, id);
      say(readFileSync(join(runDir(s, id), 'report.md'), 'utf8'));
      say(`Страница: ${join(home, 'report.html')}`);
      break;
    }
    case 'dashboard': {
      const { dashboard } = await import('./dashboard.ts'),
        url = await dashboard(s, +(args[0] ?? 4321), (what, q) => {
          if (busy(store)) throw new Error('Конвейер работает, подожди конца шага');
          if (what === 'accept') answer(s, true, '', q.id);
          else if (what === 'reject') answer(s, false, String(q.why).slice(0, 500), q.id);
          else throw new Error('нет такого действия');
        });
      say(`Панель: ${url}\nЗакрыть: Ctrl+C`);
      browse(url);
      await new Promise<void>((done) => process.once('SIGINT', () => done()));
      break;
    }
    case 'play': {
      const it = /^\d+$/.test(args[0] ?? '') ? +args[0] : 0,
        dir = it
          ? [
              repo.work(it),
              ...(existsSync(join(runDir(s, it), 'chosen.json'))
                ? [
                    repo.work(
                      it,
                      JSON.parse(readFileSync(join(runDir(s, it), 'chosen.json'), 'utf8')).name,
                    ),
                  ]
                : []),
            ].find((d) => existsSync(d))
          : repo.stable;
      if (!dir) return fail(`У цикла ${it} уже нет рабочей копии. Принятые версии: ./terra marks`);
      say(`Играем: ${it ? `работа цикла ${it}` : 'принятая версия'}. Закрыть: Ctrl+C`);
      s.close();
      await new Promise((done) =>
        spawn('npx', ['vite', '--open'], { cwd: dir, stdio: 'inherit' }).on('close', done),
      );
      return;
    }
    case 'marks':
      for (const m of repo.marks())
        say(`${m}  ${git(s.root, 'log', '-1', '--format=%ad  %s', '--date=short', m)}`);
      break;
    case 'restore': {
      const to = args[0];
      if (!to || !repo.marks().includes(to))
        fail(`Какую версию вернуть? Есть: ${repo.marks().join(', ')}`);
      if (busy(store) || store.open()) fail('Сначала закончи открытый цикл: ./terra status');
      if (!flags.has('--yes'))
        fail(
          `Принятой станет ${to}. Нынешняя останется под отметкой. Подтверди: ./terra restore ${to} --yes`,
        );
      tryGit(s.root, 'tag', '-f', `studio/before-restore-${Date.now()}`, STABLE);
      repo.restore(to);
      store.log(0, `Автор вернул ${to}`);
      say(`Принятая версия теперь ${to}`);
      break;
    }
    case 'update': {
      if (busy(store) || store.open()) fail('Сначала закончи открытый цикл: ./terra status');
      if (git(s.root, 'status', '--porcelain'))
        fail('Есть незаписанные правки. Сначала сохрани их в Git');
      if (tryGit(s.root, 'merge-base', '--is-ancestor', STABLE, 'HEAD') === null)
        fail(
          `В ${STABLE} есть принятое, которого нет у тебя. Сначала забери его: git merge ${STABLE}`,
        );
      repo.restore(git(s.root, 'rev-parse', 'HEAD'));
      say(
        `Принятая версия теперь равна твоей ветке: ${git(s.root, 'log', '-1', '--format=%h %s')}`,
      );
      break;
    }
    case 'research': {
      const topic = args.join(' ').trim() || fail('О чём узнать? ./terra research "вода в 2D"');
      if (!(+(store.get('budget') ?? 0) > store.spent().cost))
        fail('Сначала разреши расход: ./terra budget 15');
      say(await (await import('./research.ts')).research(s, topic));
      break;
    }
    default:
      fail(`Не знаю команды «${cmd}». Список: ./terra help`);
  }
  s.close();
};
main().then(
  () => process.exit(),
  (e) =>
    fail(e instanceof Error ? `${e.message}${process.env.DEBUG ? `\n${e.stack}` : ''}` : String(e)),
);
