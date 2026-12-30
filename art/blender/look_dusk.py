"""Направление вида «ВЕЧЕР, КРУПНЫЕ ГРАНИ»: графичный low-poly в сумерках по настоящей карте из игры.
npm run world -- copper 12        сначала карта
python3 art/blender/look_dusk.py dusk art/out/look-dusk.png 960 24
Все грани нарезаны нарочно: границы пород, полости и скважина это рёбра сетки, а не шум по мелкой сетке."""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
from kit import *

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = os.path.abspath(args[1] if len(args) > 1 else 'art/out/look-dusk.png')
WIDTH, SAMPLES = int(args[2]) if len(args) > 2 else 960, int(args[3]) if len(args) > 3 else 24
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W = json.load(open(os.path.join(ROOT, 'art/out/world.json')))
U, SPAN, UP, EYE = 100.0, 1900.0, 4.0, 1.7  # метров в единице; ширина кадра; неба над землёй; высота глаза

# ─── палитра: холодная тень, тёплый закат, три огня (лампы, руда, вода) ───
ROCK = ['#54415c', '#a4606c', '#d8b48e', '#4b7391', '#b9b8d6', '#40477c']
GRASS = ['#3c6b68', '#4a7a6b', '#5f8a68', '#7f9666']
SPRUCE = ['#1f4350', '#28545a', '#1a3547', '#356458']
SKY = [(0.0, '#ffc08e'), (0.3, '#f3a493'), (0.52, '#ad8ab2'), (0.74, '#6473a9'), (1.0, '#2c477d')]
HAZE, SNOW, CLIFF, FOOT = '#7f95c4', '#f4eaec', '#64789f', '#42648a'
AMBER, COPPER, TEAL = '#ffc163', ['#dd7336', '#f0a263', '#c45a2c'], '#3bb8a4'

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(W['seed'])
xs = np.array(W['xs'], float)
target = next(b for b in W['bodies'] if b['target'])
X0 = float(np.clip(target['x'] - SPAN * 0.42, 0, W['W'] - SPAN))
layer = lambda k, x: np.interp(np.asarray(x) + X0, xs, W['layers'][k])
rgb = lambda h: np.array(hexrgb(h))
matte = paint('краска', 0.92)


def glow_paint(name, strength):
    m = paint(name, 0.5)
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    t.links.new(b.inputs['Base Color'].links[0].from_socket, b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = strength
    return m


def facets(name, V, F, C, material=matte):
    """треугольники, у каждого свой ровный цвет"""
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(V, float).tolist(), [], np.asarray(F, int).tolist())
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    C = np.concatenate([np.clip(np.asarray(C, float), 0, 4), np.ones((len(C), 1))], 1)
    a.data.foreach_set('color', np.repeat(C, 3, 0).reshape(-1).astype(np.float32))
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def cut(points, chains):
    """триангуляция, где каждая ломаная обязана стать рёбрами"""
    P, E = [Vector(map(float, p)) for p in points], []
    for c in chains:
        E += [(len(P) + i, len(P) + i + 1) for i in range(len(c) - 1)]
        P += [Vector(map(float, p)) for p in c]
    v, _, f, *_ = delaunay_2d_cdt(P, E, [], 0, 1e-4)
    return np.array([tuple(p) for p in v]), np.array([tuple(t) for t in f])


def inside(poly, x, z):
    hit, q = np.zeros(np.shape(x), bool), np.roll(poly, -1, 0)
    for (ax, az), (bx, bz) in zip(poly, q):
        if az != bz:
            hit ^= ((az > z) != (bz > z)) & (x < (bx - ax) * (z - az) / (bz - az) + ax)
    return hit


def near(chain, x, z):
    """расстояние до ломаной"""
    d = np.full(np.shape(x), 1e9)
    for a, b in zip(chain[:-1], chain[1:]):
        e = b - a
        t = np.clip(((x - a[0]) * e[0] + (z - a[1]) * e[1]) / (e @ e), 0, 1)
        d = np.minimum(d, np.hypot(x - a[0] - t * e[0], z - a[1] - t * e[1]))
    return d


# ─── срез: ломаные кровли, под каждой светлая фаска, внутри пласта свои прослои ───
FA, CRACK = W['faults'][0], 3.6
fault = lambda z: FA['x'] - X0 + FA['k'] * (z - layer(0, FA['x'] - X0))
LO, HI, BOTTOM = -450.0, SPAN + 450, 900.0


def strata(fn, step, seed):
    r = np.random.default_rng(seed)
    knots = np.arange(LO, HI + step, step)
    knots[1:-1] += (r.random(len(knots) - 2) - 0.5) * step * 0.6
    out = []
    for s in (-1, 1):
        xe = FA['x'] - X0
        for _ in range(12):
            ze = float(fn(xe + 26 * s))
            xe = fault(ze) + CRACK * s
        k = knots[knots < xe - 40] if s < 0 else knots[knots > xe + 40]
        body, end = np.stack([k, fn(k)], -1), np.array([[xe, ze]])
        out.append(np.concatenate([body, end] if s < 0 else [end, body]))
    return out


def between(k, t):
    return lambda x: layer(k, x) * (1 - t) + layer(k + 1, x) * t


BANDS, LINES = [], []  # полоса: слой, тон, фаска ли
STEP, BEDS = [95, 130, 150, 140, 135, 150], {2: [(0.34, 0.88), (0.5, 1.06), (0.8, 0.92)], 3: [(0.2, 0.8), (0.33, 1.16), (0.5, 0.86), (0.6, 1.22), (0.8, 0.84)]}
for k in range(6):
    LINES += [strata(lambda x: layer(k, x), STEP[k], 10 + k), strata(lambda x: layer(k, x) + (7 if k < 2 else 13), STEP[k], 10 + k)]
    BANDS += [(k, 1.26, True), (k, 1.0, False)]
    for t, tone in BEDS.get(k, []):
        LINES.append(strata(between(k, t), 210, 40 + k * 7 + int(t * 50)))
        BANDS.append((k, tone, False))


