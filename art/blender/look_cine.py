"""Вид «кинематографичный реализм»: низкое золотое солнце, туман в долине, сырая стена карьера.
npm run world -- copper 12        сначала карта
python3 art/blender/look_cine.py day art/out/look-cine.png 960 24
Горы вырезаны ручьями (massif), туман это цвет по расстоянию и высоте (misty), порода из сколов (chips)."""
import ctypes, gc, json, os, resource, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from kit import *

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = os.path.abspath(args[1] if len(args) > 1 else 'art/out/look-cine.png')
WIDTH, SAMPLES = int(args[2]) if len(args) > 2 else 960, int(args[3]) if len(args) > 3 else 24
W = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art/out/world.json')))
U, SPAN = 100.0, 2000.0  # метров в единице сцены, метров в кадре
FW, FH, UP = SPAN / U, SPAN / U * 9 / 16, 4.4  # кадр в единицах, сколько из него над землёй
LENS, HORIZON = 32, 2.1
DIST = FW * LENS / 36
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(W['seed'])
hx = hexrgb
xs = np.array(W['xs'], float)
target = next(b for b in W['bodies'] if b['target'])
X0 = float(np.clip(target['x'] - SPAN * 0.42, 0, W['W'] - SPAN))
top = lambda x: np.interp(x, xs, W['layers'][0])
RIG = W['route'][0][0]
rx, ry, rz = (RIG - X0) / U, 0.34, -top(RIG) / U
SLICE = []  # что освещает солнце среза


def chips(x, y, seed, tilt=0.8):
    """сколы: у каждого куска своя плоскость и свой наклон, как у битого камня"""
    ix, iy = np.floor(x), np.floor(y)
    f1, f2, who, h = np.full(x.shape, 9.0), np.full(x.shape, 9.0), np.zeros(x.shape), np.zeros(x.shape)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            cx, cy = ix + i, iy + j
            qx, qy = x - cx - hash2(cx, cy, seed), y - cy - hash2(cx, cy, seed + 5)
            d, w = np.hypot(qx, qy), hash2(cx, cy, seed + 9)
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            h = np.where(near, w - 0.5 + 2 * tilt * ((hash2(cx, cy, seed + 2) - 0.5) * qx + (hash2(cx, cy, seed + 3) - 0.5) * qy), h)
            who, f1 = np.where(near, w, who), np.where(near, d, f1)
    return h, f2 - f1, who


# ─── срез ───
FINE = min(1.0, WIDTH / 960)  # черновик легче чистовика
NX, NZ = int(1650 * FINE), int(860 * FINE)
x = np.linspace(X0 - 40, X0 + SPAN + 40, NX)
g = top(x)
Z = g[None] + np.linspace(0, 1, NZ)[:, None] * (730 - g[None])
X = np.broadcast_to(x, Z.shape).copy()
F = W['faults'][0]
crack = lambda z: F['x'] + F['k'] * (z - top(F['x'])) + 5 * (noise(z / 34, z * 0, 19) - 0.5)
left = X < crack(Z)
edge = [np.broadcast_to(g, Z.shape)]
for k in range(1, 6):  # у разлома слой обрывается ровно, без ступенек сетки
    v = np.array(W['layers'][k], float)
    s = xs - F['x'] - F['k'] * (v - top(F['x']))
    a, b = np.where(s < -22)[0], np.where(s > 22)[0]
    l, r = np.interp(x, xs[a], v[a]), np.interp(x, xs[b], v[b])
    l += np.maximum(x - xs[a[-1]], 0) * (v[a[-1]] - v[a[-7]]) / (xs[a[-1]] - xs[a[-7]])
    r += np.minimum(x - xs[b[0]], 0) * (v[b[6]] - v[b[0]]) / (xs[b[6]] - xs[b[0]])
    edge.append(np.where(left, l, r))
wob = (fbm(X / 34, Z / 34, 3) - 0.5) * 11 + (noise(X / 6, Z / 6, 4) - 0.5) * 3
K = sum((Z + wob >= edge[k]).astype(int) for k in range(1, 6))
D = np.maximum(Z + wob - np.choose(K, edge), 0)


def rock(k, x, z, d):
    """цвет, рельеф в метрах, сырость"""
    f, b, o = fbm(x / 10, z / 10, 11), fbm(x / 130, z / 80, 23), 0 * x
    if k == 0:  # почва: чёрный дёрн, ниже суглинок с камнями
        p, _, pw = cells(x / 19 + 0.5 * f, z / 13, 31)
        p2, _, pq = cells(x / 9, z / 7 + 0.5 * f, 32)
        stone = np.maximum((pw > 0.84) * smooth(0.42, 0.3, p), 0.7 * (pq > 0.86) * smooth(0.36, 0.24, p2))
        c = mix(hx('#1d120b'), hx('#6b4a31'), np.clip(smooth(3, 26, d) + 0.9 * (f - 0.5), 0, 1))
        return mix(c, hx('#8a7a66') * (0.3 + 0.7 * pw)[..., None], 0.8 * stone), 7 * f + 5 * stone + 3 * noise(x / 4, z / 4, 33), 0.3 + o
    if k == 1:  # глина: сырая, комьями, с усадочными трещинами
        h, e, w = chips((x + 14 * f) / 19, z / 17, 41)
        cr = smooth(0.07, 0, np.abs(noise(x / 17 + 0.9 * noise(x / 38, z / 38, 7), z / 70, 42) - 0.5)) * (f > 0.47)
        c = mix(hx('#43201a'), hx('#93533f'), np.clip(0.1 + 0.5 * b + 0.35 * w + 0.5 * (f - 0.5), 0, 1))
        return c * (1 - 0.5 * cr)[..., None], 10 * b + 4.5 * h + 6 * f + 3 * noise((x + 20 * f) / 14, z / 70, 44) - 6 * cr, 0.75 * smooth(0.42, 0.6, fbm(x / 60, z / 60, 43))
    if k == 2:  # песчаник: косые пачки, ржавые полосы, промоины
        n = np.floor((d + 12 * noise(x / 150, z / 70, 50)) / 34)
        q = z + (hash2(n, n * 0, 54) - 0.35) * 0.55 * x + 9 * noise(x / 80, z / 50, 51)
        bed, thin, iron = noise(x / 300, q / 5.2, 52), noise(x / 90, q / 2.1, 55), smooth(0.62, 0.8, noise(x / 260, q / 15, 56))
        h, e, w = chips((x + 12 * f) / 44, (q + 8 * f) / 19, 57)
        run = noise((x + 26 * f) / 13, z / 90, 58)
        c = mix(hx('#83552a'), hx('#d3ad72'), np.clip(0.05 + 0.5 * bed + 0.3 * thin + 0.25 * w, 0, 1))
        return mix(c, hx('#8a4218'), 0.65 * iron), 5 * bed + 2 * thin + 8 * h + 10 * b + 2 * run, o
    if k == 3:  # сланец: тонкие листы с рваной кромкой
        q = d + 9 * noise(x / 150, z / 90, 61)
        l1, l2 = noise(x / 170, q / 6.5, 62), noise(x / 50, q / 2.4, 63)
        h, e, w = chips((x + 16 * f) / 52, q / 8.5, 64, 0.5)
        c = mix(hx('#272d39'), hx('#8b93a3'), np.clip(0.02 + 0.45 * l1 + 0.25 * l2 + 0.25 * w, 0, 1))
        return mix(c, hx('#7d4a26'), 0.6 * smooth(0.7, 0.84, noise(x / 210, q / 9, 65))), 9 * l1 + 4 * l2 + 9 * h + 8 * b, 0.7 * smooth(0.46, 0.6, fbm(x / 80, z / 40, 66))
    if k == 4:  # известняк: толстые пласты, редкие швы, потёки
        q = d + 10 * noise(x / 170, z / 120, 71) + 5 * f
        t = q / 44 + 0.9 * noise(x / 420, o, 72)
        t = t + 0.3 * np.sin(2.3 * t)
        n, fr = np.floor(t), t - np.floor(t)
        hb = hash2(n, n * 0, 73)
        s = x / (150 + 90 * hb) + 7 * hb + 0.3 * noise(z / 14, x / 40, 74) + (hb - 0.5) * z / 90
        j, fj = np.floor(s), s - np.floor(s)
        w = hash2(j, n, 75)
        seam = smooth(0.10, 0.015, np.minimum(fr, 1 - fr)) * smooth(0.3, 0.6, noise(x / 75, n * 7.3, 79))
        joint = smooth(0.02, 0, np.minimum(fj, 1 - fj)) * (w > 0.4)
        h1, _, w1 = chips((x + 40 * f) / 105, (q + 24 * f) / 26, 76)
        h2, _, w2 = chips((x + 14 * f) / 30, (q + 9 * f) / 9, 77)
        c = mix(hx('#77664a'), hx('#dccca9'), np.clip(0.12 + 0.25 * w + 0.3 * hb + 0.2 * w1 + 0.12 * w2 + 0.3 * (f - 0.5), 0, 1))
        c = mix(c, hx('#6a4d2e'), 0.5 * smooth(0.55, 0.8, noise((x + 30 * f) / 16, z / 110, 78)) * smooth(0.4, 0.6, b) + 0.35 * seam)
        return c, 9 * hb + 5 * w + 9 * h1 + 3 * h2 + 5 * f - 6 * seam - 6 * joint + 8 * b, o
    h1, _, w1 = chips((x + 20 * f) / 82, (z + 16 * f) / 60, 81)  # базальт: крупные острые сколы и белый кварц
    h2, _, w2 = chips((x + 8 * f) / 29, z / 23, 82)
    h3, _, w3 = chips(x / 11, z / 9, 83)
    vein = o  # кварц идёт прямыми трещинами двух направлений
    for i, (p, q, gap) in enumerate(((0.55, 0.83, 170), (-0.8, 0.6, 230))):
        t = (x * p + z * q) / gap + 0.05 * noise(x / 30, z / 30, 84 + i)
        vein = np.maximum(vein, smooth(2.4, 0.9, np.abs(t - np.floor(t) - 0.5) * gap + 2.5 * (f - 0.5)) * smooth(0.45, 0.6, noise(x / 90, z / 90, 86 + i)))
    c = mix(hx('#15161c'), hx('#686b78'), np.clip(0.05 + 0.35 * w1 + 0.3 * w2 + 0.2 * w3 + 0.2 * (f - 0.5), 0, 1))
    return mix(c, hx('#d6d0c4'), 0.7 * vein), 24 * h1 + 12 * h2 + 4 * h3 + 12 * b, 0.55 + 0.35 * w2


