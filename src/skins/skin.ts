/* ═══ ОБЛИК ═══ всё, что можно подменить модом: картинки, техника, сцены, следы, цвета, слова, звуки.
   Механика про облик не знает: недра, сигнал, цены и правила у всех модов одни.
   Мод называет только то, что меняет. Остальное берётся из основного вида */
import type { OreId, Reading, Session, ToolId } from '../core/types';
import type { Survey } from '../view/survey/kit';
import type { Sting } from '../ui/drillsound';
import type { AimLook } from '../view/aim';
import type { Layer } from '../view/marks';
import type { RockCard } from './wall';
import type { Brief, Home, Lesson, Version } from './words';

type PerTool<T> = Partial<Record<ToolId, T>>;
export interface Skin {
  /* какую картинку взять вместо основной: 'gear/drone' → 'mods/ocean/submarine' */
  art: Record<string, string>;
  /* кадр картинки техники в метрах карты: ширина, выше земли, ниже земли, сдвиг середины */
  frame: Record<string, readonly [number, number, number, number, number?]>;
  /* буровая: картинка, размер кадра на карте, где в нём устье и земля */
  rig: { pic: string; wide: number; tall: number; left: number; low: number };
  /* как прибор наводится на место: рисунок и голограмма техники */
  aim: PerTool<AimLook>;
  /* как прибор работает на экране. Сцена получает только показание */
  scene: PerTool<Survey>;
  /* что остаётся под землёй после съёмки */
  trace: PerTool<(s: Session, o: Reading) => Layer>;
  tone: Record<ToolId, string>;
  name: PerTool<string>;
  /* как пользоваться прибором и что может значить его ответ */
  lesson: PerTool<Lesson>;
  version: Record<string, Version>;
  /* задание: где руда лежит, чем выдаёт себя, с чем её путают */
  brief: Record<OreId, Brief>;
  /* что ищет геохимия, одним словом у её графика */
  probe: Record<OreId, string>;
  /* слова по концам цветной шкалы прибора */
  scale: Partial<Record<ToolId, string[]>>;
  /* что сказать, когда игрок рассматривает примету на земле */
  sign: Record<string, string>;
  /* то же про следы руд в слоях */
  stain: Record<string, string>;
  /* карточки пород, которые открывает осмотр. Ключ тот же, что у породы в content/rocks.ts */
  rock: Record<string, RockCard>;
  /* в каком слое бывает руда и что сказать про остальные слои */
  home: Record<OreId, Home>;
  /* сводка места: кто умеет отвечать так, как ответил прибор, и как этих кандидатов назвать */
  who: Record<string, string[]>;
  /* против кого говорит тихий ответ */
  not: Record<string, string[]>;
  body: Record<string, string>;
  /* картинка гипотезы, название свойства у прибора, уровень по ключу ответа, остальные слова сводки */
  shot: Record<string, string>;
  trait: Record<string, string>;
  level: Record<string, string>;
  sum: Record<string, string>;
  /* приметы недр: родник, просадка, валуны. Чем грозят буру и чем проверить */
  mark: Record<string, { risk: string; check: string }>;
  /* остальные слова на экране */
  word: Record<string, string>;
  /* ориентиры долины для локатора. at: место на слое land/mid, от 0 до 1 */
  places: Record<string, { name: string; at: number }>;
  icon: Record<string, string>;
  sound: PerTool<() => void>;
  /* цвет вкраплений и искр руды */
  spark: Record<OreId, string>;
  /* звуки событий на буровой */
  sting: Sting;
}
export type Mod = { id: string; title: string } & { [K in keyof Skin]?: Partial<Skin[K]> };

/* основной вид плюс то, что назвал мод */
export const dress = (base: Skin, mod?: Mod): Skin =>
  Object.fromEntries(
    (Object.keys(base) as (keyof Skin)[]).map((k) => [k, { ...base[k], ...(mod?.[k] ?? {}) }]),
  ) as unknown as Skin;

let worn: Skin | null = null;
export const wear = (s: Skin) => {
  worn = s;
};
export const skin = (): Skin => {
  if (!worn) throw new Error('Облик не выбран: сначала wear() в src/app');
  return worn;
};
