/* об игре: что это и кто её сделал. Открывается из приветствия и из копилки */
import { AUTHOR } from '../content/author';
import { skin } from '../skins/skin';
import { logo } from './logo';

const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
export const createAbout = (
  root: HTMLElement,
  /* открыть ссылку так, как это делает окно, в котором идёт игра */
  open: (url: string) => void,
) => {
  const box = el('div', 'about'),
    w = skin().word;
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', w.about);
  const author = el('div', 'author');
  author.append(el('span', '', `Автор игры © ${AUTHOR.year}`));
  for (const a of AUTHOR.links) {
    /* настоящая ссылка: её можно нажать, скопировать и открыть по-своему */
    const link = el('a', '', `${a.where} ${a.nick}`) as HTMLAnchorElement;
    link.href = a.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      open(a.url);
    };
    author.append(link);
  }
  const shut = el('button', 'x', '×');
  shut.setAttribute('aria-label', 'Закрыть');
  box.append(shut, logo(w.motto), el('p', 'lead', w.aboutText), author);
  box.onclick = () => (box.hidden = true);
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
