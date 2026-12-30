/* значки кнопок. Один цвет на прибор: он же у кривой, у слоя и у следа под землёй */
import type { ToolId } from '../core/types';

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
  on: svg('<path d="M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/>'),
  off: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>'),
};
export const TONE: Record<ToolId, string> = {
  mag: '#ff7a5c',
  grav: '#b79dff',
  cur: '#4fdcff',
  ip: '#ff7be0',
  snd: '#f1f6fb',
  soil: '#8ff08a',
  rad: '#ffe96b',
  log: '#a9c7ff',
};
