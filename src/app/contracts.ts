/* ═══ ИГРА: КОНТРАКТЫ ═══ доска, выбор, условия и смена контракта. В работе всегда не больше одного.
   Пока не выбран ни один, игрок в долине: смотреть можно, а приборов и денег ещё нет */
import { ORES } from '../content/ores';
import { cash } from '../content/scale';
import { contractAt, SEASON } from '../content/tasks';
import { isOpen, nextTask, writeJournal } from '../meta/journal';
import { skin } from '../skins/skin';
import type { Row } from '../ui/board';
import type { Terms } from '../ui/brief';
import { seasoned } from './advice';
import type { Game } from './game';

/* 1 замер, 3 замера, 5 замеров */
const many = (n: number, [one, few, lot]: [string, string, string]) =>
  `${n}\u00a0${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? few : lot}`;

export const createContracts = (g: Game) => {
  const { journal } = g,
    w = () => skin().word,
    level = (task: number) => w()[`level-${contractAt(task, 0).level}`];
  const status = (task: number): Row['status'] =>
    g.active && g.task === task && g.session.state !== 'won'
      ? 'active'
      : isOpen(journal, task)
        ? 'open'
        : 'done';
  /* что пропадёт, если бросить нынешний участок */
  const risk = (task: number) => {
    const s = g.session;
    if (!g.active || g.task === task || s.state !== 'play') return '';
    const had = [
      ...(s.readings.length ? [many(s.readings.length, ['замер', 'замера', 'замеров'])] : []),
      ...(s.holes.length + +!!s.bore
        ? [many(s.holes.length + +!!s.bore, ['скважина', 'скважины', 'скважин'])]
        : []),
    ];
    return had.length
      ? `${w().riskNow} ${ORES[s.mineral].what}. ${w().riskHad} ${had.join(' и ')}. ${w().riskText}`
      : '';
  };
  const terms = (task: number): Terms => {
    const c = contractAt(task, journal.streak);
    return {
      task,
      ore: g.active && g.task === task ? g.session.mineral : c.m,
      name: task < SEASON.length ? `${level(task)} ${w().contract.toLowerCase()}` : w().free,
      budget: cash(c.budget),
      novice: !seasoned(journal),
      status: status(task),
      risk: risk(task),
    };
  };
  const row = (task: number): Row => {
    const t = terms(task);
    return {
      task,
      ore: t.ore,
      level: level(task),
      budget: t.budget,
      status: t.status,
      /* совет только новичку и только пока он не взялся за дело */
      tip: task === 0 && !g.active && t.status === 'open' && !seasoned(journal),
      free: task >= SEASON.length,
    };
  };
  /* доску и условия не открываем поверх развязки: там решается судьба нынешнего контракта */
  const busy = () => g.boring.phase === 'scene';
  g.terms = terms;
  g.choose = () => {
    if (busy()) return;
    const free = journal.done.length >= SEASON.length;
    g.brief.close();
    g.hud.look.show(null);
    g.board.show({
      rows: [...(free ? [row(nextTask(journal))] : []), ...SEASON.map((_, i) => row(i))],
      done: journal.done.length,
      of: SEASON.length,
      note: journal.cash ? `${w().account} ${cash(journal.cash)}` : w().motto,
    });
  };
  g.conditions = (task = g.task) => {
    if (busy()) return;
    if (g.brief.open) return void g.brief.close();
    g.board.close();
    g.brief.show(terms(task));
  };
  /* взяли контракт: доска закрыта, камера опускается к разрезу, и одна подсказка, с чего начать */
  g.take = (task) => {
    if (!g.show.dug()) return g.dig(() => g.take(task));
    g.show.hurry();
    /* бросил участок свободной разведки: серия обрывается, как после промаха. Иначе трудные места можно было бы перебирать */
    if (g.task >= SEASON.length && g.task !== task && risk(task)) {
      journal.streak = 0;
      writeJournal(journal);
    }
    g.task = task;
    g.active = true;
    g.start();
    g.greet();
    g.draw();
    g.fit();
    /* где мы: вся долина показывается один раз и тает */
    g.hud.locator.wake(3200);
  };
  /* контракта в работе нет: живая долина и кнопка «Выбрать контракт» */
  g.rest = () => {
    g.active = false;
    g.task = nextTask(journal);
    g.start();
    g.welcome();
  };
};
