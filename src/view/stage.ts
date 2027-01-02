/* ═══ СЦЕНА ═══ камера, прокрутка, приближение и кадры. Метры карты: x вправо, глубина вниз.
   ?still в адресе останавливает движение: так снимаются образцы */
import * as THREE from 'three/webgpu';
import { quiet, time } from './art';
import { keepInside, restTop, SKY, viewOf, ZOOM, zoomAt, type Eye, type View } from './frame';

const query = new URLSearchParams(location.search);
export const STILL = query.has('still');
/* ?still&at=0.5 замирает посреди сцены прибора или бурения */
const POSE = +(query.get('at') ?? 1);

export interface Tween {
  finish: () => void;
  done: Promise<void>;
}
export interface Stage {
  scene: THREE.Scene;
  render: () => void;
  resize: (width: number, depth: number, footer: number) => void;
  toWorld: (px: number, py: number) => { x: number; y: number };
  toScreen: (x: number, y: number) => { x: number; y: number };
  look: (x: number) => void;
  home: () => void;
  drag: (px: number, py: number) => void;
  /* отпустили на ходу, точек экрана в секунду: долина ещё немного скользит. 0 останавливает */
  glide: (px: number) => void;
  zoom: (k: number, px: number, py: number) => void;
  /* сколько метров по ширине видно без приближения */
  full: () => number;
  center: () => number;
  span: () => number;
  /* сколько метров по ширине будет видно, когда камера доедет */
  reach: () => number;
  onFrame: (f: (dt: number) => void) => void;
  tween: (seconds: number, f: (t: number) => void) => Tween;
  /* подъехать к месту съёмки: сколько метров вокруг показать. null возвращает, как было */
  visit: (v: { x: number; wide: number; up: number; deep: number } | null) => void;
  calm: (v: number) => void;
  /* ехать за долотом: tall метров по высоте над кнопками, at на какой доле высоты держать точку. null отпускает */
  follow: (v: { x: number; y: number; tall: number; at: number } | null) => void;
  /* прогулка: камера стоит на лугу и ходит только вбок, земля под ногами у нижнего края. null возвращает к работе */
  stroll: (ground: ((x: number) => number) | null, sill?: number) => void;
  /* отъехать и показать участок целиком */
  rest: (x: number, see?: number | null) => void;
  /* толчок камеры, сила в точках экрана */
  shake: (v: number) => void;
  /* прожить столько секунд разом: для снимков и проверок. show: нарисовать последний кадр */
  advance: (seconds: number, show?: boolean) => void;
  /* лупа: квадрат стены шириной wide единиц вокруг точки, заново нарисованный крупно */
  loupe: (x: number, y: number, wide: number, to: HTMLCanvasElement) => void;
  /* сколько работы у видеокарты в последнем кадре: для замеров */
  stats: () => { calls: number; triangles: number; textures: number; shapes: number };
}

