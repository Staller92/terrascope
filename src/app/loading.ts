/* ═══ ЗАГРУЗКА ═══ заставка из index.html: долина, имя игры и полоса. Полоса идёт только за настоящими делами:
   пришёл код, пришла очередная картинка, нарисован участок. Ничего не ждёт и ничего не изображает */
import { pictures } from '../view/art';

const CODE = 0.16,
  DRAWN = 0.92;
export const createLoading = () => {
  const wait = document.querySelector<HTMLElement>('#wait'),
    line = wait?.querySelector<HTMLElement>('.load i'),
    text = wait?.querySelector<HTMLElement>('.load p');
  let now = 0;
  const to = (k: number) => {
    /* новые картинки могут попроситься позже: назад полоса не едет */
    now = Math.max(now, k);
    line?.style.setProperty('scale', `${now} 1`);
  };
  to(CODE);
  const follow = () => {
    pictures.tell = () => to(CODE + (DRAWN - CODE) * (pictures.got / Math.max(1, pictures.asked)));
    pictures.tell();
  };
  follow();
  /* дальше никак: заставка возвращается со словами и кнопкой */
  const stop = (why: string) => {
    if (!wait || !text) return;
    wait.classList.remove('gone');
    wait.classList.add('failed');
    text.textContent = why;
    if (!wait.querySelector('button')) {
      const again = document.createElement('button');
      again.textContent = 'Ещё раз';
      again.onclick = () => location.reload();
      text.after(again);
    }
    document.body.append(wait);
  };
  return {
    /* игрок взял контракт раньше, чем приехала земля: заставка ненадолго возвращается, и полоса идёт дальше */
    back() {
      if (!wait) return;
      now = 0;
      wait.classList.remove('gone');
      follow();
      document.body.append(wait);
    },
    /* участок нарисован: заставка растворяется, а игра под ней уже слушается */
    done() {
      pictures.tell = () => {};
      to(1);
      if (!wait) return;
      wait.classList.add('gone');
      setTimeout(() => wait.classList.contains('gone') && wait.remove(), 700);
    },
    /* картинки так и не дошли */
    stuck: (e: unknown) => stop(`Не получилось: ${e instanceof Error ? e.message : 'нет связи'}`),
    /* игра не запустилась: игрок видит причину, а не вечную полосу */
    fail(e: unknown) {
      if (!e || !wait?.isConnected || wait.classList.contains('gone')) return;
      stop(`Игра не запустилась: ${e instanceof Error ? e.message : 'попробуй ещё раз'}`);
    },
    stop,
  };
};
