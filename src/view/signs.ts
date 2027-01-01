/* приметы на земле: рыжие камни, кварц, озерцо. Правила знали о них и раньше, теперь их видно.
   Бывают ложными, а настоящая руда бывает без приметы. Рядом приметы недр: родник, просадка, чёрные валуны.
   Картинки: art/blender/signs.py */
import * as THREE from 'three/webgpu';
import { texture, uv, vec2 } from 'three/tsl';
import type { Session } from '../core/types';
import { keep, material, ORDER, picture, type Node } from './art';

export const SIGNS = [
  'rust',
  'green',
  'seep',
  'pond',
  'quartz',
  'yellow',
  'spring',
  'sink',
  'boulder',
];
/* всё, что стоит на земле: приметы руды и приметы недр */
export const onGround = (s: Session) => [...s.signs, ...s.marks];
/* ширина в единицах карты и какая доля картинки лежит ниже линии земли */
const WIDE = 210,
  RATIO = 1.05 / 2.8,
  SINK = 0.13;
const art = new Map<string, THREE.Texture>(),
  skins = new Map<string, THREE.Material>();
export const loadSigns = async () => {
  await Promise.all(SIGNS.map(async (k) => art.set(k, await picture(`sign/${k}`))));
};
const look = (k: string) => {
  if (!skins.has(k)) {
    const t: Node = texture(art.get(k)!, vec2(uv().x, uv().y.oneMinus()));
    skins.set(k, keep(material(t.rgb, t.a)));
  }
  return skins.get(k)!;
};
export const buildSigns = (s: Session) => {
  const group = new THREE.Group();
  for (const q of onGround(s)) {
    if (!art.has(q.k)) continue;
    const h = WIDE * RATIO,
      m = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, h), look(q.k));
    m.position.set(q.x, -s.ground(q.x) + h / 2 - h * SINK + 9, 0);
    m.renderOrder = ORDER.near + 1;
    group.add(m);
  }
  return group;
};
/* примета под пальцем. depth: ниже земли плюс, выше минус */
export const signAt = (s: Session, x: number, depth: number) =>
  depth > 25 || depth < -70
    ? null
    : (onGround(s)
        .filter((q) => Math.abs(q.x - x) < WIDE * 0.5)
        .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]?.k ?? null);