export const createStage = async (canvas: HTMLCanvasElement): Promise<Stage> => {
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: true,
    /* рисуем через WebGL 2: он есть везде и проверен. WebGPU включается для пробы: ?webgpu */
    forceWebGL: !query.has('webgpu'),
  });
  await renderer.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a1512');
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 100;
  camera.near = 0.1;
  camera.far = 200;
  const map = { width: 0, depth: 0, clear: 1 };
  /* now то, что видно, aim то, куда плавно едем */
  let now: Eye & View = { x: 0, top: SKY, z: 1, wide: 1, tall: 1 },
    aim: Eye & View = { ...now },
    hush = 0,
    last = 0,
    back: Eye | null = null,
    chase: { x: number; y: number; tall: number; at: number } | null = null,
    walk: ((x: number) => number) | null = null,
    sill = 0 /* высота нижней строки на прогулке, px */,
    near = 1 /* во сколько раз приблизились на прогулке */,
    jolt = 0,
    slide = 0,
    own = false /* игрок сам сдвинул или приблизил карту */,
    pace = 9;
  const each: ((dt: number) => void)[] = [],
    tweens = new Set<{ t: number; seconds: number; f: (t: number) => void; done: () => void }>();

  const point = (e: Eye) => {
    aim = { ...aim, ...keepInside(e, map.width, map.depth, aim, map.clear) };
  };
  /* в развязке руда должна попасть в кадр, даже если она у самого дна, а экран низкий */
  let must: number | null = null;
  const calmTop = () =>
    Math.min(
      restTop(aim, map.depth, map.clear),
      must === null ? Infinity : 0.78 * aim.tall * map.clear - must,
    );
  const chasing = () => {
    if (!chase) return;
    const clear = aim.tall * map.clear,
      z = Math.max(1, clear / chase.tall),
      free = Math.max(0, map.width - aim.wide / z) / 2;
    aim.z = z;
    aim.x = Math.min(map.width / 2 + free, Math.max(map.width / 2 - free, chase.x));
    aim.top = Math.min(
      SKY,
      Math.max(SKY - Math.max(0, SKY + map.depth - clear / z), -chase.y + chase.at * chase.tall),
    );
  };
  /* столько единиц помещается вширь. Меньше нельзя: картинка долины станет мутной */
  const STROLL = { narrow: 560, wide: 1150, sky: 980 };
  const EDGE = 1980;
  const strolling = () => {
    if (!walk) return;
    /* выше неба камера не смотрит: на узком высоком экране долина просто ближе */
    const wide = Math.min(
        (innerWidth < innerHeight ? STROLL.narrow : STROLL.wide) / near,
        (STROLL.sky * innerWidth) / (innerHeight - sill),
      ),
      z = aim.wide / wide;
    aim.z = z;
    /* дальше участка долина продолжается: слева скалы и водопад, справа озеро. Луг под ногами кончается у EDGE */
    aim.x = Math.min(
      map.width / 2 + EDGE - wide / 2,
      Math.max(map.width / 2 - EDGE + wide / 2, aim.x),
    );
    /* край луга прячется за нижней строкой целиком, даже на склоне: меряем по самому высокому месту в кадре */
    let high = Infinity;
    for (let i = -4; i <= 4; i++)
      high = Math.min(high, walk(Math.min(map.width, Math.max(0, aim.x + (i / 8) * wide))));
    aim.top = ((1 - sill / innerHeight) * aim.tall) / z - high;
  };
  const step = (dt: number) => {
    if (!map.width) return; /* окна ещё нет */
    if (!STILL) time.value += dt;
    if (slide) {
      if (chase || back) slide = 0;
      else {
        const by = (slide * dt * aim.wide) / aim.z / innerWidth,
          x = aim.x - by;
        slide *= Math.exp(-dt * 3.4);
        if (walk) aim.x = x;
        else point({ ...aim, x });
        if (Math.abs(slide) < 12) slide = 0;
      }
    }
    chasing();
    strolling();
    /* за долотом едем мягче, чем за пальцем */
    pace += ((chase ? 3.6 : 9) - pace) * Math.min(1, dt * 1.6);
    const k = STILL ? 1 : 1 - Math.exp(-dt * pace);
    for (const q of ['x', 'top', 'z', 'wide', 'tall'] as const) now[q] += (aim[q] - now[q]) * k;
    quiet.value += (hush - quiet.value) * (STILL ? 1 : Math.min(1, dt * 4));
    for (const w of [...tweens]) {
      w.t = Math.min(1, w.t + dt / w.seconds);
      w.f(w.t);
      if (w.t === 1) {
        tweens.delete(w);
        w.done();
      }
    }
    const wide = now.wide / now.z;
    jolt *= Math.exp(-dt * 7);
    if (jolt < 0.05) jolt = 0;
    camera.position.x = (Math.sin(time.value * 91) * jolt * wide) / innerWidth;
    camera.position.y = (Math.cos(time.value * 117) * jolt * wide) / innerWidth;
    camera.left = now.x - wide / 2;
    camera.right = now.x + wide / 2;
    camera.top = now.top;
    camera.bottom = now.top - now.tall / now.z;
    camera.updateProjectionMatrix();
    for (const f of each) f(dt);
  };
  let glass: { x: number; y: number; wide: number; to: HTMLCanvasElement } | null = null;
  /* лишний кадр крупным планом: забираем середину и сразу рисуем обычный поверх, игрок его не видит */
  const magnify = () => {
    const { x, y, wide, to } = glass!,
      { left, right, top, bottom, position } = camera,
      at = position.clone(),
      side = Math.min(canvas.width, canvas.height),
      w = (wide / 2) * (canvas.width / side),
      h = (wide / 2) * (canvas.height / side);
    glass = null;
    position.set(0, 0, at.z);
    Object.assign(camera, { left: x - w, right: x + w, top: h - y, bottom: -h - y });
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    to.getContext('2d')!.drawImage(
      canvas,
      (canvas.width - side) / 2,
      (canvas.height - side) / 2,
      side,
      side,
      0,
      0,
      to.width,
      to.height,
    );
    position.copy(at);
    Object.assign(camera, { left, right, top, bottom });
    camera.updateProjectionMatrix();
  };
  const frame = (dt: number) => {
    step(dt);
    if (!map.width) return;
    if (glass) magnify();
    renderer.render(scene, camera);
  };
  if (!STILL)
    renderer.setAnimationLoop((t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000 || 0.016);
      last = t;
      frame(dt);
    });

  return {
    scene,
    render: () => STILL && frame(0),
    resize(width, depth, footer) {
      const v = viewOf(width, depth, footer, innerWidth, innerHeight);
      if (!v) return;
      renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      renderer.setSize(innerWidth, innerHeight, false);
      const first = !map.width;
      Object.assign(map, { width, depth, clear: 1 - Math.min(0.6, footer / innerHeight) });
      Object.assign(aim, v);
      if (first || (!chase && !walk))
        point(first || !own ? { x: first ? width / 2 : aim.x, top: calmTop(), z: 1 } : aim);
      if (first) now = { ...aim };
    },
    toWorld: (px, py) => ({
      x: now.x + (px / innerWidth - 0.5) * (now.wide / now.z),
      y: -(now.top - (py / innerHeight) * (now.tall / now.z)),
    }),
    toScreen: (x, y) => ({
      x: ((x - now.x) / (now.wide / now.z) + 0.5) * innerWidth,
      y: ((now.top + y) / (now.tall / now.z)) * innerHeight,
    }),
    look: (x) => (walk ? (aim.x = x) : point({ ...aim, x })),
    stroll(ground, px = 0) {
      sill = px;
      walk = ground;
      near = 1;
      if (walk) return void (chase = back = null);
      own = false;
      point({ x: aim.x, top: calmTop(), z: 1 });
    },
    home: () => {
      back = must = null;
      own = false;
      point({ x: map.width / 2, top: calmTop(), z: 1 });
    },
    drag: (px, py) => {
      if (walk) return void (aim.x -= (px / innerWidth) * (aim.wide / aim.z));
      back = null; /* игрок сам взялся за карту: больше не возвращаем */
      own = true;
      point({
        ...aim,
        x: aim.x - (px / innerWidth) * (aim.wide / aim.z),
        top: aim.top + (py / innerHeight) * (aim.tall / aim.z),
      });
    },
    glide: (px) => (slide = STILL ? 0 : Math.max(-2600, Math.min(2600, px))),
    zoom: (k, px, py) => {
      if (walk) return void (near = Math.min(1.5, Math.max(0.8, near * k)));
      back = null;
      own = true;
      point(zoomAt(aim, aim, k, px / innerWidth, py / innerHeight));
    },
    visit(v) {
      if (!v) {
        if (back) point(own ? back : { ...back, top: calmTop(), z: 1 });
        back = null;
        return;
      }
      back ??= { x: aim.x, top: aim.top, z: aim.z };
      /* на узком экране место съёмки не должно уехать за край, когда камера вернётся */
      if (Math.abs(v.x - back.x) > (0.28 * aim.wide) / back.z) back.x = v.x;
      const z = Math.max(1, Math.min(aim.wide / v.wide, (aim.tall * map.clear) / (v.up + v.deep)));
      point({ x: v.x, z, top: v.up });
    },
    full: () => aim.wide,
    center: () => now.x,
    span: () => now.wide / now.z,
    reach: () => aim.wide / aim.z,
    onFrame: (f) => each.push(f),
    tween(seconds, f) {
      if (STILL) {
        time.value = 3.3;
        f(POSE);
        return { finish: () => f(1), done: POSE < 1 ? new Promise(() => {}) : Promise.resolve() };
      }
      let end = () => {};
      const done = new Promise<void>((r) => (end = r)),
        w = { t: 0, seconds, f, done: end };
      tweens.add(w);
      return { finish: () => (w.t = 1), done };
    },
    calm: (v) => (hush = v),
    follow(v) {
      if (chase && !v) point({ x: aim.x, top: aim.top, z: Math.min(aim.z, ZOOM) });
      chase = v;
    },
    rest(x, see = null) {
      must = see;
      chase = back = null;
      own = false;
      point({ x, top: calmTop(), z: 1 });
    },
    shake: (v) => (jolt = Math.max(jolt, STILL ? 0 : v)),
    loupe: (x, y, wide, to) => (glass = { x, y, wide, to }),
    advance(seconds, show = true) {
      for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30);
      if (show) frame(0);
    },
    stats: () => ({
      calls: renderer.info.render.drawCalls,
      triangles: renderer.info.render.triangles,
      textures: renderer.info.memory.textures,
      shapes: renderer.info.memory.geometries,
    }),
  };
};
