/* магнитка: дрон тянет датчик на тросе. Силовые линии вспыхивают там, где кривая выше */
import * as THREE from 'three/webgpu';
import { float, mix, uniform, uv, vec3 } from 'three/tsl';
import { ORDER, ramp, time, type Node } from '../art';
import { add, clamp01, ease, glow, rotor, sprite, valueAt, type Survey } from './kit';

const HEIGHT = 96,
  R = 330,
  K = 1.7,
  BLADES = [-44, -30, 0, 30, 44].map((x) => x * K);

export const magnet: Survey = (s, o) => {
  const group = new THREE.Group(),
    drone = sprite('drone', K),
    a = Math.max(0, o.x - o.half),
    b = Math.min(s.W, o.x + o.half),
    top = Math.max(90, ...o.pts.map((p: number[]) => Math.abs(p[1])));
  const pull: Node = uniform(0),
    alive: Node = uniform(0);
  /* линии поля диполя: расстояние, делённое на квадрат синуса, вдоль линии не меняется */
  const q = uv()
      .sub(0.5)
      .mul(2 * R),
    r = q.length().max(1),
    sin = q.x.abs().div(r),
    line = r.div(sin.mul(sin).max(0.02)),
    wave = line.div(58).sub(time.mul(1.5)).fract().sub(0.5).abs(),
    thin = ramp(0.2, 0.03, wave)
      .mul(ramp(R, 40, r))
      .mul(ramp(0.12, 0.45, sin));
  const color = mix(vec3(1, 0.78, 0.5), vec3(1, 0.24, 0.1), pull);
  const field = add(
    new THREE.PlaneGeometry(2 * R, 2 * R),
    glow(color, thin.mul(pull.mul(0.95).add(0.2)).mul(alive)),
    ORDER.well + 2,
  );
  /* пятно на земле под датчиком */
  const spot = uv().sub(0.5).mul(2),
    beam = add(
      new THREE.PlaneGeometry(260, 900),
      glow(
        color,
        ramp(1, 0, spot.x.abs())
          .mul(ramp(1, -0.2, spot.y.negate()))
          .mul(pull.mul(0.34).add(0.05))
          .mul(alive)
          .mul(float(1)),
      ),
      ORDER.field + 3,
    );
  const blades = BLADES.map(() => rotor(19 * K));
  group.add(beam, field, drone.mesh, ...blades);
  const where = (p: number) => a + (b - a) * ease(clamp01((p - 0.06) / 0.88));
  return {
    group,
    seconds: 3.6,
    where,
    step(p) {
      const x = where(p),
        out = clamp01(p / 0.08) * clamp01((1 - p) / 0.07),
        lift = (1 - clamp01(p / 0.1)) * 180 + (1 - clamp01((1 - p) / 0.08)) * 220,
        t = time.value,
        y = s.ground(x) - HEIGHT - lift + 4 * Math.sin(t * 3.1),
        tilt = -0.07 + 0.02 * Math.sin(t * 5);
      drone.alpha.value = out;
      drone.put(x, y, tilt);
      blades.forEach((m, i) => {
        m.position.set(x + BLADES[i], -y + 86 * K + BLADES[i] * tilt, 0);
        m.visible = out > 0.5;
      });
      field.position.set(x, -y + 16 * K, 0);
      beam.position.set(x, -s.ground(x) - 450, 0);
      alive.value = out;
      pull.value = clamp01(Math.abs(valueAt(o.pts, x)) / top) ** 1.4;
    },
  };
};
