/* скважины на разрезе. Керн по стволу единственное, что здесь известно точно */
import { DEPTH } from './section';

const TONE = ['#8a6547', '#b4553c', '#dba45f', '#8f8ca3', '#e6d3a8', '#77747a'];
const BODY: Record<string, string> = {
  water: '#35b6e6',
  void: '#000',
  hard: '#3c4454',
  graphite: '#17161a',
  thor: '#e58fa0',
  iron: '#d2563a',
  copper: '#37d394',
  oil: '#2a1a10',
  diamond: '#bfe8ff',
  gold: '#ffd23f',
  uranium: '#c8ff4a',
};
interface Frame {
  X: (x: number) => number;
  top: number;
  bottom: number;
}
export const drawWells = (
  cx: CanvasRenderingContext2D,
  wells: { pts: number[][]; core: { c: number | string; s0: number; s1: number }[] }[],
  plan: number[][] | null,
  ground: (x: number) => number,
  f: Frame,
) => {
  const at = (p: number[]): [number, number] => [
    f.X(p[0]),
    f.top + ((p[1] - ground(p[0])) / DEPTH) * (f.bottom - f.top),
  ];
  const trace = (pts: number[][]) => {
    cx.beginPath();
    pts.forEach((p, i) => (i ? cx.lineTo(...at(p)) : cx.moveTo(...at(p))));
  };
  cx.save();
  cx.lineCap = 'butt';
  cx.lineJoin = 'round';
  if (plan && plan.length > 1) {
    trace(plan);
    cx.setLineDash([5, 4]);
    cx.strokeStyle = 'rgba(8,10,14,.9)';
    cx.lineWidth = 4;
    cx.stroke();
    cx.strokeStyle = '#ffc04a';
    cx.lineWidth = 1.8;
    cx.stroke();
    cx.setLineDash([]);
  }
  for (const w of wells) {
    if (w.pts.length < 2) continue;
    trace(w.pts);
    cx.strokeStyle = 'rgba(6,8,12,.95)';
    cx.lineWidth = 8;
    cx.stroke();
    let s = 0,
      i = 0;
    cx.lineWidth = 5;
    for (const c of w.core) {
      cx.strokeStyle = typeof c.c === 'number' ? TONE[c.c] : (BODY[c.c] ?? '#fff');
      cx.beginPath();
      cx.moveTo(...at(w.pts[i]));
      while (i < w.pts.length - 1 && s < c.s1 - 0.01) {
        s += Math.hypot(w.pts[i + 1][0] - w.pts[i][0], w.pts[i + 1][1] - w.pts[i][1]);
        i++;
        cx.lineTo(...at(w.pts[i]));
      }
      cx.stroke();
    }
    const [x, y] = at(w.pts[w.pts.length - 1]);
    cx.fillStyle = '#fff';
    cx.beginPath();
    cx.arc(x, y, 3, 0, 7);
    cx.fill();
  }
  cx.restore();
};