col, rel, wet = np.zeros((*Z.shape, 3)), np.zeros(Z.shape), np.zeros(Z.shape)
metal, glow = np.zeros(Z.shape), np.zeros(Z.shape)
for k in range(6):
    m = K == k
    col[m], rel[m], wet[m] = rock(k, X[m], Z[m], D[m])
rel += 3 * K + 34 * (fbm(X / 210 + 0.25 * Z / 210, Z / 520, 21, 3) - 0.5) - 7 * smooth(6, 0, D) * (K > 0)
e = np.abs(X - crack(Z))
rub = chips(X / 9, Z / 9, 18)
gouge = smooth(13, 8, e + 5 * (rub[2] - 0.5))
col = mix(col, hx('#3a2f28') * (0.4 + 1.1 * rub[2])[..., None], 0.85 * gouge) * (1 - 0.85 * smooth(3.5, 1, e))[..., None]
rel -= 13 * gouge - 7 * gouge * rub[0] + 16 * smooth(4, 0, e)

# скважина: борозда в стене, в ней труба
way = np.array(W['route'], float)
s = np.linspace(0, len(way) - 1, 260)
way = np.stack([map_coordinates(way[:, i], [s], order=3, mode='nearest') for i in (0, 1)], 1)
way = np.stack([gaussian_filter(way[:, i], 5, mode='nearest') for i in (0, 1)], 1)
way[-1] = W['route'][-1]
away = cKDTree(way).query(np.stack([X, Z], -1).reshape(-1, 2), distance_upper_bound=90, workers=2)[0].reshape(X.shape)
calm = gaussian_filter(rel, 45)
rel = rel + (calm - rel) * 0.8 * smooth(50, 14, away)
bore = smooth(13, 9, away + 4 * (fbm(X / 9, Z / 9, 17) - 0.5))
rel -= 15 * bore
col *= (1 - 0.62 * bore)[..., None]
at = lambda A, x, z: map_coordinates(A, [(z - np.interp(x, X[0], g)) / (730 - np.interp(x, X[0], g)) * (NZ - 1), (x - X[0, 0]) / (X[0, -1] - X[0, 0]) * (NX - 1)], order=1, mode='nearest')

# тела: пещера, вода с уровнем и потёками, руда с жилами
for b in W['bodies']:
    dx, dz = X - b['x'], Z - b['y']
    r = np.hypot((dx * np.cos(b['t']) + dz * np.sin(b['t'])) / b['a'], (-dx * np.sin(b['t']) + dz * np.cos(b['t'])) / b['b'])
    if r.min() > 1 or b['type'] == 'hard':
        continue
    r = r + 0.5 * (fbm(X / 34, Z / 26, 91) - 0.5) + 0.16 * (chips(X / 13, Z / 10, 92)[2] - 0.5)
    m, q = r < 1, np.clip(1 - r, 0, 1)
    if b['type'] == 'water':  # чаша с неровным дном, ровный уровень, над ним воздух
        level, bowl = b['y'] - 0.3 * b['b'], np.clip(1 - (dx / b['a']) ** 2, 0, 1)
        low = level + b['b'] * bowl**0.6 * (0.45 + 1.7 * noise(X / 34, X * 0 + b['x'], 101)) + 5 * (rub[2] - 0.5) * (bowl > 0.05)
        high = level - b['b'] * bowl**0.7 * (0.25 + 1.1 * noise(X / 25, X * 0 + b['x'], 102))
        m = (Z < low) & (Z > high) & (bowl > 0)
        r = np.where(m, 0.5, np.maximum(r, 1))
    if b['type'] == 'void':
        r = r - 0.1
        m, q = r < 1, np.clip(1 - r, 0, 1)
        inside = smooth(0, 0.4, q)
        rel = np.where(m, calm - 70 * inside + 12 * chips(X / 17, Z / 12, 93)[0], rel)
        col = np.where(m[..., None], mix(col * 0.6, mix(hx('#04060a'), hx('#59606e'), smooth(-0.45, 0.95, dz / b['b'])) * (0.35 + 0.9 * chips(X / 17, Z / 12, 93)[2])[..., None], inside), col * (1 + 0.35 * smooth(1.16, 1.0, r))[..., None])
        glow = np.where(m, 0.22 * inside * smooth(-0.2, 0.9, dz / b['b']), glow)
    elif b['type'] == 'water':
        wat, deep = m & (Z > level), np.clip((Z - level) / (1.5 * b['b']), 0, 1)
        halo = smooth(1.75, 1.0, r) * ~m
        fall = Z - np.where(m, Z, 0).max(0)[None]
        drip = smooth(0.42, 0.66, noise(X / 6.5, Z / 160, 94)) * smooth(120, 4, fall * (0.6 + noise(X / 12, X * 0, 90))) * (fall > 0) * m.any(0)[None]
        col *= (1 - np.maximum(halo, drip)[..., None] * [0.68, 0.55, 0.42])
        wet = np.maximum(wet, np.maximum(halo, drip) * 1.0)
        c = mix(hx('#3596ab'), hx('#031a30'), deep**0.5) * (0.8 + 0.5 * smooth(0.45, 0.62, noise(X / 16 + noise(X / 9, Z / 5, 95), Z / 4.5, 96)) * (1 - deep))[..., None]
        c = mix(c, hx('#e4fbff'), 0.8 * smooth(1.9, 0.7, np.abs(Z - level - 0.9)))
        col = np.where(wat[..., None], c, np.where(m[..., None], col * 0.22, col))
        rel = np.where(wat, calm - 12, np.where(m, calm - 34, rel))
        wet, glow = np.where(wat, 1.25, wet), np.where(wat, 0.4 * (1 - deep) ** 2 + 0.01, glow)
    else:
        lo, hi, shine = {'copper': ('#06382c', '#24875f', '#cf8450'), 'graphite': ('#07080a', '#3a4048', '#6a727c')}.get(b['type'], ('#4a1a10', '#d2553a', '#e8a070'))
        ring = fbm(X / 30, Z / 17, 97) * 6
        ring = np.abs(ring - np.floor(ring) - 0.5) * 2
        h, _, nug = chips(X / 16, Z / 11, 98)
        c = mix(hx(lo), hx(hi), ring) * (0.6 + 0.7 * nug)[..., None]
        nugget = smooth(0.50, 0.56, fbm(X / 60, (Z - 0.07 * X) / 15, 100, 3))  # самородная медь прожилками
        c = mix(c, hx(shine) * (0.45 + 0.8 * nug)[..., None], nugget)
        v = np.minimum(np.abs(noise(X / 40 + 0.8 * fbm(X / 16, Z / 16, 88), Z / 15, 99) - 0.5), np.abs(noise(X / 22, Z / 30 + 0.8 * fbm(X / 16, Z / 16, 87), 89) - 0.5))
        thread = smooth(0.05, 0.02, v) * smooth(2.1, 1.05, r) * ~m  # тонкие жилы вокруг тела
        col = np.where(m[..., None], c, mix(col * (1 - 0.5 * smooth(1.7, 1.0, r))[..., None], mix(hx(hi), hx(shine), ring) * 0.9, 0.9 * thread))
        rel = np.where(m, calm + 7 + 12 * h - 12 * bore, rel + 3 * thread)
        metal, wet = np.where(m, 0.8 * nugget, metal), np.where(m, 0.75, wet)
        glow = np.where(m, 0.07, glow)

