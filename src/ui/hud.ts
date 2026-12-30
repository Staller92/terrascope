/* надписи и кнопки. Ничего не знает о правилах: получает готовые строки, отдаёт выбор */
import type { ToolId } from '../core/types';

export interface HudState {
  title: string;
  hint: string;
  money: string;
  message: string;
  tools: { id: ToolId | 'drill' | 'next'; label: string; pressed: boolean; disabled: boolean }[];
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
};

export const createHud = (
  root: HTMLElement,
  pick: (id: HudState['tools'][number]['id']) => void,
) => {
  const head = el('header'),
    left = el('div'),
    title = el('b'),
    hint = el('p'),
    money = el('b');
  const foot = el('footer'),
    message = el('p'),
    tools = el('div');
  tools.id = 'tools';
  message.setAttribute('role', 'status');
  left.append(title, hint);
  head.append(left, money);
  foot.append(message, tools);
  root.replaceChildren(head, foot);
  return (s: HudState) => {
    title.textContent = s.title;
    hint.textContent = s.hint;
    money.textContent = s.money;
    message.textContent = s.message;
    tools.replaceChildren(
      ...s.tools.map((t) => {
        const b = el('button', t.label);
        b.disabled = t.disabled;
        b.setAttribute('aria-pressed', String(t.pressed));
        b.onclick = () => pick(t.id);
        return b;
      }),
    );
  };
};
