/* ═══ СЛОВА СВОДКИ МЕСТА ═══ как назвать наблюдение и кого оно может значить.
   Правило автора: сводка помогает думать, а не решает. Здесь только гипотезы, всегда не меньше двух, и слова осторожные */
import type { ToolId } from '../core/types';

/* кто умеет отвечать так, как ответил прибор. Те же кандидаты, что во фразе ответа, только списком.
   Ключ тот же, что у VERSION. ORE: руда из задания */
export const WHO: Record<string, string[]> = {
  'mag+': ['iron', 'hard', 'diamond'],
  'mag-': ['gold', 'rock'],
  'grav+': ['iron', 'copper', 'hard'],
  'grav-': ['water', 'void', 'graphite', 'diamond'],
  'cur+': ['water', 'graphite', 'copper', 'gold'],
  'cur-': ['oil', 'hard', 'void'],
  'ip+': ['copper', 'gold', 'graphite'],
  'snd+': ['hard', 'void', 'oil', 'iron', 'rock'],
  'soil+': ['ORE', 'rock'],
  radU: ['uranium', 'thor'],
  radTh: ['thor', 'rock'],
  radK: ['gold', 'rock'],
};
/* против кого говорит тихий ответ: прибор здесь мерил и такого не услышал. Гипотезу это не убирает
   (тело могло лежать глубже, чем прибор слышит), но «согласуется с наблюдениями» о ней уже не скажешь */
export const NOT: Record<string, string[]> = {
  mag0: ['iron', 'hard', 'diamond'],
  grav0: ['iron', 'void'],
  cur0: ['water', 'graphite', 'copper', 'oil', 'void'],
  ip0: ['copper', 'gold', 'graphite'],
  snd0: ['hard', 'void', 'oil', 'iron'],
  rad0: ['uranium', 'thor'],
};
/* как назвать гипотезу и какой картинкой показать */
export const BODY: Record<string, string> = {
  iron: 'Железная руда',
  copper: 'Медная руда',
  gold: 'Жила с золотом',
  oil: 'Нефть',
  diamond: 'Алмазная трубка',
  uranium: 'Урановая руда',
  hard: 'Базальт',
  water: 'Подземная вода',
  void: 'Пустота',
  graphite: 'Графит',
  thor: 'Гранит с торием',
  rock: 'Обычная порода',
};
export const SHOT: Record<string, string> = {
  iron: 'sample/iron',
  copper: 'sample/copper',
  gold: 'sample/gold',
  oil: 'sample/oil',
  diamond: 'sample/diamond',
  uranium: 'sample/uranium',
  hard: 'ore/hard',
  water: 'sign/spring',
  void: 'sign/sink',
  graphite: 'ore/graphite',
  thor: 'ore/thor',
  rock: 'rock/sand',
};
/* свойство, которое меряет прибор, и уровень по ключу ответа */
export const TRAIT: Record<string, string> = {
  mag: 'Магнитность',
  grav: 'Плотность',
  soil: 'Следы в почве',
  rad: 'Излучение',
  cur: 'Сопротивление',
  ip: 'Поляризуемость',
  snd: 'Отражения',
} satisfies Partial<Record<ToolId, string>>;
export const LEVEL: Record<string, string> = {
  'mag+': 'повышенная',
  'mag-': 'пониженная',
  mag0: 'обычная',
  'grav+': 'повышенная',
  'grav-': 'пониженная',
  grav0: 'обычная',
  'cur+': 'пониженное',
  'cur-': 'повышенное',
  cur0: 'обычное',
  'ip+': 'высокая',
  ip0: 'обычная',
  'snd+': 'дуга внутри слоёв',
  snd0: 'только слои',
  'soil+': 'есть',
  soil0: 'нет',
  radU: 'уран',
  radTh: 'уран и торий',
  radK: 'калий',
  rad0: 'обычное',
};
export const SUM = {
  kind: 'Полевые наблюдения',
  at: 'Участок',
  open: 'Сводка',
  eyes: 'Глазами',
  calm: 'Без отклонений',
  none: 'Не мерили',
  ideas: 'Возможные объяснения',
  /* насколько гипотеза согласуется с громкими ответами */
  all: 'согласуется с наблюдениями',
  part: 'согласуется с частью наблюдений',
  one: 'возможное объяснение',
  /* те же слова для тесного экрана, где гипотезы стоят в ряд по три */
  allShort: 'согласуется',
  partShort: 'частично согласуется',
  oneShort: 'возможно',
  empty: 'Здесь ещё ничего не мерили.',
  quiet: 'Заметных отклонений нет. Это ещё не «пусто»: глубокое тело приборы могли не услышать.',
  apart: 'ERT и IP слышат разные глубины: под этим местом может быть два тела.',
  mixed: 'Ответы не складываются в одно тело. Их может быть несколько, на разной глубине.',
  guess: 'Это гипотезы, а не ответ: тел под одним местом бывает несколько. Проверит только бур.',
  tip: 'Нажми строку: на графиках останется этот прибор',
};