# пыль на уступах, тень в щелях, глубина
cav = np.clip(rel - gaussian_filter(rel, 7), -12, 12) * 0.045 + np.clip(rel - gaussian_filter(rel, 26), -20, 20) * 0.013
ledge = smooth(0.5, 1.8, gaussian_filter(np.gradient(rel, axis=0) / np.gradient(Z, axis=0), 0.8))
dry = (glow == 0) * (1 - np.clip(wet, 0, 1))
col = mix(col, col * 0.55 + hx('#d9c3a0') * 0.33, 0.6 * ledge * dry)
col *= np.clip(1 + cav * (glow == 0), 0.3, 1.45)[..., None] * (1 - 0.38 * smooth(300, 720, Z))[..., None]
col *= ((1.1 - 0.24 * (X - X0) / SPAN) * (1 - 0.35 * smooth(14, 2, Z - g)) * np.clip(1 + 0.15 * rng.normal(size=Z.shape) * (glow == 0), 0.6, 1.5))[..., None]  # свет слабеет вправо, под дёрном тень, зерно


def attrs(ob, name, values):
    a = ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.stack([*values, np.ones(values[0].shape)], -1).reshape(-1).astype(np.float32))


def wire(m, *pairs):
    for a, b in pairs:
        m.node_tree.links.new(a, b)


def node(m, kind, **inputs):
    n = m.node_tree.nodes.new('ShaderNode' + kind)
    for k, v in inputs.items():
        n.inputs[int(k[1:]) if k[0] == '_' else k].default_value = v
    return n


stone = paint('порода')
b = stone.node_tree.nodes['Principled BSDF']
mat, sp = node(stone, 'VertexColor'), node(stone, 'SeparateColor')
mat.layer_name = 'Mat'
rough, base = node(stone, 'MapRange', _1=0, _2=1.25, _3=0.93, _4=0.12), next(n for n in stone.node_tree.nodes if getattr(n, 'layer_name', '') == 'Col')
wire(stone, (mat.outputs[0], sp.inputs[0]), (sp.outputs[0], rough.inputs[0]), (rough.outputs[0], b.inputs['Roughness']), (sp.outputs[1], b.inputs['Metallic']), (sp.outputs[2], b.inputs['Emission Strength']), (base.outputs[0], b.inputs['Emission Color']))
ob = grid_mesh('срез', np.stack([(X - X0) / U, -rel / U, -Z / U], -1), col, stone)
attrs(ob, 'Mat', (wet, metal, glow))
SLICE.append(ob)


# ─── дымка: чем дальше, тем больше цвета неба; в низине лежит туман ───
def curve(m, src, a, b, lo=0.0, hi=1.0):
    n = node(m, 'MapRange', _1=a, _2=b, _3=lo, _4=hi)
    n.interpolation_type = 'SMOOTHSTEP'
    wire(m, (src, n.inputs[0]))
    return n.outputs[0]


def calc(m, op, a, b):
    n = node(m, 'Math')
    n.operation = op
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            wire(m, (v, n.inputs[i]))
    return n.outputs[0]


COOL, WARM = '#93a9c4', '#ffc98c'
def misty(m, tint=0.0):
    """туман без объёма: так же он делается и в игре"""
    nt, out, b = m.node_tree, m.node_tree.nodes['Material Output'], m.node_tree.nodes['Principled BSDF']
    if tint:  # каждый экземпляр чуть своего цвета
        info, hsv = node(m, 'ObjectInfo'), node(m, 'HueSaturation')
        src = b.inputs['Base Color'].links[0].from_socket
        wire(m, (src, hsv.inputs['Color']), (curve(m, info.outputs['Random'], 0, 1, 0.5 - tint * 0.3, 0.5 + tint), hsv.inputs['Hue']), (calc(m, 'ADD', calc(m, 'FRACT', calc(m, 'MULTIPLY', info.outputs['Random'], 7.3), 0), 0.55), hsv.inputs['Value']), (hsv.outputs[0], b.inputs['Base Color']))
    pos, xyz, nz = node(m, 'NewGeometry'), node(m, 'SeparateXYZ'), node(m, 'TexNoise', Scale=0.16, Detail=3)
    wire(m, (pos.outputs['Position'], xyz.inputs[0]), (pos.outputs['Position'], nz.inputs['Vector']))
    x, y, z = xyz.outputs
    far = calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', 1, calc(m, 'POWER', 2.718, calc(m, 'MULTIPLY', calc(m, 'MAXIMUM', calc(m, 'SUBTRACT', y, 5), 0), -1 / 62))), curve(m, z, 2.5, 8, 1, 0.62))
    lid = calc(m, 'ADD', z, calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', nz.outputs[0], 0.5), -1.6))
    low = calc(m, 'MULTIPLY', calc(m, 'MULTIPLY', curve(m, lid, 0.5, 1.9, 0.92, 0), curve(m, y, 7, 17)), 1.0)
    fac = calc(m, 'SUBTRACT', 1, calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', 1, far), calc(m, 'SUBTRACT', 1, low)))
    u = calc(m, 'DIVIDE', calc(m, 'SUBTRACT', x, FW / 2), calc(m, 'ADD', y, DIST))
    hue, em, mx = node(m, 'Mix', _6=(*hx(COOL), 1), _7=(*hx(WARM), 1)), node(m, 'Emission', Strength=0.95), node(m, 'MixShader')
    hue.data_type = 'RGBA'
    wire(m, (curve(m, u, 0.25, -0.55), hue.inputs[0]), (hue.outputs[2], em.inputs[0]), (fac, mx.inputs[0]), (b.outputs[0], mx.inputs[1]), (em.outputs[0], mx.inputs[2]), (mx.outputs[0], out.inputs[0]))
    return m


# ─── горы: земля поднимается, ручьи её режут. Отсюда настоящие гребни и лощины ───
def massif(up, dx, steps=75, seed=5):
    ny, nx = up.shape
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny))
    h, cap = (fbm(gx / 9, gy / 9, seed) * 60).ravel(), (0.7 + 0.75 * fbm(gx / 14, gy / 14, seed + 1)).ravel()
    rim = ((gx == 0) | (gy == 0) | (gx == nx - 1) | (gy == ny - 1)).ravel()
    own, size = np.arange(nx * ny), nx * ny
    for _ in range(steps):
        best, to, far = np.zeros(size), own.copy(), np.full(size, dx)
        for j, i in [(j, i) for j in (-1, 0, 1) for i in (-1, 0, 1) if i or j]:
            k, L = np.clip(own + j * nx + i, 0, size - 1), np.hypot(i, j) * dx
            s = np.where(rim, 0, (h - h[k]) / L)
            m = s > best
            best, to, far = np.where(m, s, best), np.where(m, k, to), np.where(m, L, far)
        lev, r = (to != own).astype(int), to
        for _ in range(11):
            lev, r = lev + lev[r], r[r]
        order = np.argsort(lev, kind='stable')
        cut = np.searchsorted(lev[order], np.arange(lev.max() + 2))
        rows = [order[cut[q]:cut[q + 1]] for q in range(1, lev.max() + 1)]
        A = np.full(size, dx * dx)
        for n in rows[::-1]:
            np.add.at(A, to[n], A[n])
        h = np.where(rim, 0, h + up.ravel() * 14)
        for n in rows:
            f, low = 0.13 * np.sqrt(A[n]) / far[n], h[to[n]]
            h[n] = np.minimum((h[n] + f * low) / (1 + f), low + cap[n] * far[n])
    return h.reshape(ny, nx)


