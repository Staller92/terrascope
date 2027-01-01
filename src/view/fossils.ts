/* окаменелости в стене разреза. Все их бур может забрать и продать музею, поэтому они видны сразу.
   Где лежат и какого размера, решают правила (`src/core/clues.ts`), здесь только картинка */
import * as THREE from 'three/webgpu';
import { texture, uv, vec2, vec3 } from 'three/tsl';
import { hash01 } from '../core/math';
import type { Fossil } from '../core/clues';
import type { RelicId, Session } from '../core/types';
import { RELICS } from '../content/relics';
import { keep, material, noise, ORDER, picture, ramp, type Node } from './art';
import { inRock, seat, type Column } from './inrock';

/* dig: насколько порода ещё прячет находку, tint: чем она окрашена */
interface Dress {
  dig: number;
  tint: [number, number, number];
}
const PLAIN: Dress = { dig: 0.12, tint: [0.92, 0.88, 0.82] },
  DRESS: Partial<Record<RelicId, Dress>> = {
    dino: { dig: 0.3, tint: [1, 0.97, 0.92] },
    fern: { dig: 0.42, tint: [1, 0.97, 0.92] },
    ichthyo: { dig: 0.24, tint: [0.7, 0.56, 0.4] },
    shells: { dig: 0.24, tint: [1, 0.97, 0.92] },
    druse: { dig: 0.1, tint: [1, 0.97, 0.92] },
  };
const art = new Map<string, THREE.Texture>();
/* жеода в стене это скол с кристаллами, а не круглый срез из музея */
const file = (id: string) =>
  id === 'geode' ? 'fossil/druse' : `${RELICS[id as RelicId].big ? 'fossil' : 'relic'}/${id}`;
export const loadFossils = async () => {
  await Promise.all(Object.keys(RELICS).map(async (id) => art.set(id, await picture(file(id)))));
};
const made = new Map<string, THREE.Material>();
/* порода местами ещё не отпустила кость, и цветом они похожи */
const skin = (id: RelicId) => {
  if (!made.has(id)) {
    const { dig, tint } = DRESS[id] ?? PLAIN,
      t: Node = texture(art.get(id)!, vec2(uv().x, uv().y.oneMinus())),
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
export const buildFossils = (s: Session, at: Column) => {
  const group = new THREE.Group(),
    items = s.fossils.map((q: Fossil) => {
      const big = !!RELICS[q.id].big,
        map = art.get(q.id)!.image as { width: number; height: number },
        h = big ? q.h : (q.w * map.height) / map.width,
        mesh = new THREE.Mesh(new THREE.PlaneGeometry(q.w, h), skin(q.id));
      mesh.renderOrder = ORDER.truth + (big ? 6 : 8);
      group.add(mesh);
      return { q, mesh, h, big, tilt: big ? 0 : (hash01(s.seed * 53 + 5, q.x) - 0.5) * 2.4 };
    });
  const settle = (to: Column) => {
    for (const { q, mesh, tilt } of items) {
      const p = seat(to, q);
      mesh.position.set(q.x, -p.y, 0);
      mesh.rotation.z = p.tilt + tilt;
    }
  };
  settle(at);
  return {
    group,
    settle,
    /* бур забрал находку: в стене её больше нет */
    take(id: RelicId, x: number) {
      const v = items
        .filter((i) => i.q.id === id && i.mesh.visible)
        .sort((a, b) => Math.abs(a.q.x - x) - Math.abs(b.q.x - x))[0];
      if (v) v.mesh.visible = false;
    },
    at(x: number, y: number): RelicId | null {
      return (
        items.find(
          ({ q, mesh, h, big }) =>
            mesh.visible &&
            Math.abs(q.x - x) < (big ? q.w * 0.46 : 34) &&
            Math.abs(-mesh.position.y - y) < (big ? h * 0.45 : 32),
        )?.q.id ?? null
      );
    },
  };
};
