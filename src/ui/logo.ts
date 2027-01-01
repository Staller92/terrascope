/* знак и имя игры. Тот же знак стоит на заставке в index.html: поменял здесь, поменяй и там */
export const MARK =
  '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M5 25 17 9l6 8 5-6 15 14"/><path d="M5 25h38M8 32q8-4 16 0t16 0M13 39q5.500-3 11 0t11 0"/></svg>';
export const logo = (line: string) => {
  const e = document.createElement('div');
  e.className = 'logo';
  e.innerHTML = `${MARK}<b>Terrascope</b>`;
  const p = document.createElement('p');
  p.textContent = line;
  e.append(p);
  return e;
};
