/* лента вдоль линии: из неё труба, трещина и кривые приборов.
   along: метры от начала, off: метры от середины, side: куда смотрит край */
import * as THREE from 'three/webgpu';

export const ribbon = (pts: number[][], half: number, lift = 0) => {
  const p: number[] = [],
    along: number[] = [],
    off: number[] = [],
    side: number[] = [],
    idx: number[] = [];
  let s = 0;
  pts.forEach(([x, y], i) => {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(pts.length - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      nx = (b[1] - a[1]) / l,
      ny = (b[0] - a[0]) / l; /* глубина вниз, экран вверх: знак уже учтён */
    if (i) s += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    for (const q of [-1, 1]) {
      p.push(x + nx * half * q, -y + lift + ny * half * q, 0);
      along.push(s);
      off.push(half * q);
      side.push(nx, ny);
    }
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  g.setAttribute('off', new THREE.Float32BufferAttribute(off, 1));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 2));
  g.setIndex(idx);
  return { geometry: g, length: s };
};
