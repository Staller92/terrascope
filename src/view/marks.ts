/* показания и скважины поверх земли. Только то, что пришло из сессии */
import * as THREE from 'three/webgpu';
import type { Hole, Reading, Session } from '../core/types';

const line = (pts: number[][], color: string, z = 3) => {
  const g = new THREE.BufferGeometry().setFromPoints(
    pts.map(([x, y]) => new THREE.Vector3(x, -y, z)),
  );
  return new THREE.Line(g, new THREE.LineBasicNodeMaterial({ color }));
};
const dots = (pts: number[][], color: string, r: number) => {
  const m = new THREE.InstancedMesh(
    new THREE.CircleGeometry(r, 10),
    new THREE.MeshBasicNodeMaterial({ color }),
    pts.length,
  );
  pts.forEach(([x, y], i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, -y, 2)));
  return m;
};
/* во сколько метров высоты над землёй превращается единица показания */
const SCALE: Partial<Record<string, number>> = { mag: 0.6, grav: 300, soil: 22, rad: 22 };

export const buildReading = (s: Session, o: Reading) => {
  const group = new THREE.Group();
  const zero = o.id === 'soil' || o.id === 'rad' ? 1 : 0;
  if (SCALE[o.id])
    group.add(
      line(
        o.pts.map((p: number[]) => [p[0], s.ground(p[0]) - 60 - (p[1] - zero) * SCALE[o.id]!]),
        '#ffffff',
      ),
    );
  if (o.id === 'cur' || o.id === 'ip') {
    const hit: number[][] = [],
      miss: number[][] = [];
    for (let i = 0; i < o.v.length; i++) {
      const v = o.v[i];
      if (!(Math.abs(v) > 0.22)) continue;
      const x = o.gx + (i % o.nx) * o.st;
      (v > 0 ? hit : miss).push([x, s.ground(x) + Math.floor(i / o.nx) * o.st]);
    }
    if (hit.length)
      group.add(dots(hit, o.id === 'ip' ? '#ff7be0' : '#4fe0ff', o.id === 'ip' ? 3 : 5));
    if (miss.length) group.add(dots(miss, '#ff8a3c', 5));
  }
  if (o.id === 'snd')
    for (const l of o.lines)
      if (l.s > 0.25) group.add(line(l.p, l.s > 0.6 ? '#ffffff' : '#aab6be'));
  if (o.id === 'log' && o.min) group.add(dots([[o.min[0], o.min[1]]], '#a9c7ff', 12));
  return group;
};

export const buildHole = (h: Hole) => {
  const pts: number[][] = [];
  let s = 0;
  for (let i = 0; i < h.pts.length && s <= h.s; i++) {
    if (i) s += Math.hypot(h.pts[i][0] - h.pts[i - 1][0], h.pts[i][1] - h.pts[i - 1][1]);
    pts.push(h.pts[i]);
  }
  return line(pts, h.end === 'hit' ? '#ffd257' : '#10151b', 4);
};