CX, MX, MY, STEP = FW / 2, 520, 270, 0.22
mx, my = np.meshgrid((np.arange(MX) - MX / 2) * STEP, 19 + np.arange(MY) * STEP)
hump = lambda u, y, a, b: np.exp(-(((mx / (1 + my / DIST) / (FW / 2)) - u) / a) ** 2 - ((my - y) / b) ** 2)
peaks = massif((1.0 * hump(0.33, 43, 0.27, 12) + 0.42 * hump(0.88, 50, 0.30, 12) + 0.34 * hump(-0.10, 58, 0.28, 9) + 0.32 * hump(-0.85, 54, 0.38, 12) + 0.08) * (0.45 + fbm(mx / 9, my / 9, 7)), STEP * U) / U
peaks = gaussian_filter(peaks, 0.5)
peaks *= np.min((HORIZON - 1.4 + 1.72 * (1 + my / DIST)) / np.maximum(peaks, 0.3))  # вершина точно в кадре

# ─── река: точки (даль, место по ширине кадра, ширина) ───
R = np.array([(48, 0.02, 1.2), (38, 0.12, 1.2), (30, 0.0, 1.3), (24, 0.14, 1.4), (18.5, -0.04, 1.5), (14, 0.2, 1.6), (10.5, 0.0, 1.7), (7.6, 0.24, 1.8), (5.4, 0.08, 1.8), (3.7, 0.36, 1.7), (2.7, 0.72, 1.6), (2.0, 1.3, 1.5)])
s = np.linspace(0, len(R) - 1, 900)
R = np.stack([gaussian_filter(np.interp(s, np.arange(len(R)), R[:, i]), 28, mode='nearest') for i in range(3)], 1)
stream = np.stack([CX + R[:, 1] * FW / 2 * (1 + R[:, 0] / DIST), R[:, 0]], 1)
floor = lambda x, y: -top(x * U + X0) / U * (1 - smooth(0, 7, y)) + 0.05 * np.minimum(np.maximum(y, 0), 15) + 0.012 * np.maximum(y - 15, 0)

# ─── земля ───
GX = int(960 * max(FINE, 0.8))
uu = np.linspace(-1.16, 1.16, GX)
yy = np.concatenate([[-0.1], np.linspace(0, 1, 330) ** 1.7 * 20, np.linspace(20, 76, int(520 * max(FINE, 0.8)))[1:]])
GU, GYY = np.meshgrid(uu, yy)
GXX = CX + GU * FW / 2 * (1 + GYY / DIST)
near, who = cKDTree(stream).query(np.stack([GXX, GYY], -1).reshape(-1, 2), workers=2)
near, wide = near.reshape(GU.shape), R[who, 2].reshape(GU.shape) / 2
rigpad = smooth(2.1, 1.0, np.hypot((GXX - rx - 0.2) * 0.85, (GYY - ry) * 1.1))
hill = fbm(GXX / 7.5, GYY / 7.5, 101, 6)
H = floor(GXX, GYY) + smooth(0.9, 5.5, near - wide) * smooth(3, 15, GYY) * np.maximum(hill - 0.3, 0) * 3.7 * (1 - 0.75 * smooth(24, 34, GYY))
H += (0.16 * (fbm(GXX / 1.6, GYY / 1.6, 103) - 0.5) + 0.05 * (noise(GXX / 0.2, GYY / 0.2, 104) - 0.5)) * smooth(0, 0.7, GYY) * (1 - rigpad)
pk = map_coordinates(peaks, [(GYY - 19) / STEP, (GXX - CX) / STEP + MX / 2], order=3, mode='constant')
rise = smooth(0.4, 2.2, pk)
H += np.maximum(pk, 0) * smooth(20, 34, GYY) + rise * (0.42 * (ridged(GXX / 2.3, GYY / 2.3, 121, 5) - 0.45) + 0.09 * (ridged(GXX / 0.6, GYY / 0.6, 122, 3) - 0.45))
bank = smooth(wide + 0.55, wide * 0.8, near)
H = H * (1 - bank) + (floor(GXX, GYY) - 0.2) * bank
H[0] -= 0.09
sy, sx = np.gradient(H, axis=0) / np.gradient(GYY, axis=0), np.gradient(H, axis=1) / np.gradient(GXX, axis=1)
slope = np.hypot(sx, sy)
n1, n2 = fbm(GXX / 1.3, GYY / 1.3, 131), fbm(GXX / 0.28, GYY / 0.28, 132, 3)
open_ = smooth(0.13, 0.06, np.abs(GU - (rx - CX) / (FW / 2) - 0.01)) * smooth(26, 18, GYY)  # за вышкой просвет
wood = (1 - open_) * smooth(0.50, 0.56, fbm(GXX / 3.4, GYY / 3.4, 141) - 0.05 * smooth(7, 3, GYY) + 0.06 * smooth(9, 18, GYY)) * smooth(0.25, 0.9, near - wide) * smooth(1.35, 0.9, slope) * (1 - rigpad) * smooth(4.6, 3.6, H + n1) * smooth(0.25, 1.2, GYY)
C = mix(hx('#465f22'), hx('#a8994c'), np.clip(2.1 * n1 - 0.62 + 1.1 * (n2 - 0.5), 0, 1))
C = mix(C, hx('#7d6243'), np.clip(0.9 * smooth(0.6, 0.7, n1) * n2 * 1.6 + rigpad * (0.6 + 0.5 * n2), 0, 0.95))
C = mix(C, hx('#26351b'), 0.85 * wood)
cliff = mix(hx('#4c4642'), hx('#9a8c7e'), np.clip(0.5 * n1 + 0.8 * n2 - 0.1, 0, 1))
C = mix(C, cliff, smooth(0.62, 0.95, slope + 0.5 * (n2 - 0.5)))
dent = H - gaussian_filter(H, 5)  # снег лежит в лощинах, рёбра голые
crag = mix(hx('#35363c'), hx('#77736f'), np.clip(0.4 * n1 + 0.9 * n2 - 0.15, 0, 1))
C = mix(C, crag, smooth(1.9, 3.0, H + 1.2 * (n1 - 0.5)) * (GYY > 20))
C = mix(C, hx('#f4f6fb'), smooth(2.0, 3.2, H + 1.6 * (n1 - 0.5)) * smooth(1.55, 1.0, slope * 0.9 + 3.0 * dent + 0.5 * (n2 - 0.5)) * (GYY > 20))
C = mix(C, hx('#a3937a') * (0.6 + 0.8 * n2)[..., None], smooth(0.1, 0.6, bank))
C *= np.clip(1 + 0.16 * rng.normal(size=H.shape), 0.6, 1.5)[..., None]
C[0] = hx('#2a1f12')
turf = grid_mesh('земля', np.stack([GXX, GYY, H], -1), C, misty(paint('трава', 0.95)))