def band(x, z):
    left = x < fault(z)
    return sum((z >= np.where(left, np.interp(x, *l.T), np.interp(x, *r.T))).astype(int) for l, r in LINES) - 1


def outline(b, n, seed):
    r = np.random.default_rng(seed)
    a = (np.arange(n) + 0.5 * r.random(n)) / n * 2 * np.pi
    q = {'void': 0.8 + 0.28 * r.random(n), 'water': 0.9 + 0.1 * r.random(n)}.get(b['type'], 0.94 + 0.12 * r.random(n))
    q = np.where((b['type'] == 'water') & (np.sin(a) < 0), q * (1 - 0.55 * np.sin(a)), q)  # над водой воздух
    u, v, c, s = b['a'] * np.minimum(q, 1.04) * np.cos(a), b['b'] * q * np.sin(a), np.cos(b['t']), np.sin(b['t'])
    return np.stack([b['x'] - X0 + u * c - v * s, b['y'] + u * s + v * c], -1)


seen = [b for b in W['bodies'] if -200 < b['x'] - X0 < SPAN + 200 and b['type'] in ('water', 'void', W['ore'])]
SHAPES = [outline(b, {'void': 10, 'water': 12}.get(b['type'], 13), 70 + i) for i, b in enumerate(seen)]
way = np.array(W['route']) - [X0, 0]  # дорогу трубы посчитали правила игры
way[0, 1] = -25
nrm = np.gradient(way, axis=0)
nrm = np.stack([-nrm[:, 1], nrm[:, 0]], -1) / np.hypot(*nrm.T)[:, None]
BORE = 10.5

pts = []
for k, sx, sz in ((1, 90, 40), (4, 78, 62), (5, 92, 74)):  # глыбы: только там, где пласт массивный
    gx, gz = np.meshgrid(np.arange(LO, HI, sx), np.arange(-20, BOTTOM, sz))
    gx = gx + (np.arange(gx.shape[0]) % 2)[:, None] * sx / 2 + (rng.random(gx.shape) - 0.5) * sx * 0.55
    gz = gz + (rng.random(gz.shape) - 0.5) * sz * 0.55
    gx, gz = gx.ravel(), gz.ravel()
    mine = np.array(BANDS)[np.clip(band(gx, gz), 0, None)][:, 0] == k
    ok = mine & (band(gx, gz - 17) == band(gx, gz + 17)) & (near(way, gx, gz) > 30) & (np.abs(gx - fault(gz)) > 30)
    for s in SHAPES:
        ok &= ~inside(s, gx, gz) & (near(np.vstack([s, s[:1]]), gx, gz) > 16)
    pts += list(np.stack([gx, gz], -1)[ok])
cz = np.array([-60.0, BOTTOM])
chains = [c for l in LINES for c in l] + [np.vstack([s, s[:1]]) for s in SHAPES] + [way + nrm * BORE, way - nrm * BORE]
chains += [np.stack([fault(cz) + s * CRACK, cz], -1) for s in (-1, 1)] + [np.array([[LO, BOTTOM], [HI, BOTTOM]])]
V, F = cut(pts, chains)
c = V[F].mean(1)
bi = band(c[:, 0], c[:, 1])
keep = (bi >= 0) & (np.abs(c[:, 0] - fault(c[:, 1])) > CRACK * 0.98) & (near(way, *c.T) > BORE * 0.97)
for s in SHAPES:
    keep &= ~inside(s, *c.T)
F, c, bi = F[keep], c[keep], bi[keep]
info = np.array(BANDS, float)
vu, vd = band(V[:, 0], V[:, 1] - 0.8), np.clip(band(V[:, 0], V[:, 1] + 0.8), 0, None)
kv, joint = info[vd, 0], (vu != vd) & (info[vd, 2] > 0)
amp = np.array([0.03, 0.08, 0.08, 0.05, 0.16, 0.26])[kv.astype(int)]
y = np.where(joint, np.where(kv > 0, 0.07, 0.0), -0.05 - 0.025 * kv - amp * rng.random(len(V)))
for s in SHAPES:
    y = np.where(near(np.vstack([s, s[:1]]), *V.T) < 0.6, -0.1, y)
kf = info[bi, 0].astype(int)
edge = (np.abs(np.abs(V[:, 0] - fault(V[:, 1])) - CRACK) < 0.4) | (np.abs(near(way, *V.T) - BORE) < 0.6)
y = np.where(edge & (V[:, 1] > 30), -0.1, y)  # кромки разлома и скважины на одной глубине, иначе перспектива рвёт их клиньями
tones = 1 + np.array([-0.12, -0.04, 0.04, 0.13])[(rng.random(len(F)) * 4).astype(int)] * np.where((kf == 2) | (kf == 3), 0.35, 1)
C = np.array([rgb(h) for h in ROCK])[kf] * (info[bi, 1] * np.where(info[bi, 2] > 0, 1, tones))[:, None]
C = C * (1.06 - 0.36 * smooth(60, 690, c[:, 1]))[:, None]
S3 = lambda p, yy: np.stack([p[:, 0] / U, np.broadcast_to(yy, len(p)), -p[:, 1] / U], -1)
facets('срез', S3(V, y), F, C)
solid('темнота', [(LO / U, 0.45, 0.0), (HI / U, 0.45, 0.0), (HI / U, 0.45, -BOTTOM / U), (LO / U, 0.45, -BOTTOM / U)], [(0, 1, 2, 3)], paint('тьма', 1, 0, '#191a3d', '#1d1d42', 0.6))


