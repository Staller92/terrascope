/* прогулка по долине: весь интерфейс уходит, внизу остаётся одна строка и выход */
import { skin } from '../skins/skin';

export const createWalk = (root: HTMLElement, on: () => void) => {
  const bar = document.createElement('div'),
    words = document.createElement('p'),
    back = document.createElement('button');
  bar.className = 'walk';
  bar.hidden = true;
  words.textContent = skin().word.walk;
  back.onclick = on;
  bar.append(words, back);
  root.append(bar);
  return {
    get on() {
      return !bar.hidden;
    },
    /* под приветствием строка не нужна: там свои кнопки */
    quiet(v: boolean) {
      bar.classList.toggle('quiet', v);
    },
    /* сколько она занимает снизу, px */
    get height() {
      return bar.offsetHeight;
    },
    /* act: что на кнопке. К работе, если контракт есть, иначе выбрать его */
    show(v: boolean, act = skin().word.work) {
      back.textContent = act;
      bar.hidden = !v;
      bar.classList.remove('quiet');
      root.classList.toggle('stroll', v);
    },
  };
};
