/* окаменелости в стене разреза. Мелкие (раковины, трилобиты, жеоды) бур может забрать: это те самые находки.
   Крупные скелеты и папоротники для красоты и знания: каждый живёт в своей породе. К руде отношения не имеют */
import * as THREE from 'three/webgpu';
import { texture, uv, vec2, vec3 } from 'three/tsl';
import type { Fossil, InLayer, Trace } from '../core/clues';
import { hash01 } from '../core/math';
import type { RelicId, Session } from '../core/types';
import { RELICS } from '../content/relics';
import { keep, material, noise, ORDER, picture, ramp, type Node } from './art';
import { inRock, seat, type Column } from './inrock';

/* размер в единицах карты: ширина и высота картинки */
const SMALL: Record<RelicId, number> = {
  tusk: 74,
  tooth: 40,
  trilobite: 46,
  ammonite: 52,
  geode: 74,
  meteorite: 50,
};
/* слой, ширина, высота, сколько штук. dig: насколько порода ещё прячет находку, tint: чем она окрашена */
const LARGE: {
  id: string;
  k: number;
  w: number;
  h: number;
  n: number;
  dig: number;
  tint?: [number, number, number];
}[] = [
  { id: 'dino', k: 2, w: 288, h: 184, n: 1, dig: 0.3 },
  { id: 'fern', k: 3, w: 200, h: 136, n: 2, dig: 0.42 },
  { id: 'ichthyo', k: 4, w: 280, h: 100, n: 1, dig: 0.24, tint: [0.7, 0.56, 0.4] },
  { id: 'shells', k: 4, w: 240, h: 74, n: 2, dig: 0.24 },
  { id: 'druse', k: 5, w: 176, h: 92, n: 1, dig: 0.1 },
];
const art = new Map<string, THREE.Texture>();
export const loadFossils = async () => {
  await Promise.all([
    /* жеода в стене это скол с кристаллами, а не круглый срез из музея */
    ...Object.keys(SMALL).map(async (id) =>
      art.set(id, await picture(id === 'geode' ? 'fossil/druse' : `relic/${id}`)),
    ),
    ...LARGE.map(async (q) => art.set(q.id, await picture(`fossil/${q.id}`))),
  ]);
};
const made = new Map<string, THREE.Material>();
/* порода местами ещё не отпустила кость, и цветом они похожи */
const skin = (id: string, dig: number, tint: [number, number, number]) => {
  if (!made.has(id)) {
    const t: Node = texture(art.get(id)!, vec2(uv().x, uv().y.oneMinus())),
      free = ramp(dig - 0.07, dig + 0.05, noise(210).r.mul(0.7).add(noise(66).g.mul(0.3)));
    made.set(
      id,
      keep(
        material(
          inRock(t.rgb.mul(vec3(...tint)).mul(noise(120).b.mul(0.5).add(0.74))),
          t.a.mul(free),
        ),
      ),
    );
  }
  return made.get(id)!;
};
interface Item extends InLayer {
  id: string;
  mesh: THREE.Mesh;
  tilt: number;
  big: boolean;
  w: number;
  h: number;
}
export const buildFossils = (s: Session, at: Column) => {
  const group = new THREE.Group(),
    items: Item[] = [],
    busy: { x: number; k: number; w: number }[] = [
      ...s.traces.map((q: Trace) => ({ x: q.x, k: q.k, w: q.r * 2.2 })),
      ...s.fossils.map((q: Fossil) => ({ x: q.x, k: q.k, w: SMALL[q.id] })),
    ],
    r = (n: number) => hash01(s.seed * 53 + 5, n);
  const add = (
    id: string,
    q: InLayer,
    w: number,
    h: number,
    tilt: number,
    m: THREE.Material,
    big: boolean,
  ) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.renderOrder = ORDER.truth + (big ? 6 : 8);
    group.add(mesh);
    items.push({ ...q, id, mesh, tilt, big, w, h });
  };
  for (const q of s.fossils) {
    const map = art.get(q.id)!.image as { width: number; height: number },
      w = SMALL[q.id];
    add(
      q.id,
      q,
      w,
      (w * map.height) / map.width,
      (r(q.x) - 0.5) * 2.4,
      skin(q.id, 0.12, [0.92, 0.88, 0.82]),
      false,
    );
  }
  let n = 900;
  for (const L of LARGE)
    for (let i = 0; i < L.n; i++) {
      if (r(n++) > 0.8) continue;
      for (let t = 0; t < 14; t++) {
        const x = L.w * 0.6 + r(n++) * (s.W - 1.2 * L.w),
          q = { x, k: L.k, f: 0.5 },
          tall = Math.min(
            seat(at, { ...q, x: x - L.w / 3 }).tall,
            seat(at, { ...q, x: x + L.w / 3 }).tall,
          ),
          fit = Math.min(1, (tall * (L.id === 'dino' ? 1.04 : 0.9)) / L.h);
        /* в тонкий слой большой скелет не лезет: лучше без него, чем кукольный */
        if (
          fit < 0.45 ||
          busy.some((b) => b.k === L.k && Math.abs(b.x - x) < (b.w + L.w * fit) * 0.55)
        )
          continue;
        busy.push({ x, k: L.k, w: L.w * fit });
        add(L.id, q, L.w * fit, L.h * fit, 0, skin(L.id, L.dig, L.tint ?? [1, 0.97, 0.92]), true);
        break;
      }
    }
  const settle = (to: Column) => {
    for (const q of items) {
      const p = seat(to, q);
      q.mesh.position.set(q.x, -p.y, 0);
      q.mesh.rotation.z = p.tilt + q.tilt;
    }
  };
  settle(at);
  return {
    group,
    settle,
    /* бур забрал находку: в стене её больше нет */
    take(id: string, x: number) {
      const q = items
        .filter((v) => !v.big && v.id === id && v.mesh.visible)
        .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
      if (q && Math.abs(q.x - x) < 60) q.mesh.visible = false;
    },
    at(x: number, y: number) {
      const q = items.find(
        (v) =>
          v.mesh.visible &&
          Math.abs(v.x - x) < (v.big ? v.w * 0.46 : 34) &&
          Math.abs(-v.mesh.position.y - y) < (v.big ? v.h * 0.45 : 32),
      );
      return q ? { id: q.id, relic: q.big ? null : RELICS[q.id as RelicId] } : null;
    },
  };
};
