/* что сейчас написано на экране. Собирает строки из сессии и показаний, решений не принимает */
import type { Session, ToolId } from '../core/types';
import { ORES } from '../content/ores';
import { TOOLS } from '../content/tools';
import { skin } from '../skins/skin';
import type { HudState } from '../ui/hud';
import { IN_SECTION, layout } from '../ui/panel/layout';
import { say } from '../ui/profile';

/* роли приборов по таблице автора: docs/instruments.md. Каротаж он убрал, его здесь нет */
const ROLES: { word: string; ids: ToolId[] }[] = [
  { word: 'where', ids: ['mag', 'grav'] },
  { word: 'what', ids: ['soil', 'rad'] },
  { word: 'deep', ids: ['cur', 'ip', 'snd'] },
];
export const KIT = ROLES.flatMap((r) => r.ids);
export type Choice = ToolId | 'drill' | null;
export interface Cursor {
  x: number;
  /* глубина от поверхности, если курсор под землёй или в разрезе */
  depth: number | null;
}

/* на буровой остаётся только разрез: по нему ведут скважину */
export const lanesOf = (s: Session, rig: boolean) =>
  new Set(s.readings.map((o) => o.id).filter((id) => !rig || IN_SECTION.includes(id)));

export const hudState = (g: {
  session: Session;
  tool: Choice;
  busy: boolean;
  message: string;
  cursor: Cursor | null;
  hidden: Set<ToolId>;
  part: (o: Session['readings'][number]) => number;
  /* кнопки буровой, пока игрок бурит */
  rig: HudState['groups'] | null;
}): HudState => {
  const { session: s, tool, busy } = g,
    ore = ORES[s.mineral],
    /* пока прибор не закончил, подпись молчит */
    done = s.readings.filter((o) => g.part(o) >= 1),
    name = (id: ToolId) => skin().name[id] ?? TOOLS[id].n,
    word = skin().word;
  return {
    title: `Найди ${ore.what}`,
    hint: `${ore.look}, ${ore.habit}.`,
    /* в день находки к деньгам приходит премия */
    money: s.money + (s.state === 'won' ? s.found : 0),
    message: g.message,
    panel: layout(lanesOf(s, !!g.rig), innerHeight, innerWidth),
    layers: KIT.filter((id) => lanesOf(s, !!g.rig).has(id)).map((id) => ({
      id,
      name: name(id),
      value: say(done, id, g.cursor?.x ?? null),
      on: !g.hidden.has(id),
      active: tool === id,
    })),
    groups:
      g.rig ??
      (s.state === 'play' || busy
        ? [
            ...ROLES.map((r) => ({
              title: word[r.word],
              tools: r.ids.map((id) => ({
                id,
                name: name(id),
                price: `$${s.price(id)}`,
                pressed: tool === id,
                disabled: busy || s.money < s.price(id),
              })),
            })),
            {
              title: word.check,
              tools: [
                {
                  id: 'drill',
                  name: word.drill,
                  price: '',
                  pressed: tool === 'drill',
                  disabled: busy,
                },
              ],
            },
          ]
        : [
            {
              title: '',
              tools: [{ id: 'next', name: word.next, price: '', pressed: false, disabled: false }],
            },
          ]),
  };
};
