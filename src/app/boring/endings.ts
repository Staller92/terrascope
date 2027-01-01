/* ═══ БУРОВАЯ: РАЗВЯЗКИ ═══ находка и пустая скважина: сцена, журнал, смета и карточка итога */
import type { Session } from '../../core/types';
import { ORES } from '../../content/ores';
import { metres } from '../../content/scale';
import { lesson, praise } from '../../meta/credit';
import { addTask, seasonDone, writeJournal } from '../../meta/journal';
import { skin } from '../../skins/skin';
import { drillNoise } from '../../ui/drillsound';
import { heardAt, learned, richer } from '../story';
import { wait, type Ctx } from './run';

export const createEndings = (c: Ctx) => {
  const { d, st, stage, show, S, called, depth } = c;
  /* в статистику: чем кончилась скважина и, если контракт закрыт, чем кончился он */
  const count = (s: Session) => {
    const h = s.holes[s.holes.length - 1];
    if (!h) return;
    d.track?.('hole', {
      ore: s.mineral,
      n: s.holes.length,
      result: String(h.end),
      depth: Math.round(metres(h.s) / 50) * 50,
      cost: h.cost + h.lost,
      met: st.met.map((m) => m.k).join('+'),
    });
    if (s.state === 'play') return;
    d.track?.('end', {
      ore: s.mineral,
      won: s.state === 'won',
      holes: s.holes.length,
      surveys: s.readings.length,
      spent: Math.max(0, s.cfg.money.budget - s.money),
      profit: s.profit(),
      hit: Math.round((h.acc ?? 0) * 100),
    });
  };
  const triumph = async () => {
    const b = st.B!,
      s = S();
    st.phase = 'scene';
    d.unveil();
    d.draw();
    /* тишина перед ударом: полсекунды, не больше */
    show.bore.mood('wait');
    drillNoise(0, 0, 0);
    st.tall = 150;
    await wait(stage, 0.55);
    skin().sting.win(s.mineral);
    show.bore.flare();
    d.shout(`${ORES[s.mineral].n}!`);
    d.draw();
    await wait(stage, 1.25);
    const h = b.lift(),
      contract = d.contract(),
      xp = addTask(d.journal, true, s.holes, s.profit(), d.task());
    writeJournal(d.journal);
    count(s);
    if (seasonDone(d.journal)) d.track?.('season');
    show.bore.close();
    st.B = null;
    const world = s.reveal()!,
      [x, y] = h.pts[h.pts.length - 1];
    /* сперва видно саму руду, потом камера отъезжает на весь участок */
    stage.follow({ x, y, tall: 330, at: 0.5 });
    const open = show.reveal(world, { x, y });
    await wait(stage, 1.5);
    stage.rest(x, y);
    await open;
    d.message('');
    if (!(await settled(s))) return;
    d.verdict({
      won: true,
      title: `${ORES[s.mineral].n}, ${['небольшое', 'среднее', 'крупное', 'огромное'][(h as any).cls ?? 1]} месторождение`,
      contract,
      bill: billOf(s),
      season: seasonDone(d.journal),
      gain: h.gain,
      facts: praise(s, world, h, called, heardAt),
      relics: s.holes.flatMap((q) => (q.relics ?? []).map((r: any) => r.id)),
      xp,
      ...place(x, y),
    });
    d.draw();
  };
  /* кнопки сменились, и земля над ними сдвинулась: карточке нужно место, где руда встала окончательно.
     Игрок успел уйти на новый участок: карточка уже не нужна */
  const settled = async (s: Session) => {
    st.phase = 'off';
    d.draw();
    await wait(stage, 0.6);
    return S() === s;
  };
  /* смета: находки из земли уже лежат в деньгах, поэтому потрачено не бывает меньше нуля */
  const billOf = (s: Session) => ({
    budget: s.cfg.money.budget,
    spent: Math.max(0, s.cfg.money.budget - s.money),
    profit: s.profit(),
  });
  /* карточка итога встаёт туда, где не закроет ни буровую, ни руду */
  const place = (x: number, y: number) => ({
    left: stage.toScreen(x, 0).x > innerWidth / 2,
    low:
      stage.toScreen(x, y).y <
      30 + (document.querySelector('footer')?.getBoundingClientRect().top ?? innerHeight) / 2,
  });
  const finish = async () => {
    const b = st.B!,
      s = S();
    st.phase = 'scene';
    drillNoise(0, 0, 0);
    const story = learned(richer(st.rich, b.signs), depth(), st.met, ORES[s.mineral].what);
    b.lift();
    show.bore.close();
    const at = b.pts[0][0];
    st.B = null;
    stage.rest(at);
    skin().sting.lift();
    if (s.state === 'play') {
      count(s);
      st.phase = 'off';
      d.message(story);
      return d.draw();
    }
    const world = s.reveal(),
      contract = d.contract();
    d.unveil();
    addTask(d.journal, false, s.holes, 0, d.task());
    writeJournal(d.journal);
    count(s);
    d.draw();
    if (world) {
      stage.rest(at, world.target.y);
      await show.reveal(world, { x: world.target.x, y: world.target.y });
    }
    d.message('');
    if (!(await settled(s))) return;
    d.verdict({
      won: false,
      title: `${ORES[s.mineral].n} ${s.mineral === 'diamond' ? 'остались' : /[ьа]$/.test(ORES[s.mineral].n) ? 'осталась' : s.mineral === 'uranium' ? 'остался' : 'осталось'} в земле`,
      contract,
      bill: billOf(s),
      season: false,
      gain: 0,
      facts: world ? lesson(s, world, called, heardAt) : ['Деньги кончились'],
      relics: s.holes.flatMap((q) => (q.relics ?? []).map((r: any) => r.id)),
      xp: 0,
      ...place(at, world?.target.y ?? 0),
    });
    d.draw();
  };

  return { triumph, finish };
};
