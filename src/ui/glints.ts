/* редкие искры на том, что можно рассмотреть: след руды, кость, камни на земле. Одинаковые у всех, поэтому не подсказка,
   а приглашение. Рассмотрел, и искра там больше не загорается */
export interface Spot {
  key: string;
  x: number;
  y: number;
}
const TURN = 15; /* секунд между вспышками одного места: на экране их одна или две */
export const createGlints = () => {
  const root = document.createElement('div'),
    made = new Map<string, HTMLElement>();
  root.className = 'glints';
  return {
    root,
    draw(spots: Spot[]) {
      const live = new Set(spots.map((s) => s.key));
      for (const [key, e] of made)
        if (!live.has(key)) {
          e.remove();
          made.delete(key);
        }
      spots.forEach((s, i) => {
        let e = made.get(s.key);
        if (!e) {
          e = document.createElement('i');
          e.style.animationDuration = `${TURN}s`;
          e.style.animationDelay = `${1.5 + ((i * 0.618) % 1) * TURN}s`;
          made.set(s.key, e);
          root.append(e);
        }
        e.style.translate = `${Math.round(s.x)}px ${Math.round(s.y)}px`;
      });
    },
  };
};