t = np.gradient(stream, axis=0)
t /= np.linalg.norm(t, axis=1)[:, None]
q = np.linspace(-1, 1, 34)[None]
wx, wy = stream[:, :1] + t[:, 1:] * q * (R[:, 2:] / 2 + 0.12), stream[:, 1:] - t[:, :1] * q * (R[:, 2:] / 2 + 0.12)
run = np.cumsum(np.r_[0, np.hypot(*np.diff(stream, axis=0).T)])[:, None]
rapid = smooth(0.45, 0.62, noise(run / 2.6 + 0 * q, 0 * run + 0 * q, 151))
foam = smooth(0.66, 0.78, fbm(run / 0.5 + 0 * q, q * 5 + noise(run * 1.5, 0 * run, 153), 152, 4) + 0.13 * rapid + 0.12 * np.abs(q) ** 5)
wave = 0.03 * (fbm(run / 0.22 + 0 * q, q * 6, 154, 3) - 0.5) * (0.5 + 1.5 * rapid)
wm = misty(paint('вода', 0.1))
wm.node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value = 1.45
grid_mesh('река', np.stack([wx, wy, floor(wx, wy) - 0.05 + wave], -1), mix(mix(hx('#0d3c46'), hx('#2f7f84'), np.abs(q) ** 3 + 0 * run), hx('#f3f6f2'), foam * 0.9), wm)


# ─── лес, трава, камни: формы разные, цвет у каждого свой ───
def plant(name, verts, faces, shade, tint=0.03, smooth_shade=False):
    m = misty(paint(name, 0.9), tint)
    o = solid(name, verts, faces, m, smooth_shade)
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.concatenate([np.array(shade), np.ones((len(verts), 1))], 1).reshape(-1).astype(np.float32))
    o.hide_render = True
    return o.data


def spruce(i):
    """ель из отдельных лап: ствол виден, ярусы рваные, макушка тонкая"""
    r = np.random.default_rng(100 + i)
    v, f, c = [(0.012, 0, -0.05), (-0.008, 0.011, -0.05), (-0.008, -0.011, -0.05), (0, 0, 0.97)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], [hx('#4a3626')] * 4
    dark, tip, rows, fat, lean = hx(['#16281a', '#1d3020', '#22341b'][i % 3]), hx(['#4d6b35', '#5d7440', '#6f7d3d'][i % 3]), 13 + i % 5, 0.19 + 0.026 * (i % 4), r.normal(0, 0.03, 2)
    for j in range(rows):
        z = 0.07 + 0.05 * (i % 3) + (0.9 - 0.05 * (i % 3)) * (j / rows) ** 0.92
        w = fat * (1 - z) ** 0.75 * (0.7 + 0.55 * r.random()) + 0.012
        for a in np.arange(8 if j < rows * 0.7 else 5) * (2 * np.pi / (8 if j < rows * 0.7 else 5)) + r.random() * 6:
            if r.random() < 0.1:
                continue
            q, a, d = w * (0.6 + 0.65 * r.random()), a + r.normal(0, 0.2), 0.35 + 0.3 * r.random()
            ax, ay, k = np.cos(a), np.sin(a), len(v)
            ox, oy = lean * z
            v += [(ox, oy, z + 0.03), (ox + ax * q * 0.55 - ay * q * 0.34, oy + ay * q * 0.55 + ax * q * 0.34, z - q * d * 0.75), (ox + ax * q, oy + ay * q, z - q * d * 0.8), (ox + ax * q * 0.55 + ay * q * 0.34, oy + ay * q * 0.55 - ax * q * 0.34, z - q * d * 0.75)]
            f += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
            c += [dark, mix(dark, tip, 0.5), tip * (0.8 + 0.5 * r.random()), mix(dark, tip, 0.5)]
    return plant(f'ель {i}', v, f, c)


def ball(r, n=2):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=n, radius=1)
    v, f = np.array([q.co for q in bm.verts]), [[q.index for q in p.verts] for p in bm.faces]
    bm.free()
    return v * (0.72 + 0.56 * r.random(len(v)))[:, None], f


def leafy(i):
    """берёза или осина: крона из комков листвы"""
    r = np.random.default_rng(200 + i)
    v, f, c = [(0.018, 0, -0.05), (-0.01, 0.014, -0.05), (-0.01, -0.014, -0.05), (0, 0, 0.8)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], [hx('#b5a996')] * 4
    lo, hi = hx(['#323f1a', '#474418'][i % 2]), hx(['#7a8a3a', '#978f3c'][i % 2])
    for _ in range(9):
        z = 0.32 + 0.6 * r.random()
        w, a, s = 0.2 * np.sin(np.pi * np.clip(z - 0.12, 0, 1)) * r.random() ** 0.5, 6.3 * r.random(), 0.075 + 0.05 * r.random()
        b, bf = ball(r)
        b = b * s * [1, 1, 1.15] + [w * np.cos(a), w * np.sin(a), z]
        f += [[q + len(v) for q in p] for p in bf]
        c += list(mix(lo, hi, np.clip((b[:, 2] - z) / s * 0.5 + 0.5, 0, 1)))
        v += list(map(tuple, b))
    return plant(f'листва {i}', v, f, c, 0.02)


def bush(i):
    r = np.random.default_rng(500 + i)
    v, f, c = [], [], []
    for _ in range(4):
        b, bf = ball(r)
        b = b * r.uniform(0.35, 0.6) * [1, 1, 0.75] + [r.normal(0, 0.4), r.normal(0, 0.4), 0.3]
        f += [[q + len(v) for q in p] for p in bf]
        c += list(mix(hx('#28341a'), hx(['#56682f', '#6c6c34', '#4a5c30'][i % 3]), np.clip(b[:, 2] * 1.2, 0, 1)))
        v += list(map(tuple, b))
    return plant(f'куст {i}', v, f, c, 0.03)


def boulder(i):
    r = np.random.default_rng(300 + i)
    v, f = ball(r)
    v = np.sign(v) * np.abs(v) ** 0.8 * [1, 0.75, 0.6]
    return plant(f'камень {i}', v, f, mix(hx('#5b534b'), hx('#a59784'), np.clip(v[:, 2] + 0.4 + 0.3 * r.random(len(v)), 0, 1)), 0.01)


def tuft(i):
    r = np.random.default_rng(400 + i)
    v, f, c = [], [], []
    for _ in range(16):
        a, h, k, x, y = 6.3 * r.random(), 0.5 + 0.5 * r.random(), len(v), *(r.normal(0, 0.3, 2))
        bx, by, w = np.cos(a) * 0.35 * h, np.sin(a) * 0.35 * h, 0.09
        v += [(x - w, y, -0.1), (x + w, y, -0.1), (x + bx, y + by, h)]
        f += [(k, k + 1, k + 2)]
        c += [hx('#39431c'), hx('#39431c'), hx(['#8f9446', '#a99a52', '#748a3e'][i % 3])]
    return plant(f'трава {i}', v, f, c, 0.02)


