/* основные значки кнопок */
const svg = (p: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const ICON: Record<string, string> = {
  mag: svg('<path d="M6 3v9a6 6 0 0 0 12 0V3h-4v9a2 2 0 0 1-4 0V3zM6 7h4M14 7h4"/>'),
  grav: svg('<path d="M9.500 6.500a2.500 2.500 0 1 1 5 0M7 8h10l3 12H4z"/>'),
  cur: svg('<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>'),
  snd: svg('<path d="M3 8q4.500-4 9 0t9 0M3 13q4.500-4 9 0t9 0M3 18q4.500-4 9 0t9 0"/>'),
  ip: svg(
    '<circle cx="7" cy="8" r="2.200"/><circle cx="16" cy="6.500" r="1.400"/><circle cx="15.500" cy="15.500" r="3"/><circle cx="6.500" cy="17" r="1.400"/>',
  ),
  rad: svg(
    '<circle cx="12" cy="12" r="2"/><path d="M12 3a9 9 0 0 1 7.800 4.500L15.500 10M4.200 7.500A9 9 0 0 1 12 3v5M7.500 19.800a9 9 0 0 1-4.500-7.800h5M21 12a9 9 0 0 1-4.500 7.800L14 15.500"/>',
  ),
  soil: svg(
    '<path d="M10 3h4M10.500 3v6L5 19a1.500 1.500 0 0 0 1.400 2h11.200A1.500 1.500 0 0 0 19 19l-5.500-10V3M7.500 15h9"/>',
  ),
  drill: svg(
    '<path d="M8 2h8M9 2v11m6-11v11M9 6l6 2m-6 2 6 2"/><path fill="currentColor" d="M7 13h10l-5 9Z"/>',
  ),
  /* осмотр: глаз в рамке */
  look: svg(
    '<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M6 12q6-7 12 0-6 7-12 0z"/><circle cx="12" cy="12" r="1.300" fill="currentColor"/>',
  ),
  /* планшет со списком: контракты */
  list: svg('<path d="M9 4H6v17h12V4h-3M9 3h6v4H9zM9 12h6M9 16h4"/>'),
  check: svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'),
  book: svg('<path d="M12 6q-4-3-9-2v14q5-1 9 2 4-3 9-2V4q-5-1-9 2zM12 6v14"/>'),
  up: svg('<path d="m6 15 6-6 6 6"/>'),
  down: svg('<path d="m6 9 6 6 6-6"/>'),
  chest: svg(
    '<path d="M12 20C6.500 20 3 16.500 3 12a8.500 8.500 0 0 1 17 0c0 3.500-2.500 6-5.500 6S9 16 9 13.500 10.500 10 12.500 10s2.700 1.300 2.700 2.800-1 2-2 2"/><path d="M12 20h9"/>',
  ),
  on: svg('<path d="M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/>'),
  off: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>'),
};