# ─── полости: у пустоты каменные зубы, у воды зеркало и толща, у руды кристаллы ───
def cavity(s, deep, floor, wall, back, shrink=0.8):
    n, m = len(s), s.mean(0)
    b = m + (s - m) * shrink
    v = np.vstack([S3(s, -0.1), S3(b, deep), S3(m[None], deep)])
    f, cc = [], []
    for i in range(n):
        j = (i + 1) % n
        up = (s[i] + s[j])[1] / 2 > m[1] + 3
        f += [(i, j, n + j), (i, n + j, n + i), (n + i, n + j, 2 * n)]
        cc += [rgb(floor if up else wall) * q for q in (1, 0.82)] + [rgb(back) * (0.9 + 0.2 * (i % 2))]
    facets('полость', v, f, cc)


def rim_at(s, x):
    q = np.vstack([s, s[:1]])
    z = [a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) for a, b in zip(q[:-1], q[1:]) if (a[0] < x) != (b[0] < x)]
    return min(z), max(z)


def spike(x, z, yy, w, h, color):
    v = [(x / U + w * np.cos(a) / U, yy + w * np.sin(a) / U, -z / U) for a in (0.4, 2.0, 3.6, 5.1)] + [((x + w * 0.2) / U, yy, -(z + h) / U)]
    return facets('зуб', v, [(i, (i + 1) % 4, 4) for i in range(4)], [rgb(color) * q for q in (1.1, 0.8, 0.95, 1.2)])


def halo(x, z, yy, r, color, power):
    """мягкое сияние: круг, который видит только камера. В игре это спрайт"""
    n, rings = 28, [(0, 1), (0.12, 0.62), (0.28, 0.32), (0.5, 0.13), (0.75, 0.035), (1, 0)]
    m = bpy.data.materials.new('сияние')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    col, em, tr, add, out = (t.nodes.new(q) for q in ('ShaderNodeVertexColor', 'ShaderNodeEmission', 'ShaderNodeBsdfTransparent', 'ShaderNodeAddShader', 'ShaderNodeOutputMaterial'))
    col.layer_name = 'Col'
    for a, b in ((col.outputs[0], em.inputs[0]), (em.outputs[0], add.inputs[0]), (tr.outputs[0], add.inputs[1]), (add.outputs[0], out.inputs[0])):
        t.links.new(a, b)
    a = np.linspace(0, 2 * np.pi, n)
    P = np.array([[(x + r * q * np.cos(u), yy, z + r * q * np.sin(u)) for u in a] for q, _ in rings])
    ob = grid_mesh('сияние', P, np.array([[rgb(color) * power * e] * n for _, e in rings]), m)
    ob.visible_shadow = ob.visible_diffuse = ob.visible_glossy = False


def lamp(x, yy, z, color, energy, size=0.06):
    l = bpy.data.lights.new('свет', 'POINT')
    l.energy, l.color, l.shadow_soft_size = energy, rgb(color), size
    o = bpy.data.objects.new('свет', l)
    o.location = (x, yy, z)
    bpy.context.collection.objects.link(o)