def spot(u, y):
    q = [np.interp(y, yy, np.arange(len(yy))), (u + 1.16) / 2.32 * (GX - 1)]
    return [map_coordinates(A, q, order=1, mode='nearest') for A in (H, wood, near - wide, slope, rigpad)]


def scatter(name, data, u, y, z, size, tall=1.0):
    for i in range(len(u)):
        o = bpy.data.objects.new(name, data[int(rng.integers(len(data)))])
        k = float(size[i])
        o.location, o.scale, o.rotation_euler = (CX + u[i] * FW / 2 * (1 + y[i] / DIST), y[i], z[i]), (k, k, k * tall * (0.85 + 0.35 * rng.random())), (0, 0, rng.random() * 6.28)
        bpy.context.collection.objects.link(o)


def pick(n, far, power, rule):
    u, y = rng.uniform(-1.1, 1.1, n), 0.12 + far * rng.random(n) ** power
    h, w, r, s, p = spot(u, y)
    m = rng.random(n) < rule(y, h, w, r, s, p)
    return u[m], y[m], h[m]


u, y, h = pick(15000, 40, 1.5, lambda y, h, w, r, s, p: np.where(w > 0.35, 0.5 * w, 0.015 * (r > 0.4) * (s < 0.8) * (p < 0.05)))
scatter('ель', [spruce(i) for i in range(9)], u, y, h, 0.44 * rng.uniform(0.45, 1.25, len(u)) ** 1.2 + 0.08, 1.0)
u, y, h = pick(3500, 11, 1.4, lambda y, h, w, r, s, p: 0.22 * smooth(0.02, 0.4, w) * smooth(0.95, 0.5, w) + 0.03 * (r > 0.15) * (r < 0.9) * (p < 0.05))
scatter('листва', [leafy(i) for i in range(4)], u, y, h, rng.uniform(0.2, 0.42, len(u)))
u, y, h = pick(5500, 26, 1.5, lambda y, h, w, r, s, p: 0.35 * (r > 0.1) * (fbm(y * 0.9 + r, h * 3 + r * 0.7, 160) > 0.5) * (p < 0.05))
scatter('куст', [bush(i) for i in range(5)], u, y, h, rng.uniform(0.03, 0.10, len(u)))
u = np.r_[rng.uniform(-1.02, -0.80, 11), rng.uniform(0.80, 1.02, 8), rng.uniform(-0.62, -0.56, 3)]  # крупные ели по краям держат кадр
y = rng.uniform(0.25, 1.5, len(u))
scatter('ель', [spruce(i) for i in range(9, 14)], u, y, spot(u, y)[0], rng.uniform(0.5, 1.0, len(u)))
u, y, h = pick(5000, 16, 1.6, lambda y, h, w, r, s, p: 0.4 * (r > -0.12) * (r < 0.3) + 0.03 * (r > 0.3) * (p < 0.3) + 0.3 * (s > 0.7) * (r > 0))
scatter('камень', [boulder(i) for i in range(6)], u, y, h - 0.01, 0.025 + 0.12 * rng.random(len(u)) ** 4)
u, y, h = pick(20000, 8, 1.7, lambda y, h, w, r, s, p: 0.8 * (r > 0.12) * (1 - 0.8 * p))
scatter('трава', [tuft(i) for i in range(6)], u, y, h, rng.uniform(0.035, 0.085, len(u)))
u = rng.uniform(-1.05, 1.05, 1500)
scatter('кромка', [tuft(i) for i in range(6)], u, rng.uniform(-0.09, 0.02, 1500), -top(X0 + (CX + u * FW / 2) * U) / U - 0.01, rng.uniform(0.035, 0.085, 1500))


# ─── труба, корни, самородки ───
def tube(p, radius, m, sides=14):
    p, radius = np.asarray(p, float), np.broadcast_to(radius, len(p))
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.cross(t, [0.05, 1, 0.02])
    n /= np.linalg.norm(n, axis=1)[:, None]
    b, a = np.cross(t, n), np.arange(sides) / sides * 2 * np.pi
    v = (p[:, None] + (n[:, None] * np.cos(a)[None, :, None] + b[:, None] * np.sin(a)[None, :, None]) * radius[:, None, None]).reshape(-1, 3)
    f = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(len(p) - 1) for j in range(sides)]
    return solid('труба', v, f + [tuple(range(sides))[::-1], tuple(range(len(v) - sides, len(v)))], m, True)


