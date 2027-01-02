/* ═══ СПАСЕНИЕ ═══ телефон отобрал у игры видеокарту: так бывает, когда окно долго лежало свёрнутым.
   Экспедиция записана, поэтому игра просто открывается заново на том же месте. Если это повторяется подряд,
   не мигаем без конца, а говорим и даём кнопку */
const KEY = 'terrascope.lost',
  SOON = 20000;
const recent = () => {
  try {
    const was = +(sessionStorage.getItem(KEY) ?? 0);
    sessionStorage.setItem(KEY, String(Date.now()));
    return Date.now() - was < SOON;
  } catch {
    /* запомнить нельзя: тогда лучше спросить, чем крутиться по кругу */
    return true;
  }
};
export const rescue = (canvas: HTMLCanvasElement, tell: (text: string) => void, save: () => void) =>
  canvas.addEventListener('webglcontextlost', () => {
    save();
    if (recent()) return tell('Телефону не хватило памяти на картинку. Участок и замеры сохранены');
    const again = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', again);
      location.reload();
    };
    document.addEventListener('visibilitychange', again);
    again();
  });
