/* что сейчас написано на экране. Собирает строки из сессии и показаний, решений не принимает */
import type { Session, ToolId } from '../core/types';
import { TOOLS } from '../content/tools';
import { skin } from '../skins/skin';
import type { HudState, Mode, Say } from '../ui/hud';
import { layout, type Size } from '../ui/panel/layout';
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

/* план ведут по всем графикам. На спуске земле нужно больше места: узкие дорожки уходят, если есть что оставить */
const lanesOf = (s: Session, live: boolean) => {
  const all = new Set(s.readings.map((o) => o.id)),
    main = new Set([...all].filter((id) => id !== 'soil' && id !== 'rad'));
  return live && main.size ? main : all;
};
export const panelOf = (
  s: Session,
  live: boolean,
  size: Size,
  buttons?: number,
  free: number | null = null,
) => layout(lanesOf(s, live), innerHeight, innerWidth, { size, live, buttons, free });
/* телефон прямо: когда графики раскрыты, приборы складываются в две кнопки и отдают им место */
const folded = (size: Size, tool: Choice) => innerWidth <= 660 && size === 'tall' && !tool;

export const hudState = (g: {
  session: Session;
  tool: Choice;
  message: Say;
  size: Size;
  /* какой высоты панель под пальцем, пока её тянут */
  free: number | null;
  /* высота кнопок внизу */
  buttons?: number;
  /* камера внизу, за долотом */
  live: boolean;
  cursor: Cursor | null;
  hidden: Set<ToolId>;
  part: (o: Session['readings'][number]) => number;
  /* кнопки буровой, пока игрок бурит */
  rig: HudState['groups'] | null;
  /* кнопка «Что здесь?»: ready, если прицел стоит там, где уже мерили */
  ask: HudState['ask'];
  /* с какого прибора начать: только в самом первом контракте */
  first: ToolId | null;
  /* что написано на кнопке после развязки */
  next?: string;
}): HudState => {
  const { session: s, tool } = g,
    /* пока прибор не закончил, подпись молчит */
    done = s.readings.filter((o) => g.part(o) >= 1),
    name = (id: ToolId) => skin().name[id] ?? TOOLS[id].n,
    word = skin().word;
  const has = lanesOf(s, g.live),
    free = !g.rig && s.state === 'play',
    mode: Mode = g.rig ? 'drill' : tool ? 'survey' : 'look';
  return {
    mode,
    tool: free && tool && tool !== 'drill' ? tool : null,
    size: g.size,
    /* в день находки к деньгам приходит премия */
    money: s.money + (s.state === 'won' ? s.found : 0),
    message: g.message,
    ask: g.ask,
    panel: panelOf(s, g.live, g.size, g.buttons, g.free),
    free: g.free !== null,
    layers: KIT.filter((id) => has.has(id)).map((id) => {
      const heard = say(done, id, g.cursor?.x ?? null),
        value =
          heard && id === 'soil'
            ? `${skin().probe[s.mineral]}${heard[0] === '×' ? '' : ':'} ${heard}`
            : heard,
        none = !value && !!g.cursor && done.some((o) => o.id === id);
      return {
        id,
        name: name(id),
        value: none ? 'не мерили' : value,
        none,
        on: !g.hidden.has(id),
        active: tool === id,
      };
    }),
    groups:
      g.rig ??
      (s.state === 'play'
        ? folded(g.size, tool) && s.readings.length
          ? [
              {
                title: '',
                tools: [
                  { id: 'up', name: word.kit, price: '', pressed: false, disabled: false },
                  { id: 'drill', name: word.drill, price: '', pressed: false, disabled: false },
                ],
              },
            ]
          : [
              ...ROLES.map((r) => ({
                title: word[r.word],
                tools: r.ids.map((id) => ({
                  id,
                  name: name(id),
                  price: `$${s.price(id)}`,
                  pressed: tool === id,
                  tip: g.first === id,
                  disabled: s.money < s.price(id),
                  hint: skin().lesson[id]?.asks,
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
                    disabled: false,
                  },
                ],
              },
            ]
        : [
            {
              title: '',
              tools: [
                {
                  id: 'next',
                  name: g.next ?? word.next,
                  price: '',
                  pressed: false,
                  disabled: false,
                },
              ],
            },
          ]),
  };
};