steel, dark, yellow = paint('сталь', 0.3, 0.95, '#cbc5ba'), paint('тёмный', 0.55, 0.5, '#24272b'), paint('жёлтый', 0.5, 0.1, '#f2c65e')
red, white, rust, lampm = paint('красный', 0.5, 0.1, '#a8321c'), paint('белый', 0.6, 0, '#d8d2c4'), paint('ржавый', 0.7, 0.6, '#6e4a34'), paint('окно', 0.5, 0, '#ffcf87', '#ffb45a', 5)
deep = np.array([at(calm, *p) for p in way[:, :, None]])[:, 0]
P3 = np.stack([(way[:, 0] - X0) / U, -(gaussian_filter(deep, 12, mode='nearest') + 1.0) / U, -way[:, 1] / U], 1)
run = np.r_[0, np.cumsum(np.hypot(*np.diff(way, axis=0).T))]
thick = 0.047 + 0.016 * (run < 330) + 0.018 * (run < 110)  # колонна сужается ступенями, как у настоящей скважины
for a, b in ((0, 110), (110, 330), (330, run[-1] - 14)):
    m = (run >= a) & (run <= b + 4)
    SLICE.append(tube(P3[m], thick[m][len(thick[m]) // 2], steel))
for q in np.r_[np.arange(40, run[-1] - 30, 88), 110, 330]:
    m = np.abs(run - q) < (7 if q in (110, 330) else 4.5)
    SLICE.append(tube(P3[m], thick[np.argmin(np.abs(run - q)) - 2] * (1.42 if q in (110, 330) else 1.22), rust if q in (110, 330) else dark))
tip, ax = P3[-1], (P3[-1] - P3[-6]) / np.linalg.norm(P3[-1] - P3[-6])
SLICE.append(tube([tip - ax * 0.24, tip - ax * 0.13, tip - ax * 0.09, tip, tip + ax * 0.05], [0.05, 0.055, 0.1, 0.105, 0.05], yellow, 9))
for i in range(3):
    a = i * 2.1 + 0.5
    c = tip + ax * 0.05 + np.array([np.cos(a) * 0.055, np.sin(a) * 0.055, 0])
    SLICE.append(tube([c - ax * 0.03, c + ax * 0.03, c + ax * 0.075], [0.06, 0.05, 0.012], dark, 7))
bark = paint('корень', 0.95, 0, '#8a6a48')
for i in range(70):
    q = X0 + rng.random() * SPAN
    if abs(q - RIG) < 45:
        continue
    n, side, p = rng.integers(8, 18), rng.normal(0, 0.8), []
    zz = top(q) + 2
    for j in range(n):
        p.append((q, zz))
        side += rng.normal(0, 0.45)
        q, zz = q + side * 1.7, zz + 2.4 * (0.5 + rng.random())
    p = np.array(p)
    lay = np.array([at(rel, p[j:j + 1, 0], p[j:j + 1, 1])[0] for j in range(n)])
    SLICE.append(tube(np.stack([(p[:, 0] - X0) / U, -(lay + 0.6) / U, -p[:, 1] / U], 1), np.linspace(0.021, 0.005, n) * rng.uniform(0.6, 1.2), bark, 5))
gems = [paint('медь', 0.28, 1, '#e98a52'), paint('малахит', 0.35, 0, '#2fbf8e', '#1c9a70', 0.12)]
for i in range(24):
    a, q = rng.random() * 6.28, rng.random() ** 0.5 * 0.86
    ex, ez = target['a'] * q * np.cos(a), target['b'] * q * np.sin(a)
    px, pz = target['x'] + ex * np.cos(target['t']) - ez * np.sin(target['t']), target['y'] + ex * np.sin(target['t']) + ez * np.cos(target['t'])
    v, f = ball(np.random.default_rng(i), 1)
    k = 0.018 + 0.035 * rng.random() ** 2
    SLICE.append(solid('самородок', v * k * [1, 0.8, 1.2] + [(px - X0) / U, -at(rel, np.array([px]), np.array([pz]))[0] / U - 0.4 * k, -pz / U], f, gems[int(rng.random() < 0.45)]))
drip = paint('натёк', 0.55, 0, '#6b6258')
for b in [b for b in W['bodies'] if b['type'] == 'void']:
    for i in range(11):
        k, up = rng.uniform(-0.75, 0.75), i % 4 > 0
        px = b['x'] + k * b['a']
        zz = np.linspace(b['y'] - 1.6 * b['b'], b['y'] + 1.6 * b['b'], 90)
        hole = at(rel, np.full(90, px), zz) < at(calm, np.full(90, px), zz) - 22
        if hole.sum() < 8:
            continue
        z0, tall, back = (zz[hole][0] - 3 if up else zz[hole][-1] + 3), (zz[hole][-1] - zz[hole][0]) * rng.uniform(0.15, 0.55), rng.uniform(6, 34)
        y0 = -(at(calm, np.array([px]), np.array([b['y']]))[0] - back) / U
        SLICE.append(tube([((px - X0) / U + rng.normal(0, 0.006) * j, y0, -(z0 + (1 if up else -0.6) * tall * j / 4) / U) for j in range(5)], np.array([1, 0.62, 0.4, 0.2, 0.04]) * rng.uniform(0.05, 0.09), drip, 7))


# ─── вышка: мачта, пол на опорах, свечи труб, талевый блок, будка, ёмкости ───
def box(c, size, m):
    c, h = np.array(c), np.array(size) / 2
    v = [c + h * [i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    return solid('ящик', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)


at3 = lambda x, y, z: (rx + x, ry + y, rz + z)
FLOOR, TOP = 0.44, 2.95
half = lambda z: 0.33 - 0.235 * (z - FLOOR) / (TOP - FLOOR)
box(at3(0, 0, FLOOR - 0.03), (0.98, 0.66, 0.06), dark)
box(at3(0.02, 0, 0.03), (1.15, 0.72, 0.05), rust)
for x in (-0.44, -0.15, 0.15, 0.44):
    for y in (-0.28, 0.28):
        beam(at3(x, y, 0), at3(x, y, FLOOR), 0.022, yellow)
for x in (-0.44, 0.15):
    beam(at3(x, -0.29, 0.05), at3(x + 0.29, -0.29, FLOOR - 0.05), 0.013, yellow)
    beam(at3(x + 0.29, -0.29, 0.05), at3(x, -0.29, FLOOR - 0.05), 0.013, yellow)
for z in (0.07, 0.13):  # перила
    beam(at3(-0.48, -0.32, FLOOR + z), at3(0.48, -0.32, FLOOR + z), 0.006, white)
for x in np.linspace(-0.48, 0.48, 9):
    beam(at3(x, -0.32, FLOOR), at3(x, -0.32, FLOOR + 0.13), 0.006, white)
lv = FLOOR + (TOP - FLOOR) * np.linspace(0, 1, 9) ** 0.9
for i in range(9):
    a, w = lv[i], half(lv[i])
    for s in (-1, 1):
        beam(at3(-w, s * w, a), at3(w, s * w, a), 0.012, yellow)
        beam(at3(s * w, -w, a), at3(s * w, w, a), 0.012, yellow)
        if i < 8:
            c, q = lv[i + 1], half(lv[i + 1])
            for d in (-1, 1):
                beam(at3(s * w, d * w, a), at3(s * q, d * q, c), 0.03, yellow)
            if i:
                for d in (-1, 1):
                    beam(at3(-d * w, s * w, a), at3(d * q, s * q, c), 0.011, yellow)
                    beam(at3(s * w, -d * w, a), at3(s * q, d * q, c), 0.011, yellow)
box(at3(0, 0, TOP + 0.03), (0.3, 0.3, 0.05), dark)
for x in (-0.05, 0.05):
    tube([at3(x, -0.07, TOP + 0.1), at3(x, 0.07, TOP + 0.1)], 0.055, red, 12)
beam(at3(0, 0, TOP + 0.05), at3(0, 0, TOP + 0.34), 0.008, white)
box(at3(0, 0, TOP + 0.35), (0.035, 0.035, 0.035), paint('маяк', 0.5, 0, '#ff3a20', '#ff3a20', 8))
box(at3(0.02, 0, 1.98), (0.46, 0.42, 0.025), dark)  # балкон верхового
for x in np.linspace(0.07, 0.19, 5):
    for y in (-0.1, 0.0, 0.1):
        beam(at3(x + 0.03, y, FLOOR), at3(x, y, 2.1), 0.011, steel, 6)  # свечи труб
HOOK = 1.5
for x in (-0.03, 0.03):
    beam(at3(x, 0, HOOK), at3(x, 0, TOP + 0.05), 0.004, dark)
box(at3(0, -0.02, HOOK), (0.13, 0.1, 0.17), red)
box(at3(0, -0.02, HOOK - 0.19), (0.09, 0.09, 0.15), dark)
beam(at3(0, 0, HOOK - 0.2), at3(0, 0, FLOOR), 0.016, steel, 8)
tube([at3(0, -0.2, FLOOR), at3(0, -0.24, 0.3), at3(0, -0.3, 0.12), (P3[2][0], P3[2][1], P3[2][2])], 0.055, steel)
for z, r in ((0.33, 0.1), (0.24, 0.085), (0.15, 0.1)):
    tube([at3(0, -0.24, z), at3(0, -0.24, z - 0.05)], r, red, 14)
box(at3(-0.34, 0.1, FLOOR + 0.13), (0.26, 0.3, 0.26), white)  # будка бурильщика
box(at3(-0.34, 0.1, FLOOR + 0.27), (0.3, 0.34, 0.025), rust)
box(at3(-0.34, -0.055, FLOOR + 0.16), (0.15, 0.01, 0.09), lampm)
for x in (0.36,):
    beam(at3(0.49, 0, FLOOR), at3(1.0, 0, 0.05), 0.04, rust)  # сходня
for i in range(9):
    tube([at3(1.02, -0.18 + 0.045 * (i % 5) + 0.02 * (i > 4), 0.09 + 0.04 * (i > 4)), at3(1.85, -0.18 + 0.045 * (i % 5) + 0.02 * (i > 4), 0.09 + 0.04 * (i > 4))], 0.019, steel, 8)
for x in (1.1, 1.75):
    box(at3(x, -0.08, 0.035), (0.05, 0.34, 0.07), rust)
for i, x in enumerate((-0.95, -1.4)):  # ёмкости с раствором и силосы
    box(at3(x, 0.05, 0.16), (0.4, 0.36, 0.24), [red, rust][i])
    for q in np.linspace(-0.17, 0.17, 5):
        box(at3(x + q, -0.135, 0.16), (0.015, 0.015, 0.24), dark)
    beam(at3(x - 0.2, -0.13, 0.36), at3(x + 0.2, -0.13, 0.36), 0.006, white)
for x in (-0.72, -1.02, -1.32):
    tube([at3(x, 0.55, 0.12), at3(x, 0.55, 0.2), at3(x, 0.55, 0.72), at3(x, 0.55, 0.78)], [0.04, 0.115, 0.115, 0.03], white, 14)

# ─── небо: картина из шума, облака освещены со стороны солнца ───
SW, SH = 1500, 420
u, v = np.meshgrid(np.linspace(-1.15, 1.15, SW), np.linspace(-0.6, 2.7, SH))
sun = np.exp(-np.hypot((u + 1.0) * 1.0, (v - 0.5) * 0.36) * 2.0)
c = mix(hx('#f0bd84'), hx('#8fb0c6'), smooth(0.1, 1.2, v))
c = mix(c, hx('#2d5c8c'), smooth(0.7, 2.5, v))
c = mix(c, hx('#ffb04f'), np.clip(1.2 * sun, 0, 0.95))
def puffs(u, v):
    """кучевые облака: круглые клубы трёх размеров поверх общей гряды"""
    a, b = u * 5.6 + 0.25 * fbm(u * 9, v * 5, 171), v * 2.6 + 0.25 * fbm(u * 9, v * 5, 172)
    lump = sum(w * np.clip(1 - cells(a * k, b * k * 1.15, 173 + i)[0], 0, 1) for i, (k, w) in enumerate(((1, 0.5), (2.3, 0.3), (5.1, 0.17), (10.7, 0.09))))
    mass = fbm(u * 2.1 + 5, v * 0.5 + 2, 174, 3) + 0.22 * smooth(-0.55, 0.5, u) * np.exp(-((v - 0.9) / 0.6) ** 2)
    return lump + 1.5 * (mass - 0.5) - 0.30 * np.abs(v - 0.95) ** 1.4 - 0.5 * smooth(0.55, 0.2, v)
d, d2 = puffs(u, v), puffs(u - 0.035, v + 0.07)
cloud = smooth(0.56, 0.68, d)
lit = np.clip(0.55 + (d - d2) * 2.6, 0, 1) * (0.55 + 0.45 * smooth(0.2, 1.3, v))
c = mix(c, mix(mix(hx('#8089a6'), hx('#d79a72'), np.clip(1.5 * sun, 0, 1)), mix(hx('#fff0dc'), hx('#ffc675'), np.clip(1.5 * sun, 0, 1)), lit), 0.96 * cloud)
bars = smooth(0.56, 0.74, fbm(u * 1.7 + 2, v * 7 + 0.5 * u, 175, 6)) * smooth(0.55, 0.9, v) * smooth(2.7, 1.6, v)
c = mix(c, mix(hx('#f3cdb4'), hx('#ffd08a'), np.clip(2 * sun, 0, 1)), 0.4 * bars * (1 - cloud))
c = np.maximum(c.mean(-1, keepdims=True) + (c - c.mean(-1, keepdims=True)) * 1.1, 0)
img = bpy.data.images.new('небо', SW, SH, float_buffer=True)
img.colorspace_settings.name = 'Linear Rec.709'
img.pixels.foreach_set(np.concatenate([c, np.ones((SH, SW, 1))], -1).astype(np.float32).ravel())
FAR, EYE = 110, -top(X0 + SPAN / 2) / U + HORIZON
k = 1 + FAR / DIST
sky = solid('небо', [(CX + a * FW / 2 * k, FAR, EYE + q * k) for a, q in ((-1.15, -0.6), (1.15, -0.6), (1.15, 2.7), (-1.15, 2.7))], [(0, 1, 2, 3)], paint('небо', 1, 0, '#000000'))
sky.data.uv_layers.new(name='uv').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
m = sky.data.materials[0]
tex, em = node(m, 'TexImage'), node(m, 'Emission', Strength=1.0)
tex.image = img
wire(m, (tex.outputs[0], em.inputs[0]), (em.outputs[0], m.node_tree.nodes['Material Output'].inputs[0]))
sky.visible_diffuse = sky.visible_shadow = False

# ─── свет: солнце слева у горизонта; стену оно задевает вскользь и чуть выше ───
only, rest = bpy.data.collections.new('стена'), bpy.data.collections.new('кроме стены')
for o in SLICE:
    only.objects.link(o)
    rest.objects.link(o)
for q in rest.collection_objects:
    q.light_linking.link_state = 'EXCLUDE'
def shine(name, frm, color, power, coll):
    s = bpy.data.lights.new(name, 'SUN')
    s.color, s.energy, s.angle = hx(color), power, 0.02
    o = bpy.data.objects.new(name, s)
    o.rotation_euler = Vector(frm).to_track_quat('Z', 'Y').to_euler()
    o.light_linking.receiver_collection = coll
    bpy.context.collection.objects.link(o)
shine('солнце', (-0.92, -0.20, 0.27), '#ffbd80', 7.6, rest)
shine('солнце стены', (-0.66, -0.52, 0.54), '#ffd2a0', 5.6, only)
spark = bpy.data.lights.new('искра', 'POINT')
spark.energy, spark.color, spark.shadow_soft_size = 12, (1, 0.62, 0.25), 0.05
o = bpy.data.objects.new('искра', spark)
o.location = tip + ax * 0.12 + np.array([0, -0.32, 0])
bpy.context.collection.objects.link(o)
w = bpy.data.worlds.new('мир')
bpy.context.scene.world = w
w.node_tree.nodes['Background'].inputs[0].default_value = (*hx('#a9bcd8'), 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.6

HEIGHT = WIDTH * 9 // 16
cam = bpy.data.cameras.new('камера')
cam.sensor_width, cam.lens, cam.clip_end = 36, LENS, 500
co = bpy.data.objects.new('камера', cam)
co.location, co.rotation_euler = (CX, -DIST, EYE), (np.pi / 2, 0, 0)  # взгляд прямо, без наклона
cam.shift_y = (UP - HORIZON - FH / 2) / FW
bpy.context.collection.objects.link(co)
bpy.context.scene.camera = co
sc = bpy.context.scene
sc.cycles.transparent_max_bounces = 4
sc.view_settings.view_transform = 'AgX'
sc.view_settings.exposure = 0.3
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.cycles.debug_use_compact_bvh = True
for q in bpy.data.materials:  # дымка светится сама, но лампой её не считаем: иначе память уходит в гигабайты
    q.cycles.emission_sampling = 'NONE'
# память: сцена уже в Blender, большие массивы больше не нужны
for q in [q for q, a in globals().items() if isinstance(a, np.ndarray) and a.nbytes > 1e6]:
    del globals()[q]
del edge
gc.collect()
ctypes.CDLL('libc.so.6').malloc_trim(0)
mem = lambda: int(open('/proc/self/statm').read().split()[1]) * 4 // 1024
print('Собрано, МБ:', mem(), 'пик', resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024, flush=True)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
render(OUT, WIDTH, HEIGHT, SAMPLES)

# ─── плёнка: мягкое свечение ярких мест и тёмные углы ───
img = bpy.data.images.load(OUT)
p = np.array(img.pixels[:], np.float32).reshape(HEIGHT, WIDTH, 4)
rgb = p[..., :3]
hot = np.clip(rgb - 0.78, 0, 1)
rgb = rgb + 0.55 * np.stack([gaussian_filter(hot[..., i], WIDTH / 70) for i in range(3)], -1)
lum = rgb.mean(-1, keepdims=True)  # насыщенность, контраст, тёплый свет и холодная тень
rgb = lum + (rgb - lum) * 1.07
rgb = rgb - 0.04 * np.sin(np.clip(rgb, 0, 1) * 2 * np.pi) + (lum - 0.45) * [0.02, 0.0, -0.03]
yv, xv = np.mgrid[-1:1:HEIGHT * 1j, -1:1:WIDTH * 1j]
p[..., :3] = np.clip(rgb * (1 - 0.20 * smooth(0.75, 1.5, np.hypot(xv, yv)))[..., None], 0, 1)
img.pixels.foreach_set(p.ravel())
img.save()
print('Готово', OUT, 'память, МБ:', resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024)
