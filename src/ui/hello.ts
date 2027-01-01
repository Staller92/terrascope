/* приветствие: живая долина, имя игры и одна кнопка. Это не отдельный экран, а сама игра без приборов:
   долину можно листать сразу. Показывается один раз, пока игрок не начал первую экспедицию */
import { skin } from '../skins/skin';
import { logo } from './logo';

export const createHello = (
  root: HTMLElement,
  on: { start: () => void; wander: () => void; about: () => void },
) => {
  const box = document.createElement('div'),
    acts = document.createElement('div'),
    more = document.createElement('div'),
    w = skin().word,
    button = (text: string, run: () => void, cls = '') => {
      const b = document.createElement('button');
      b.textContent = text;
      b.className = cls;
      b.onclick = run;
      return b;
    };
  box.className = 'hello';
  box.hidden = true;
  acts.className = 'acts';
  more.append(button(w.wander, on.wander), button(w.about, on.about));
  acts.append(button(w.begin, on.start, 'go'), more);
  box.append(logo(w.motto), acts);
  root.append(box);
  return {
    get on() {
      return !box.hidden;
    },
    show(v: boolean) {
      box.hidden = !v;
    },
  };
};
