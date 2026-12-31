/* клавиши: пробел и ввод заказывают съёмку, на буровой жмут главную кнопку, а на ходу стоп. Escape возвращает к осмотру */
export const listenKeys = (on: { back: () => void; main: () => boolean }) =>
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') return on.back();
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    if ((e.target as HTMLElement).closest?.('button')) return; /* кнопка нажмётся сама */
    e.preventDefault();
    if (on.main()) return;
    (
      document.querySelector<HTMLElement>('#tools .main:not(:disabled)') ??
      document.querySelector<HTMLElement>('#tools button')
    )?.click();
  });
