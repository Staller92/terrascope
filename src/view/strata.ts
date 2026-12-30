/* слои земли плоскими полосами. Это серая коробка: сюда придут настоящие породы */
import * as THREE from 'three/webgpu';
import type { Body } from '../core/types';

const COLORS = ['#8a6b4f', '#94483a', '#c9a267', '#7d787c', '#b3a182', '#4a4851'];
const BODY: Record<string, string> = {
  iron: '#d2553a',
  copper: '#5fd3a4',
  gold: '#ffd257',
  oil: '#17131a',
  diamond: '#9fe8ff',
  uranium: '#d9e84a',
  hard: '#6d5a86',
  water: '#3f9fe0',
  void: '#0a0a0d',
  graphite: '#39404a',
  thor: '#d79a90',
};
const flat = (color: string) => new THREE.MeshBasicNodeMaterial({ color });

export const buildStrata = (
  layer: (k: number, x: number) => number,
  width: number,
  depth: number,
) => {
  const group = new THREE.Group(),
    step = 20,
    n = width / step;
  for (let k = 0; k < 6; k++) {
    const p: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const x = i * step;
      p.push(x, -layer(k, x), 0, x, k < 5 ? -layer(k + 1, x) : -depth * 3, 0);
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    group.add(new THREE.Mesh(g, flat(COLORS[k])));
  }
  return group;
};

export const buildBodies = (bodies: Body[]) => {
  const group = new THREE.Group();
  for (const b of bodies) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), flat(BODY[b.type]));
    m.position.set(b.x, -b.y, 1);
    m.scale.set(b.a, b.b, 1);
    m.rotation.z = -b.t;
    group.add(m);
  }
  return group;
};