wet, hot = glow_paint('вода светится', 0.4), glow_paint('руда светится', 0.6)
for b, s in zip(seen, SHAPES):
    m = s.mean(0)
    if b['type'] == 'void':
        cavity(s, 0.9, '#46568c', '#15142e', '#0a0918', 0.84)
        for t, w, h in ((-0.6, 5, 0.35), (-0.4, 8, 0.8), (-0.18, 5, 0.4), (0.4, 7, 0.55)):  # сосульки разной длины, цвета породы
            x = m[0] + t * b['a']
            spike(x, rim_at(s, x)[0] - 1, 0.0, w, b['b'] * h, '#7397bd')
        x = m[0] - 0.3 * b['a']
        spike(x, rim_at(s, x)[1] + 1, 0.05, 13, -b['b'] * 0.3, '#86a6c8')
    elif b['type'] == 'water':
        cavity(s, 1.7, '#1d3f78', '#1a2556', '#0d1740')
        lamp(m[0] / U, -0.35, -(m[1] - b['b'] * 0.5) / U, '#5fd4ff', 2.2, 0.3)
        halo(m[0] / U, -m[1] / U, -0.4, 1.35, '#2f9be0', 0.12)
        top = m[1] - b['b'] * 0.3  # уровень воды: ровная линия
        r = np.vstack([s, s[:1]])
        cross = sorted(p[0] + (q[0] - p[0]) * (top - p[1]) / (q[1] - p[1]) for p, q in zip(r[:-1], r[1:]) if (p[1] < top) != (q[1] < top))
        x1, x2 = cross[0], cross[-1]
        up = np.stack([np.linspace(x1, x2, 6), np.full(6, top)], -1)
        # толща воды слоями: чем глубже, тем темнее. Ровные полосы читаются как жидкость, треугольники как самоцвет
        low = s[s[:, 1] > top][:, 0]
        qx = np.linspace(min(x1, low.min()) + 1, max(x2, low.max()) - 1, 15)
        lid, bed = np.array([np.maximum(rim_at(s, x), top) for x in qx]).T
        rows = [np.stack([qx, np.clip(top + h * b['b'] + 1.3 * np.sin(qx / 17 + h * 9) * (h > 0), lid, bed)], -1) for h in (0, 0.38, 0.8, 9)]
        v = np.vstack([S3(p, -0.09) for p in rows])
        f = [t for k in range(3) for i in range(14) for t in ((k * 15 + i, k * 15 + i + 1, k * 15 + 16 + i), (k * 15 + i, k * 15 + 16 + i, k * 15 + 15 + i))]
        facets('толща воды', v, f, [rgb(['#45b4de', '#2a86c2', '#1c5f9f'][i // 28]) for i in range(len(f))], wet)
        rim = np.vstack([S3(up, -0.07), S3(m + (up - m) * [0.8, 1], 1.6)])
        facets('зеркало воды', rim, [q for i in range(5) for q in ((i, i + 1, i + 7), (i, i + 7, i + 6))], [rgb(h) for h in ['#c8f4ff', '#8fdcf5'] * 5], wet)
        for t, h in ((-0.25, 0.5), (0.3, 0.35)):
            spike(m[0] + t * b['a'], top - b['b'] * 1.25, 0.1, 6, b['b'] * h, '#4a6f94')
        spike(m[0] - 0.25 * b['a'], top - b['b'] * 0.42, 0.05, 2.6, -b['b'] * 0.3, '#a8ecff')
    else:
        cavity(s, 0.35, '#3a2440', '#241a3c', '#1a1433', 0.92)
        for i in range(56):
            side, far = (-1) ** i, 0.2 + 0.72 * ((i % 34) // 2) / 16  # чем дальше от бура, тем мельче и положе
            u, w_ = side * far * b['a'], b['b'] * (0.75 - 0.95 * rng.random()) * np.sqrt(1 - far * far)
            o = Vector(((m[0] + u) / U, 0.2 - 0.22 * rng.random(), -(m[1] + w_ + u * np.sin(b['t'])) / U))
            d = Vector((side * (0.25 + 0.75 * far) + rng.normal() * 0.18, -0.35, 0.85 - 0.5 * far + rng.normal() * 0.12)).normalized()
            big = (1 - 0.6 * far) * (0.75 + 0.5 * rng.random())
            if i >= 34:
                t = (i - 44.5) / 11.5
                x = m[0] + t * 0.88 * b['a']
                o, big = Vector((x / U, 0.0, -(rim_at(s, x)[1] - 2) / U)), 0.42 + 0.2 * rng.random()
                d = Vector((t * 0.7 + rng.normal() * 0.2, -0.4, 0.8)).normalized()
            L, w = 0.46 * big, 0.105 * big
            e1 = d.cross(Vector((0.2, 1, 0.3))).normalized()
            e2 = d.cross(e1)
            ring = [e1 * np.cos(t) * w + e2 * np.sin(t) * w for t in np.arange(5) * 1.2566]
            v = [o + g for g in ring] + [o + d * L * 0.7 + g * 0.9 for g in ring] + [o + d * L]
            f = [t for g in range(5) for t in ((g, (g + 1) % 5, 5 + (g + 1) % 5), (g, 5 + (g + 1) % 5, 5 + g), (5 + g, 5 + (g + 1) % 5, 10))]
            base = rgb(TEAL if i % 7 == 5 else COPPER[i % 3])
            facets('кристалл', [tuple(p) for p in v], f, [base * (0.55 + 0.75 * rng.random()) for _ in f], hot)

# ─── земля: один луг, озеро врезано в него контуром, дальше холмы ───
DIST = SPAN / U * 70 / 36
aim = lambda s, up, d: (SPAN / U / 2 + (s - 0.5) * SPAN / U * (DIST + d) / DIST, EYE + (up - EYE) * (DIST + d) / DIST)
LAKE = np.array([aim(0.76, 0, 8)[0], 7.6, 5.6, 5.4])  # центр и полуоси
lake_r = lambda x, yy: np.hypot((x - LAKE[0]) / LAKE[2], (yy - LAKE[1]) / LAKE[3])
ground = lambda x: -layer(0, np.asarray(x) * U) / U


def land(x, yy):
    dry = smooth(1.0, 1.7, lake_r(x, yy))
    h = smooth(2.5, 13, yy) * (fbm(x / 6 + 3, yy / 6, 101) - 0.36) * 2.3 + smooth(14, 30, yy) * 0.35
    return ground(x) + h * dry - 0.05 * (1 - dry) * smooth(0, 1.5, yy)


front = np.concatenate(LINES[0])
front = np.stack([front[:, 0] / U, np.zeros(len(front))], -1)
pts = []
for d in (0.55, 1.2, 2.0, 3.0, 4.3, 5.8, 7.6, 9.8, 12.5, 16, 20, 25, 31, 39, 50):
    q = np.arange(-6 - d * 0.5, 26 + d * 0.5, 1.0 + 0.12 * d)
    q = np.stack([q + (rng.random(len(q)) - 0.5) * (0.7 + 0.08 * d), d * (1 + 0.16 * (rng.random(len(q)) - 0.5))], -1)
    pts += list(q[(np.abs(lake_r(*q.T) - 1) > 0.14)])
a = np.arange(22) / 22 * 2 * np.pi
q = 1 + 0.12 * (np.random.default_rng(5).random(22) - 0.5)
shore = np.stack([LAKE[0] + LAKE[2] * q * np.cos(a), LAKE[1] + LAKE[3] * q * np.sin(a)], -1)
V, F = cut(pts, [front, np.vstack([shore, shore[:1]])])
V3 = np.column_stack([V, land(*V.T)])
c = V[F].mean(1)
wetf = inside(shore, *c.T)
C = np.array([rgb(h) for h in GRASS])[np.clip(fbm(c[:, 0] / 3, c[:, 1] / 4, 131) * 6 - 1 + rng.random(len(c)) * 0.8, 0, 3).astype(int)]
C = mix(C, rgb(HAZE), 0.7 * smooth(6, 45, c[:, 1]))
facets('луг', V3, F[~wetf], C[~wetf])
facets('озеро', V3 * [1, 1, 0] + [0, 0, float(ground(LAKE[0])) + 0.01], F[wetf], [mix(rgb('#f7b79c'), rgb('#8d8fd0'), t) * (0.92 + 0.16 * rng.random()) for t in smooth(12, 3, c[wetf][:, 1])], glow_paint('озеро', 0.35))
for i, (d, w_) in enumerate(((3.4, 0.5), (4.6, 0.9), (6.2, 0.6), (8.4, 1.1))):
    gx, gz = aim(0.628, 0, d)[0] + 0.12 * (-1) ** i, float(ground(LAKE[0])) + 0.03
    facets('лунная дорожка', [(gx - w_, d, gz), (gx, d - 0.28, gz), (gx + w_, d, gz), (gx, d + 0.28, gz)], [(0, 1, 2), (0, 2, 3)], [rgb('#ffe9d2')] * 2, glow_paint('блик', 0.7))
tree = BVHTree.FromPolygons(V3.tolist(), F.tolist())
q = np.arange(LO, HI, 21.0)  # кромка дёрна: зубчатая полоса поверх среза
zt = -layer(0, q) / U
v = np.vstack([np.stack([q / U, np.full(len(q), yy), z], -1) for yy, z in ((0.02, zt + 0.012), (-0.09, zt), (-0.09, zt - 0.05 - 0.07 * (np.arange(len(q)) % 2) * rng.random(len(q))))])
n = len(q)
f = [t for r in (0, n) for i in range(n - 1) for t in ((r + i, r + i + 1, r + n + i + 1), (r + i, r + n + i + 1, r + n + i))]
facets('дёрн', v, f, [rgb(GRASS[2 if i < 2 * n - 2 else 1]) for i in range(len(f))])


# ─── горы: пик, от него рёбра и лощины; каждая грань на своём месте ───
def peak(s, up, d, r, seed, arms=5, snow=0.55, haze=0.2):
    g = np.random.default_rng(seed)
    (x, z), base, n = aim(s, up, d), 0.2, arms * 2
    turn, sway = g.random() * 6.28, g.random(n) * 0.35
    v = [(x, d, z)]
    for ring, (q, t) in enumerate(((0.13, 0.77), (0.3, 0.52), (0.56, 0.25), (1.0, 0.0))):
        for i in range(n):
            a, rib = turn + (i + sway[i] + 0.25 * g.random()) / n * 6.283, i % 2 == 0
            w = r * q * (1.12 if rib else 0.84) * (0.86 + 0.28 * g.random())
            h = t * (1.1 if rib else 0.8) * (0.93 + 0.14 * g.random())
            v.append((x + w * np.cos(a), d + 0.7 * w * np.sin(a), base + (z - base) * h))
    f = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    for j in range(3):
        for i in range(n):
            p0, p1, q0, q1 = (1 + j * n + i, 1 + j * n + (i + 1) % n, 1 + (j + 1) * n + i, 1 + (j + 1) * n + (i + 1) % n)
            f += [(p0, q0, q1), (p0, q1, p1)] if i % 2 == 0 else [(p0, q0, p1), (p1, q0, q1)]
    v = np.array(v)
    hh = (v[np.array(f)].mean(1)[:, 2] - base) / (z - base) + 0.1 * (g.random(len(f)) - 0.5)
    cc = np.where((hh > snow)[:, None], rgb(SNOW), mix(rgb(FOOT), rgb(CLIFF), smooth(0.05, 0.45, hh)))
    facets('гора', v, f, mix(cc * (0.94 + 0.12 * g.random((len(f), 1))), rgb(HAZE), haze))


for s, up, d, r, seed, arms, snow, haze in (
        (0.185, 3.62, 27, 10.5, 3, 6, 0.55, 0.12), (0.055, 2.75, 30, 8, 8, 5, 0.62, 0.2), (0.315, 2.55, 31, 8, 5, 5, 0.66, 0.2),
        (0.73, 2.75, 38, 8.5, 11, 5, 0.6, 0.32), (0.86, 3.15, 36, 10, 14, 6, 0.55, 0.28), (0.99, 2.6, 38, 8, 21, 5, 0.62, 0.32),
        (0.4, 2.35, 60, 12, 31, 5, 0.8, 0.55), (0.5, 2.05, 64, 12, 33, 5, 2, 0.66), (0.62, 2.3, 60, 12, 35, 5, 0.85, 0.58)):
    peak(s, up, d, r, seed, arms, snow, haze)


# ─── деревья: ели разного роста, золотые лиственницы, кусты. Растут рощами, не посевом ───
def cone(v, f, cc, n, w, z0, z1, g, color, lean=0.0):
    b = len(v)
    v += [(lean * z0 + w * (0.85 + 0.3 * g.random()) * np.cos(a), w * np.sin(a), z0 - 0.02 * g.random()) for a in np.arange(n) / n * 6.283 + g.random() * 3]
    v.append((lean * z1, 0, z1))
    f += [(b + i, b + (i + 1) % n, b + n) for i in range(n)]
    cc += [rgb(color) * (0.8 + 0.4 * g.random()) for _ in range(n)]


def tree_kind(kind, seed, haze):
    g, v, f, cc = np.random.default_rng(seed), [], [], []
    if kind == 'ель':
        n, slim = 3 + seed % 3, 0.17 + 0.1 * g.random()
        cone(v, f, cc, 4, 0.035, 0, 0.3, g, '#4a3550')
        for j in range(n):
            cone(v, f, cc, 5 + seed % 2, slim * (1 - 0.78 * j / n), 0.1 + 0.8 * j / n, min(1, 0.1 + 0.8 * j / n + 1.35 / n * 0.8), g, SPRUCE[seed % 4], 0.03 * (g.random() - 0.5))
    else:
        w, mid, col = (0.17, 0.36, ['#c99a5e', '#b5835c'][seed % 2]) if kind == 'лиственница' else (0.5, 0.3, GRASS[seed % 2])
        cone(v, f, cc, 6, w, mid, 1, g, col)
        cone(v, f, cc, 6, w * 0.96, mid, 0.08, g, col)
    o = facets(kind, v, f, mix(np.array(cc), rgb(HAZE), haze))
    o.location = (0, 0, -100)
    return o.data


KINDS = {(k, h): [tree_kind(k, i, h) for i in range(n)] for k, n in (('ель', 8), ('лиственница', 2), ('куст', 2)) for h in (0.0, 0.22, 0.45)}
RX, RY, HX, HY = way[1, 0] / U, 0.4, way[1, 0] / U + 3.25, 1.5  # вышка и домик
groves = [(0.02, 1.0, 9, 0.8, 0.9), (0.1, 3.2, 15, 1.5, 0.95), (0.21, 5.0, 16, 1.6, 0.9), (0.255, 1.5, 4, 0.5, 0.7), (0.42, 4.5, 14, 1.5, 0.95), (0.455, 1.6, 4, 0.4, 0.75), (0.575, 1.8, 9, 0.7, 0.95),
          (0.63, 3.4, 7, 0.7, 0.8), (0.945, 0.9, 7, 0.7, 0.85), (0.99, 2.2, 10, 0.9, 1.0), (0.05, 9, 30, 2.6, 1.05), (0.29, 11, 34, 2.8, 1.0), (0.5, 12, 30, 2.4, 1.05), (0.63, 15.5, 26, 1.8, 1.0), (0.79, 17, 40, 3, 1.05), (0.97, 13, 30, 2, 1.05), (0.4, 21, 34, 4, 1.0), (0.16, 19, 40, 4, 1.0), (0.7, 26, 40, 4.5, 1.0), (0.9, 26, 40, 4, 1.0)]
for s, d, n, wide, size in groves:
    gold = rng.random() < 0.35
    for _ in range(n):
        dx, dy = rng.normal() * wide * 0.6, rng.normal() * wide * 0.42
        x, yy = aim(s, 0, d)[0] + dx, max(0.25, d + dy)
        if lake_r(x, yy) < 1.08 or (abs(x - RX) < 1.45 and yy < 2.6) or (abs(x - HX) < 0.75 and yy < 2.6):
            continue
        hit = tree.ray_cast(Vector((x, yy, 50)), Vector((0, 0, -1)))[0]
        kind = 'лиственница' if gold and d < 12 and dx > 0.35 * wide and rng.random() < 0.8 else 'куст' if rng.random() < 0.12 and d < 6 else 'ель'
        pick = KINDS[(kind, 0.0 if d < 4 else 0.22 if d < 12 else 0.45)]
        o = bpy.data.objects.new(kind, pick[int(rng.random() * len(pick))])
        h = size * (0.62 + 0.5 * rng.random()) * (1.12 - 0.35 * min(1, np.hypot(dx, dy) / wide)) * {'куст': 0.3, 'лиственница': 0.8}.get(kind, 1)
        o.location, o.scale, o.rotation_euler = (x, yy, hit.z - 0.02), (h, h, h), (0, 0, rng.random() * 6)
        bpy.context.collection.objects.link(o)

# ─── вышка ───
yellow, dark, cream, steel, red = (paint(n, r, 0, c) for n, r, c in (('жёлтый', 0.6, '#f0a83e'), ('индиго', 0.8, '#2b2c55'), ('светлый', 0.7, '#d9d3e6'), ('сталь', 0.45, '#c3cbe2'), ('красный', 0.7, '#a8525f')))
bulb, window, bit_hot = paint('лампа', 1, 0, '#000000', AMBER, 5), paint('окно', 1, 0, '#000000', '#ffb95e', 2.2), paint('бур горит', 0.5, 0, '#ffd08a', '#ffc46a', 1.1)


def box(x, yy, z, w, d, h, m):
    v = [(x + a * w / 2, yy + b * d / 2, z + t * h) for t in (0, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return solid('короб', v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)


Z0 = float(ground(RX))
DECK, TOP, B0, B1 = Z0 + 0.34, Z0 + 2.72, 0.36, 0.085
half = lambda z: B0 + (B1 - B0) * (z - DECK) / (TOP - DECK)
leg = lambda sx, sy, z: (RX + sx * half(z), RY + sy * half(z) * 0.9, z)
for sx in (-1, 1):
    for sy in (-1, 1):
        beam(leg(sx, sy, DECK), leg(sx, sy, TOP), 0.03, yellow)
        beam((RX + sx * 0.46, RY + sy * 0.34, Z0 - 0.05), (RX + sx * 0.46, RY + sy * 0.34, DECK), 0.045, dark)
    beam((RX + sx * 0.46, RY - 0.34, Z0), (RX - sx * 0.46, RY - 0.34, DECK), 0.018, dark)
lev = DECK + (TOP - DECK) * (1 - (1 - np.linspace(0, 1, 7)) ** 1.25)
for za, zb in zip(lev[:-1], lev[1:]):
    for sy in (-1, 1):
        beam(leg(-1, sy, za), leg(1, sy, zb), 0.012, yellow)
        beam(leg(1, sy, za), leg(-1, sy, zb), 0.012, yellow)
        beam(leg(-1, sy, zb), leg(1, sy, zb), 0.014, yellow)
box(RX, RY, DECK - 0.06, 1.12, 0.84, 0.07, cream)
box(RX, RY, TOP, 0.26, 0.24, 0.07, dark)
box(RX, RY, TOP + 0.07, 0.12, 0.12, 0.1, red)
zb = DECK + 1.5
box(RX + 0.07, RY, zb, 0.52, 0.42, 0.035, dark)  # балкон верхового
beam((RX, RY, TOP), (RX, RY, zb - 0.55), 0.008, cream)
box(RX, RY, zb - 0.72, 0.13, 0.12, 0.2, red)  # талевый блок
beam((RX, RY, zb - 0.72), (RX, RY - 0.1, Z0 - 0.1), 0.03, steel, 8)
box(RX, -0.03, Z0 - 0.2, 0.34, 0.42, 0.24, dark)  # устье: отсюда труба уходит в породу
box(RX, -0.03, Z0 + 0.03, 0.42, 0.46, 0.04, cream)
beam((RX, -0.02, Z0 + 0.05), (RX, 0.1, DECK), 0.055, steel, 8)
for i in range(3):
    beam((RX + 0.24 + i * 0.035, RY - 0.12, DECK), (RX + 0.19 + i * 0.02, RY - 0.1, zb + 0.06), 0.011, steel, 6)
box(RX - 0.86, RY, DECK - 0.06, 0.58, 0.6, 0.42, cream)  # будка бурильщика
box(RX - 0.86, RY, DECK + 0.36, 0.66, 0.68, 0.05, red)
box(RX - 0.86, RY, Z0 - 0.05, 0.46, 0.46, 0.34, dark)
for i in range(2):
    box(RX - 0.99 + i * 0.26, RY - 0.31, DECK + 0.1, 0.17, 0.02, 0.15, window)
beam((RX - 1.5, RY, Z0), (RX - 1.12, RY, DECK), 0.03, dark)
for i, (w, m) in enumerate(((0.62, dark), (0.4, red))):  # ёмкости и дизель
    box(RX + 0.98 + i * 0.6, RY + 0.05, Z0 - 0.03, w, 0.42, 0.27 - 0.04 * i, m)
box(RX + 0.98, RY + 0.05, Z0 + 0.24, 0.66, 0.46, 0.03, cream)
beam((RX + 1.68, RY, Z0 + 0.2), (RX + 1.68, RY, Z0 + 0.46), 0.022, dark, 6)
for i in range(5):
    beam((RX + 0.6 + i * 0.01, 0.06 + (i % 3) * 0.05, Z0 + 0.03 + (i // 3) * 0.045), (RX + 1.75, 0.06 + (i % 3) * 0.05, Z0 + 0.03 + (i // 3) * 0.045), 0.024, steel, 6)


def bulb_at(x, yy, z, r=0.026, size=0.24, power=0.7):
    solid('лампа', [(x + r, yy, z), (x - r, yy, z), (x, yy + r, z), (x, yy - r, z), (x, yy, z + r), (x, yy, z - r)], [(a, b, c) for a in (0, 1) for b in (2, 3) for c in (4, 5)], bulb)
    halo(x, z, yy - 0.06, size, AMBER, power)


for z in lev[1:]:
    for sx in (-1, 1):
        bulb_at(leg(sx, -1, z)[0], leg(sx, -1, z)[1] - 0.03, z)
bulb_at(RX, RY - 0.05, TOP + 0.24, 0.035, 0.42, 1.0)
for x, z, e in ((RX, DECK + 0.45, 9), (RX - 0.1, zb + 0.3, 6), (RX + 1.1, Z0 + 0.6, 5), (RX - 0.9, Z0 + 0.5, 3)):
    lamp(x, RY - 0.45, z, AMBER, e)
halo(RX, DECK + 0.35, -0.1, 1.5, '#ff9d4d', 0.22)

# ─── домик ───
HZ = tree.ray_cast(Vector((HX, HY, 50)), Vector((0, 0, -1)))[0].z - 0.03
box(HX, HY, HZ, 0.86, 0.6, 0.36, paint('стены', 0.9, 0, '#8d7fa8'))
e, r = 0.52, 0.4
roof = [(HX - e, HY - r, HZ + 0.32), (HX + e, HY - r, HZ + 0.32), (HX + e, HY + r, HZ + 0.32), (HX - e, HY + r, HZ + 0.32), (HX - e * 0.93, HY, HZ + 0.72), (HX + e * 0.93, HY, HZ + 0.72)]
solid('крыша', roof, [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)], red)
box(HX + 0.27, HY + 0.05, HZ + 0.5, 0.1, 0.1, 0.34, dark)
for x, w, h, z in ((-0.27, 0.15, 0.14, 0.13), (0.27, 0.15, 0.14, 0.13), (0.0, 0.13, 0.25, 0.0)):
    box(HX + x, HY - 0.305, HZ + z, w, 0.02, h, window)
    halo(HX + x, HZ + z + h / 2, HY - 0.4, 0.3, '#ffb257', 0.5)
lamp(HX, HY - 0.75, HZ + 0.12, '#ffb257', 2.5)

# ─── труба: одна гладкая колонна с редкими муфтами, на конце горячий бур ───
path = way[1:] / [U, -U]
path[0, 1] = Z0 - 0.04
seg = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(path, axis=0).T))])
at = lambda t: np.array([np.interp(t, seg, path[:, 0]), np.interp(t, seg, path[:, 1])])
stops = [(t, 0.062) for t in np.linspace(0, seg[-1] - 0.12, 50)]
for t in np.arange(0.5, seg[-1] - 0.3, 0.8):
    stops += [(t, 0.062), (t + 0.001, 0.08), (t + 0.05, 0.08), (t + 0.051, 0.062)]
stops = sorted(stops)
a, P = np.linspace(0, 2 * np.pi, 9), []
for t, w in stops:
    o, d = at(t), at(t + 0.05) - at(t - 0.05)
    d = d / np.hypot(*d)
    P.append([(o[0] - d[1] * w * np.cos(q), -0.09 + w * np.sin(q), o[1] + d[0] * w * np.cos(q)) for q in a])
grid_mesh('труба', np.array(P), np.array([[mix(rgb('#e4e4f2' if w < 0.07 else '#f3c98a'), rgb('#ff9c50'), 0.8 * smooth(seg[-1] - 0.9, seg[-1], t))] * 9 for t, w in stops]), glow_paint('колонна', 0.12), True)
o, d = at(seg[-1] - 0.14), at(seg[-1]) - at(seg[-1] - 0.2)
d = d / np.hypot(*d)
beam((o[0], -0.12, o[1]), (*(o + d * 0.07) * [1, 1],)[:1] + (-0.12, (o + d * 0.07)[1]), 0.1, steel, 8)
for turn, w, k in ((0, 0.16, 0.2), (0.5, 0.11, 0.3)):
    b = o + d * 0.07
    ring = [(b[0] - d[1] * w * np.cos(q), -0.14 + w * np.sin(q), b[1] + d[0] * w * np.cos(q)) for q in np.arange(6) / 6 * 6.283 + turn]
    solid('бур', ring + [(b[0] + d[0] * k, -0.2, b[1] + d[1] * k)], [(i, (i + 1) % 6, 6) for i in range(6)] + [tuple(range(6))], bit_hot)
tip = at(seg[-1])
lamp(tip[0], -0.9, tip[1] + 0.25, '#ff9a4c', 17, 0.1)
for dx in (-0.8, 0.8):
    lamp(tip[0] + dx, -0.45, tip[1] + 0.05, '#ff7a3c', 4, 0.1)
halo(*tip, -0.6, 2.3, '#ff7a35', 0.2)

# ─── небо: переход от заката к синеве, луна, первые звёзды, гранёные облака ───
def plain(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    c_, e_, o_ = (t.nodes.new(q) for q in ('ShaderNodeVertexColor', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial'))
    c_.layer_name = 'Col'
    t.links.new(c_.outputs[0], e_.inputs[0])
    t.links.new(e_.outputs[0], o_.inputs[0])
    return m


air = plain('небо')
ups = np.linspace(0.5, 4.3, 40)
sky = np.stack([np.interp((ups - 0.9) / 3.1, [q for q, _ in SKY], [rgb(h)[i] for _, h in SKY]) for i in range(3)], -1)
P = np.array([[(aim(s, u, 95)[0], 95, aim(s, u, 95)[1]) for s in (-0.1, 1.1)] for u in ups])
back = [grid_mesh('небо', P, np.repeat(sky[:, None], 2, 1), air)]
mx, mz = aim(0.6, 3.12, 90)
a = np.arange(26) / 26 * 6.283
back.append(facets('луна', [(mx + 1.02 * np.cos(q), 90, mz + 1.02 * np.sin(q)) for q in a] + [(mx - 0.2, 90, mz + 0.25)], [(i, (i + 1) % 26, 26) for i in range(26)], [rgb('#fff0dc') * (1.0 - 0.1 * (np.cos(q + 0.8) < 0)) for q in a], air))
halo(mx, mz, 89, 4.6, '#ffd9c4', 0.3)
for _ in range(70):
    s, u = rng.random(), 2.9 + 1.1 * rng.random() ** 0.6
    x, z = aim(s, u, 93)
    r = 0.022 + 0.03 * rng.random()
    if np.hypot(x - mx, z - mz) > 2.5:
        back.append(facets('звезда', [(x + r, 93, z), (x, 93, z + r), (x - r, 93, z), (x, 93, z - r)], [(0, 1, 2), (0, 2, 3)], [rgb('#e6e4ff') * (0.55 + 0.45 * (u - 2.9))] * 2, air))
for s, u, long, tall, seed in ((0.47, 2.78, 7.5, 0.75, 1), (0.53, 2.58, 5, 0.5, 2), (0.7, 3.42, 8, 0.8, 3), (0.77, 3.22, 5.5, 0.5, 4), (0.04, 3.4, 7, 0.75, 5), (0.96, 3.6, 6, 0.6, 6)):
    g, (x, z) = np.random.default_rng(seed), aim(s, u, 80)
    q = np.linspace(-1, 1, 9) + np.concatenate([[0], (g.random(7) - 0.5) * 0.12, [0]])
    t = np.sqrt(1 - q * q) * (0.6 + 0.6 * g.random(9))
    v = [(x + long * p, 80, z + tall * w) for p, w in zip(q, t)] + [(x + long * p, 80, z + tall * 0.12 * w) for p, w in zip(q, t)] + [(x + long * p, 80, z - tall * 0.45 * w) for p, w in zip(q, t)]
    f = [k for r in (0, 9) for i in range(8) for k in ((r + i, r + i + 1, r + 10 + i), (r + i, r + 10 + i, r + 9 + i))]
    warm = [mix(rgb('#ffc3a6'), rgb('#c792b8'), 0.35 * (i % 3) / 2 + 0.25 * g.random()) for i in range(16)]
    cool = [mix(rgb('#8c7bb4'), rgb('#6f6cab'), g.random()) for _ in range(16)]
    back.append(facets('облако', v, f, warm + cool, air))
for o in back:
    o.visible_shadow = o.visible_diffuse = False

# ─── свет и камера ───
sun = bpy.data.lights.new('солнце', 'SUN')
sun.color, sun.energy, sun.angle = rgb('#ffc9a0'), 4.3, 0.01
so = bpy.data.objects.new('солнце', sun)
so.rotation_euler = (np.radians(90 - 27), 0, np.radians(-58))
bpy.context.collection.objects.link(so)
w = bpy.data.worlds.new('воздух')
bpy.context.scene.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (*rgb('#a3b1ea'), 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.72
cam = bpy.data.cameras.new('камера')
cam.sensor_width, cam.lens, cam.clip_end = 36, 70, 500
co = bpy.data.objects.new('камера', cam)
co.location = (SPAN / U / 2, -DIST, float(ground(SPAN / U / 2)) + EYE)
cam.shift_y = (UP - EYE) / (SPAN / U) - 9 / 32  # взгляд прямо, без наклона
co.rotation_euler = (np.pi / 2, 0, 0)
bpy.context.collection.objects.link(co)
sc = bpy.context.scene
sc.camera = co
sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = 'CYCLES', SAMPLES, True, 4
sc.cycles.transparent_max_bounces = 40
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = WIDTH, WIDTH * 9 // 16, 100
sc.view_settings.view_transform = 'Khronos PBR Neutral'  # палитра доходит до экрана такой, какой задана
sc.render.image_settings.file_format, sc.render.filepath = 'PNG', OUT
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.render.render(write_still=True)
print('Готово', OUT)
