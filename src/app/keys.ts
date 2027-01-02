/* клавиши: пробел и ввод заказывают съёмку, на буровой жмут главную кнопку, а на ходу стоп. Escape возвращает к осмотру */
export const listenKeys = (on: {
  back: () => void;
  main: () => boolean;
  /* поверх земли открыта карточка */
  reading: () => boolean;
}) =>
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') return on.back();
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    /* кнопка, ссылка и раскрывающийся справочник сработают сами */
    if ((e.target as HTMLElement).closest?.('button, summary, a')) return;
    /* клавишу держат: второе нажатие не нужно. Открыта карточка: пробел её листает, а не тратит деньги под ней */
    if (e.repeat || on.reading()) return;
    e.preventDefault();
    if (on.main()) return;
    (
      document.querySelector<HTMLElement>('#tools .main:not(:disabled)') ??
      document.querySelector<HTMLElement>('#tools button')
    )?.click();
  });
