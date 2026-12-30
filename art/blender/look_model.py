"""Вид «музейный макет»: ручная диорама под мягким студийным светом. Основа: slice.py, карта та же.
python3 art/blender/look_model.py day art/out/look-model.png 960 24"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector
from scipy.ndimage import gaussian_filter
from kit import *

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = os.path.abspath(args[1] if len(args) > 1 else 'art/out/look-model.png')
WIDTH, SAMPLES = int(args[2]) if len(args) > 2 else 960, int(args[3]) if len(args) > 3 else 24
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W = json.load(open(os.path.join(ROOT, 'art/out/world.json')))
U, SPAN, BOTTOM = 100.0, 2080.0, 745.0  # метров в единице, метров в кадре, глубина низа макета
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(W['seed'])
xs = np.array(W['xs'], float)
target = next(b for b in W['bodies'] if b['target'])
X0 = float(np.clip(target['x'] - SPAN * 0.42, 0, W['W'] - SPAN))
top = lambda x: np.interp(x, xs, W['layers'][0])
sx, sz = lambda x: (x - X0) / U, lambda z: -z / U  # метры карты в сцену
WS, HS, CAMZ, SKY = SPAN / U, SPAN / U * 9 / 16, 3.0, 3.75
DIST = WS * 70 / 36
RED, CREAM, BRASS = '#c8472a', '#e9dcc0', '#c79a4b'

# ─── порода: резьба, потом роспись. Высоты в метрах ───
Q = 1.0 if WIDTH >= 900 else 0.72
NX, NZ = int(2300 * Q), int(860 * Q)
xl = np.linspace(X0 - 70, X0 + SPAN + 70, NX)
Z = top(xl)[None] + np.linspace(0, 1, NZ)[:, None] * (BOTTOM - top(xl)[None])
X = np.broadcast_to(xl, Z.shape)
px_m = NX / (SPAN + 140)  # точек сетки на метр


def carve(x, y, seed):
    """следы стамески: расстояния до двух ближайших центров, номер скола и место внутри него"""
    ix, iy = np.floor(x), np.floor(y)
    f1, f2 = np.full(x.shape, 9.0), np.full(x.shape, 9.0)
    who, ax, ay = (np.zeros(x.shape) for _ in range(3))
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            cx, cy = ix + i, iy + j
            ox, oy = cx + hash2(cx, cy, seed) - x, cy + hash2(cx, cy, seed + 5) - y
            dd = np.hypot(ox, oy)
            near = dd < f1
            f2 = np.where(near, f1, np.minimum(f2, dd))
            who, ax, ay = np.where(near, hash2(cx, cy, seed + 9), who), np.where(near, ox, ax), np.where(near, oy, ay)
            f1 = np.where(near, dd, f1)
    return f1, f2, who, ax, ay


# сдвиг по разлому снимаем с кровель и возвращаем вдоль настоящей наклонной трещины
shift = np.zeros(Z.shape)
fault, step = np.full(Z.shape, 999.0), np.zeros(Z.shape)
clean = [np.array(l, float) for l in W['layers']]
for f in W['faults']:
    e = X - f['x'] - f['k'] * (Z - top(f['x'])) + 5 * (fbm(Z / 40, Z * 0 + 3, 5) - 0.5)
    shift += f['th'] * smooth(-1.5, 1.5, e)
    fault, step = np.minimum(np.abs(e), fault), step + smooth(-1.5, 1.5, e)
    for k in range(1, 6):
        c = clean[k]
        inside = np.abs(xs[:-1] - f['x']) < 420
        jump = int(np.argmax(np.where(inside, np.sign(f['th']) * np.diff(c), -1e9)))
        c[jump + 1:] -= f['th'] * (1 if k > 1 else 0.5)
        clean[k] = c
wob = (fbm(X / 34, Z / 34, 3) - 0.5) * 9
edge = [np.interp(X, xs, clean[k]) + (0 if not k else shift * (1 if k > 1 else 0.5)) for k in range(6)]
K = sum((Z + wob >= edge[k]).astype(int) for k in range(1, 6))
D = Z + wob - np.choose(K, edge)
Zf = Z - shift
fine, big = fbm(X / 10, Z / 10, 11), fbm(X / 130, Z / 80, 23)
col, rel = np.zeros(Z.shape + (3,)), np.zeros(Z.shape)


def on(k, color, relief):
    global col, rel
    m = K == k
    col, rel = np.where(m[..., None], color, col), np.where(m, relief, rel)


tone = lambda *cs: [hexrgb(c) for c in cs]
# почва: крошка, камешки, тёмный перегной у травы
f1, f2, who, _, _ = carve(X / 8, Z / 7, 31)
peb = smooth(0.5, 0.15, f1) * (who > 0.55)
a, b, c = tone('#3a281c', '#604630', '#937a58')
on(0, mix(mix(a, b, np.clip(fine * 1.5 - 0.25 + 0.4 * smooth(6, 26, D), 0, 1)), c, 0.8 * peb * (who > 0.86)), 3 * fine + 4 * peb)
# красная глина: вертикальные сколы лопаткой
f1, f2, who, _, _ = carve(X / 21 + 0.5 * noise(X / 30, Z / 30, 7), Zf / 52, 41)
a, b, c = tone('#84402c', '#ab5b40', '#cd8d66')
on(1, mix(mix(a, b, 0.6 * who + 0.5 * big), c, 0.55 * smooth(0.62, 0.8, noise(X / 60, Zf / 9, 43))), 15 * f1**2 + 3 * who + 2 * fine)
# песчаник: косая слоистость пачками, тёплые полосы
pack = (Zf + 26 * noise(X / 260, Zf / 300, 50)) / 41 + 0.7 * noise(X * 0 + 2, Zf / 50, 49)
pi, pf = np.floor(pack), pack % 1
bed = noise(X / 420 + pi * 7, (Zf + (0.05 + 0.1 * hash2(pi, pi * 0, 53)) * X * np.where(pi % 2 == 0, 1, -0.6) + 10 * noise(X / 70, Zf / 50, 54)) / 4.6, 52)
f1, _, who, _, _ = carve(X / 74, Zf / 17, 55)
a, b, c = tone('#b9783a', '#dba95c', '#efd49a')
on(2, mix(mix(a, b, np.clip(bed * 1.5 - 0.1, 0, 1)), c, 0.75 * smooth(0.45, 0.9, hash2(pi, pi * 0, 57) * 0.6 + 0.5 * bed)), 3.5 * bed + 6 * f1**2 - 2.5 * smooth(0.07, 0, np.minimum(pf, 1 - pf)) + 4 * big + 3.5 * fine)
# сланец: стопка тонких пластин с обломанными краями
v = (Zf + 24 * noise(X / 240, Zf / 260, 61) + 5 * noise(X / 60, Zf / 60, 62)) / 6.6 + 1.3 * noise(X * 0 + 1, Zf / 27, 63)
vi, vf = np.floor(v), v % 1
seg = np.floor(X / (260 + 420 * hash2(vi, vi * 0, 65)) + 9 * hash2(vi, vi * 0, 66) + 0.05 * noise(X / 7, vi, 69))
pl = hash2(vi, seg, 67)
a, b, c = tone('#474c5e', '#767d92', '#a3a7b2')
on(3, mix(mix(a, b, np.clip(0.15 + 0.9 * hash2(vi, seg, 68), 0, 1)), c, 0.5 * (hash2(vi, vi * 0, 64) > 0.8)), 6.5 * pl + 2 * smooth(0, 0.4, vf) + 5 * noise(X / 45, Zf / 11, 60) + 2 * fine)
# известняк: толстые светлые пласты, редкие трещины, ракушки
lb = (Zf + 30 * noise(X / 230, Zf / 260, 71) + 5 * noise(X / 40, Zf / 90, 70) - 0.02 * X) / 46 + 0.8 * noise(X * 0 + 3, Zf / 60, 79)
li, lf = np.floor(lb), lb % 1
jw = 150 + 130 * hash2(li, li * 0, 73)
jx = (X + 16 * noise(X * 0 + li, Zf / 12, 74) + 0.35 * Zf + 300 * hash2(li, li * 0, 75)) / jw
jd = np.minimum(jx % 1, 1 - jx % 1) * jw
a, b, c = tone('#b09c78', '#d9caa8', '#f0e7cf')
seam = np.maximum(smooth(0.05, 0, np.minimum(lf, 1 - lf)) * smooth(0.35, 0.6, noise(X / 95, li, 88)), 0.55 * smooth(2.6, 0.4, jd) * (hash2(np.round(jx), li, 76) > 0.72) * smooth(0.75, 0.4, lf))
on(4, mix(mix(a, b, np.clip(0.35 + 0.5 * hash2(li, li * 0, 77) + 0.5 * (big - 0.4), 0, 1)), c, 0.6 * smooth(0.45, 0.75, noise(X / 130, Zf / 15, 80))), 9 * hash2(li, li * 0, 78) + 20 * fbm(X / 85, Zf / 34, 78, 3) + 5 * noise(X / 48 + Zf / 60, Zf / 8, 72) + 3 * fine - 7 * seam)
n_shell = 0
for _ in range(400):  # ракушки: спираль, вырезанная в пласте
    if n_shell >= 6:
        break
    cx, cz, R = X0 + SPAN * rng.random(), 380 + 340 * rng.random(), 9 + 6 * rng.random()
    i, j = int((cx - xl[0]) * px_m), int(np.argmin(np.abs(Z[:, min(NX - 1, int((cx - xl[0]) * px_m))] - cz)))
    if K[j, i] != 4 or D[j, i] < 24 or K[min(NZ - 1, j + 40), i] != 4 or any(np.hypot((cx - b['x']) / (b['a'] + 40), (cz - b['y']) / (b['b'] + 40)) < 1 for b in W['bodies']) or min(np.hypot(cx - p[0], cz - p[1]) for p in W['route']) < 60:
        continue
    dx, dz = X - cx, Z - cz
    r, an = np.hypot(dx, dz) / R, np.arctan2(dz, dx)
    m = r < 1
    turn = (np.log(np.maximum(r, 0.05)) / 0.42 - an / (2 * np.pi)) % 1
    rel = np.where(m, rel + 7 * np.sqrt(np.clip(1 - r**2, 0, 1)) + 5 * np.sin(np.pi * turn) + 1.2 * np.cos(an * 22) - 2, rel)
    col = np.where(m[..., None], mix(hexrgb('#8f6b42'), hexrgb('#ecd9ae'), np.sin(np.pi * turn)), col)
    n_shell += 1
# гранит: крупные грани ножом, кварцевые жилки
f1, f2, who, ax, ay = carve(X / 74 + 0.4 * noise(X / 60, Z / 60, 81), Zf / 48 + 0.35 * X / 74, 82)
g1, g2, gw, bx, by = carve(X / 27, Zf / 22, 86)
a, b, c = tone('#2b272d', '#5d525a', '#c9a99a')
vein = smooth(0.02, 0.006, np.abs(noise(X / 420 + Zf / 210, Zf / 700 - X / 900, 87) - 0.5)) * smooth(0.4, 0.6, noise(X / 60, Zf / 60, 89))
on(5, mix(mix(a, b, 0.55 * who + 0.45 * gw * fine), c, 0.75 * vein), 20 * who + 15 * ((who * 7 % 1 - 0.5) * ax + (who * 13 % 1 - 0.3) * ay) * 1.6 + 7 * (gw * 5 % 1 - 0.5) * bx + 5 * by + 2 * fine)

STEP = 6.0
bulge = 42 * (fbm(X / 210, Z / 130, 301, 3) - 0.5)
base = STEP * K + bulge  # нижние слои выступают ступенькой, на кромке ложится свет
rel = rel + base - 8 * smooth(5, 0, D) * (K > 0)
rel += 7 * step - 15 * smooth(4.2, 1.2, fault) * (0.6 + 0.8 * fine)
col *= (1 - 0.5 * smooth(5, 1, fault))[..., None]


def body_r(b, x, z):
    dx, dz = x - b['x'], z - b['y']
    r = np.hypot((dx * np.cos(b['t']) + dz * np.sin(b['t'])) / b['a'], (-dx * np.sin(b['t']) + dz * np.cos(b['t'])) / b['b'])
    return r + 0.3 * (fbm(x / 24, z / 24, 91) - 0.5)


def front(b):
    """насколько порода выступает к зрителю у тела"""
    i, j = int((b['x'] - xl[0]) * px_m), int(np.argmin(np.abs(Z[:, int((b['x'] - xl[0]) * px_m)] - b['y'])))
    return base[j, i] + 6


seen = [b for b in W['bodies'] if X0 - 100 < b['x'] < X0 + SPAN + 100]
flood = {}
for b in seen:
    r, y0 = body_r(b, X, Z), front(b)
    b['front'], bowl = y0, np.sqrt(np.clip(1 - r**2, 0, 1))
    if b['type'] == 'void':  # пещера: чаша уходит вглубь, край светлый, дно тёмное
        ledge = sum(smooth(e, e - 0.05, r + 0.16 * (fbm(X / 13, Z / 13, 94 + i) - 0.5)) for i, e in enumerate((1.0, 0.8, 0.58, 0.34)))
        rel = np.where((r < 1.05) & (ledge > 0.01), y0 - 4 - 17 * ledge + 9 * fine, rel)
        col = np.where((r < 1)[..., None], col * np.interp(ledge, range(5), (1, 0.9, 0.62, 0.3, 0.06))[..., None], mix(col, col * 1.2, 0.6 * smooth(1.2, 1.03, r)))
    elif b['type'] == 'water':  # полость, залитая смолой: внизу глубже и темнее
        level = b['y'] - 0.55 * b['b']
        flood[id(b)] = level
        rel = np.where(r < 1, y0 - 8 - 34 * bowl + 3 * fine, rel)
        wet = mix(hexrgb('#a5f2e6'), hexrgb('#1a86b0'), smooth(level, b['y'] + b['b'], Z))
        col = np.where((r < 1)[..., None], np.where((Z > level)[..., None], wet, col * 0.6), mix(col, col * hexrgb('#7f9aa0') * 1.3, 0.75 * smooth(1.55, 1.0, r)))
    elif b['type'] in ('copper', 'graphite', 'hard'):
        rel = np.where(r < 1, y0 - 12 * bowl + 4 * fine, rel)
        col = np.where((r < 1)[..., None], hexrgb({'copper': '#1f5a48', 'graphite': '#191c21', 'hard': '#3a3052'}[b['type']]) * (0.6 + 0.8 * fine)[..., None], col)

way = np.array(W['route'])
q = np.linspace(0, len(way) - 1, 220)
path = np.stack([np.interp(q, np.arange(len(way)), way[:, i]) for i in (0, 1)], 1)
path = np.stack([gaussian_filter(path[:, i], 5, mode='nearest') for i in (0, 1)], 1)
path[0], path[-1] = way[0], way[-1]
near = np.full(Z.shape, 1e9)
box = (X > path[:, 0].min() - 60) & (X < path[:, 0].max() + 60) & (Z < path[-1, 1] + 60)
bxz = np.stack([X[box], Z[box]], -1)
near[box] = np.min([np.hypot(bxz[:, 0] - p[0], bxz[:, 1] - p[1]) for p in path[::2]], 0)
idx = [(int((p[0] - xl[0]) * px_m), int(np.argmin(np.abs(Z[:, int((p[0] - xl[0]) * px_m)] - p[1])))) for p in path]
lie = gaussian_filter(np.array([base[j, i] for i, j in idx], float), 9, mode='nearest') + 3  # как труба лежит в породе
lieZ = np.interp(Z, path[:, 1], lie)
slot = smooth(17, 14, near)  # ствол скважины: вырезанный жёлоб с цементной рубашкой
rel = rel * (1 - slot) + (lieZ - 11) * slot
col = mix(col, hexrgb('#43352a') * (0.8 + 0.5 * fine)[..., None], slot)
sleeve = smooth(13.5, 15, near) * smooth(20.5, 19, near)
rel, col = np.where(sleeve > 0.5, lieZ + 5 + 1.5 * fine, rel), mix(col, hexrgb('#7d6f60') * (0.75 + 0.4 * fine)[..., None], sleeve)

# роспись: тёмная проливка в углублениях, сухая кисть по рёбрам, мазки
c1, c2 = rel - gaussian_filter(rel, 3.2 * px_m), rel - gaussian_filter(rel, 11 * px_m)
col = col * (0.86 + 0.28 * fbm(X / 70, Z / 50, 13))[..., None] * (0.92 + 0.16 * noise(X / 14 + Z / 40, Z / 3, 14))[..., None]
col *= (1 - 0.5 * smooth(-0.6, -4, c1))[..., None] * (1 - 0.42 * smooth(-1, -9, c2))[..., None]
col = mix(col, np.clip(col * 1.5 + 0.06, 0, 0.92), 0.7 * smooth(0.7, 3.2, c1) * (0.5 + 0.8 * fine))
grid_mesh('срез', np.stack([sx(X), -rel / U, sz(Z)], -1), np.clip(col, 0, 0.92), paint('порода', 0.86))


# ─── материалы и простые детали ───
def mat(name, rough=0.6, metal=0.0, color=None, **more):
    m = paint(name, rough, metal, color)
    p = m.node_tree.nodes['Principled BSDF']
    for k, val in more.items():
        p.inputs[k.replace('_', ' ')].default_value = val
    return m


def vary(m, spread=0.35, hue=0.03):
    """у каждой копии свой оттенок"""
    t = m.node_tree
    p = t.nodes['Principled BSDF']
    old, info, hsv = p.inputs['Base Color'].links[0].from_socket, t.nodes.new('ShaderNodeObjectInfo'), t.nodes.new('ShaderNodeHueSaturation')
    for name, lo, hi in (('Value', 1 - spread, 1 + spread), ('Hue', 0.5 - hue, 0.5 + hue)):
        r = t.nodes.new('ShaderNodeMapRange')
        r.inputs[3].default_value, r.inputs[4].default_value = lo, hi
        t.links.new(info.outputs['Random'], r.inputs[0])
        t.links.new(r.outputs[0], hsv.inputs[name])
    t.links.new(old, hsv.inputs['Color'])
    t.links.new(hsv.outputs[0], p.inputs['Base Color'])
    return m


def resin(name, color, gloss=1.0):
    """прозрачная смола: цвет пропускает, блик держит, шума не даёт"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    tr, gl, mx, fr = (t.nodes.new(k) for k in ('ShaderNodeBsdfTransparent', 'ShaderNodeBsdfGlossy', 'ShaderNodeMixShader', 'ShaderNodeFresnel'))
    tr.inputs[0].default_value, gl.inputs['Roughness'].default_value = (*hexrgb(color), 1), 0.06
    fr.inputs[0].default_value = 1.35 + 0.35 * gloss
    for s, d in ((fr.outputs[0], mx.inputs[0]), (tr.outputs[0], mx.inputs[1]), (gl.outputs[0], mx.inputs[2]), (mx.outputs[0], out.inputs[0])):
        t.links.new(s, d)
    return m


def mesh(name, V, F, C, m, soft=False):
    """сетка с цветом в вершинах из массивов"""
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(V, float).tolist(), [], np.asarray(F, int).tolist())
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.concatenate([C, np.ones((len(V), 1))], 1).reshape(-1).astype(np.float32))
    me.materials.append(m)
    me.polygons.foreach_set('use_smooth', np.full(len(me.polygons), soft))
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def scatter(name, V, F, pos, size, tint, m, r, up=False, soft=False):
    """много копий в одной сетке. up: крутим только вокруг вертикали"""
    n = len(pos)
    q4 = r.normal(size=(n, 4))
    if up:
        q4[:, 1:3] *= 0.12
    w, x, y, z = (q4 / np.linalg.norm(q4, axis=1, keepdims=True)).T
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]).transpose(2, 0, 1)
    P = np.einsum('nij,vj->nvi', R, V) * np.asarray(size).reshape(n, 1, -1) + np.asarray(pos)[:, None]
    return mesh(name, P.reshape(-1, 3), (np.array(F)[None] + np.arange(n)[:, None, None] * len(V)).reshape(-1, len(F[0])), np.repeat(tint, len(V), 0), m, soft)


def tube(path3, radius, m, sides=20):
    P, R = np.asarray(path3, float), np.broadcast_to(radius, len(path3))
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    A = np.cross(T, (0, 1, 0.001))
    A /= np.linalg.norm(A, axis=1, keepdims=True)
    B = np.cross(T, A)
    an = np.arange(sides) / sides * 2 * np.pi
    V = (P[:, None] + R[:, None, None] * (np.cos(an)[None, :, None] * A[:, None] + np.sin(an)[None, :, None] * B[:, None])).reshape(-1, 3)
    F = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(len(P) - 1) for j in range(sides)]
    return solid('труба', V, F + [tuple(range(sides)), tuple(range(len(V) - sides, len(V)))], m, True)


def block(c, s, m, turn=0.0, bevel=0.012):
    v = [(i * s[0] / 2, j * s[1] / 2, k * s[2] / 2) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    o = solid('брусок', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)
    o.location, o.rotation_euler = c, (0, 0, turn)
    b = o.modifiers.new('фаска', 'BEVEL')
    b.width, b.segments = min(bevel, min(s) * 0.3), 2
    return o


def ico(level, seed, rough=0.0, freq=2.0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=level, radius=1)
    o = bpy.context.object
    V = np.array([v.co[:] for v in o.data.vertices])
    F = [tuple(p.vertices) for p in o.data.polygons]
    bpy.data.objects.remove(o)
    d = fbm(V[:, 0] * freq + V[:, 2] * 1.3 + 50, V[:, 1] * freq - V[:, 2] * 1.7 + 50, seed, 4) - 0.5
    return V * (1 + rough * 2 * d)[:, None], F


# ─── вода, пещеры, руда ───
pour = mat('смола', 0.06, 0, None, Coat_Weight=1.0, Emission_Strength=0.3)
nt = pour.node_tree
nt.links.new(next(n for n in nt.nodes if n.type == 'VERTEX_COLOR').outputs[0], nt.nodes['Principled BSDF'].inputs['Emission Color'])
for b in seen:
    y0, r = b['front'], np.random.default_rng(int(b['x']))
    host = col[int(np.argmin(np.abs(Z[:, int((b['x'] - xl[0]) * px_m)] - (b['y'] - b['b'] - 22)))), int((b['x'] - xl[0]) * px_m)]
    if b['type'] == 'water':
        gxx, gzz = np.meshgrid(np.linspace(b['x'] - b['a'] * 1.1, b['x'] + b['a'] * 1.1, 200), np.linspace(flood[id(b)], b['y'] + b['b'] * 1.3, 40))
        rr = body_r(b, gxx, gzz)
        dome = 5 * np.sqrt(np.clip(1.05 - rr**2, 0, 1)) + 3.2 * noise(gxx / 26, gzz / 7, 93)
        V, ids = np.stack([sx(gxx), -(y0 - 7 + dome) / U, sz(gzz)], -1).reshape(-1, 3), np.arange(gxx.size).reshape(gxx.shape)
        F = np.stack([ids[:-1, :-1], ids[:-1, 1:], ids[1:, 1:], ids[1:, :-1]], -1)[(rr < 1.03)[:-1, :-1]].reshape(-1, 4)
        deep = np.clip((gzz - flood[id(b)]) / (b['y'] + b['b'] - flood[id(b)]), 0, 1)
        c1_, c2_, _ = cells(gxx / 19 + noise(gxx / 14, gzz / 9, 95), gzz / 8, 96)
        tint = mix(mix(hexrgb('#7fe6dc'), hexrgb('#1a9dbb'), smooth(0, 0.4, deep)), hexrgb('#0b4a7c'), smooth(0.3, 0.95, deep) * smooth(1.0, 0.6, rr))
        tint = mix(tint, hexrgb('#d8fff4'), 0.55 * smooth(0.16, 0.02, c2_ - c1_) * smooth(0.75, 0.1, deep))
        tint = mix(tint, hexrgb('#9adfd2'), 0.6 * smooth(0.86, 1.0, rr))
        use, inv = np.unique(F, return_inverse=True)
        mesh('вода', V[use], inv.reshape(-1, 4), tint.reshape(-1, 3)[use], pour, True)
        nb = 14
        pb = np.stack([b['x'] + (r.random(nb) - 0.5) * 1.3 * b['a'], flood[id(b)] + 3 + b['b'] * 0.9 * r.random(nb) ** 1.5], 1)
        pb = pb[body_r(b, pb[:, 0], pb[:, 1]) < 0.85]
        scatter('пузырьки', *ico(2, 1), np.stack([sx(pb[:, 0]), pb[:, 0] * 0 - (y0 - 1) / U, sz(pb[:, 1])], 1), 0.01 + 0.014 * r.random((len(pb), 1)), np.tile(hexrgb('#dcfff8'), (len(pb), 1)), mat('пузырёк', 0.1, 0, None), r, soft=True)
        lx = gxx[0][rr[0] < 0.98]  # зеркало воды сверху и светлая кромка
        if len(lx) > 3:
            zl = sz(flood[id(b)])
            V = [(sx(p), -(y0 - 4 - (30 if s else 0)) / U, zl) for s in (0, 1) for p in lx]
            solid('зеркало воды', V, [(i, i + 1, len(lx) + i + 1, len(lx) + i) for i in range(len(lx) - 1)], mat('гладь', 0.05, 0, '#a9ece8'))
            tube([(sx(p), -(y0 - 2) / U, zl) for p in lx[2:-2]], 0.014, mat('кромка', 0.1, 0, '#d9fbf6'), 6)
    if b['type'] == 'void':
        stone = mat('натёк', 0.8, 0, None)
        for s, spots in ((-1, ((-0.5, 0.5), (-0.36, 1.0), (0.3, 0.62))),):
            for u, L in spots:
                L, u = L * b['b'], u + 0.04 * r.normal()
                zz = b['y'] + s * np.linspace(0.2, 1.5, 60) * b['b']
                edge_z = zz[int(np.argmax(body_r(b, b['x'] + u * b['a'] + zz * 0, zz) > 0.97))]
                t = np.linspace(0, 1, 7)
                w0 = (3 + 3 * L / b['b']) / U
                P = [(sx(b['x'] + u * b['a']), -(y0 - 24) / U, sz(edge_z + s * 4 - s * (L + 4) * k)) for k in t]
                o = tube(P, w0 * (1 - t) ** 1.2 * (1 + 0.25 * np.sin(t * 20)) + 0.002, stone, 9)
                a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
                a.data.foreach_set('color', np.tile([*np.clip(host * 0.6, 0, 0.9), 1], len(o.data.vertices)).astype(np.float32))
    if b['type'] in ('copper', 'graphite'):
        n = 420 if b['type'] == 'copper' else 150
        p = np.stack([b['x'] + (r.random(n * 3) * 2 - 1) * b['a'] * 1.1, b['y'] + (r.random(n * 3) * 2 - 1) * b['b'] * 1.35], 1)
        rr = body_r(b, p[:, 0], p[:, 1])
        ok = (rr < 0.97) & (np.hypot(p[:, 0] - way[-1, 0], p[:, 1] - way[-1, 1]) > (24 if b['target'] else 0))
        p, rr = p[ok][:n], rr[ok][:n]
        pos = np.stack([sx(p[:, 0]), -(y0 - 9 * np.sqrt(np.clip(1 - rr**2, 0, 1)) + 5 * r.random(len(p))) / U, sz(p[:, 1])], 1)
        V, F = ico(1, 5, 0.5)
        size = (4 + 7 * r.random(len(p)) ** 2)[:, None] / U * np.array([1, 0.85, 1])
        if b['type'] == 'graphite':
            tint = np.clip(hexrgb('#4a525c') * (0.4 + 1.0 * r.random((len(p), 1))), 0, 1)
            scatter('графит', V, F, pos, size * np.array([1.5, 1, 0.5]), tint, mat('графит', 0.32, 0.6), r)
        else:
            cu = r.random(len(p)) < 0.6
            cvar = lambda k, c, d: mix(hexrgb(c), hexrgb(d), r.random(int(k.sum())))
            scatter('самородки', V, F, pos[cu], size[cu] * 1.1, cvar(cu, '#d9743a', '#f6b27c'), mat('медь', 0.26, 1.0), r)
            V, F = ico(3, 8, 0.22, 3)
            scatter('малахит', V, F, pos[~cu], size[~cu], cvar(~cu, '#0c6349', '#46b88f'), mat('малахит', 0.22, 0, None, Coat_Weight=0.6), r, soft=True)

# ─── труба и долото ───
steel = mat('труба', 0.3, 0.85, '#d3dadd')
dark, brass = mat('чугун', 0.45, 0.4, '#30353b'), mat('латунь', 0.3, 1.0, BRASS)
P = np.stack([sx(path[:, 0]), -lie / U, sz(path[:, 1])], 1)
s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
E = s[-1] - 0.2
cuts = [(0.0, 1.05, 0.105), (0.9, 3.4, 0.086), (3.2, E, 0.068)]  # колонна сужается вниз, как настоящая
at = lambda t: np.stack([np.interp(t, s, P[:, i]) for i in range(3)], -1)
for a, b, rad in cuts:
    tube(at(np.linspace(a, b, 90)), rad, steel, 24)
    tube(at(np.linspace(b - 0.07, b + 0.02, 4)), rad + 0.018, brass, 24)
for t in np.arange(0.5, E - 0.3, 0.92):  # редкие муфты
    rad = next(c[2] for c in cuts if c[0] <= t <= c[1])
    tube(at(np.linspace(t - 0.05, t + 0.05, 4)), rad + 0.012, steel, 24)
end, ax3 = at(s[-1]), at(s[-1]) - at(s[-1] - 0.1)
ax3 = ax3 / np.linalg.norm(ax3)
tube([end + ax3 * k for k in (-0.24, -0.16, -0.08, 0.0)], [0.07, 0.1, 0.14, 0.145], brass, 24)
r = np.random.default_rng(4)
V, F = ico(3, 3, 0)
teeth = V[::9]
for k in range(3):
    c = end + ax3 * 0.05 + np.array([np.cos(k * 2.09 - 0.52) * 0.08, np.sin(k * 2.09 - 0.52) * 0.05 - 0.05, 0])
    solid('шарошка', c + V * 0.082, F, steel, True)
    scatter('зубья', *ico(1, 1), c + teeth * 0.08, np.full(len(teeth), 0.016), np.tile(hexrgb('#f3e2b4'), (len(teeth), 1)), mat('зуб', 0.3, 0.8), r)

# ─── земля сверху: мох, река из смолы, горы из гипса ───
g0 = lambda x: -top(np.clip(x * U + X0, 0, W['W'])) / U
RX, RY = float(sx(way[0, 0])), 0.56
RZ, CX = float(g0(RX)), WS / 2
GX, GY = int(1150 * Q), int(640 * Q)
gx, gs = np.linspace(-7.5, WS + 7.5, GX), np.linspace(0, 1, GY)
Xg = np.broadcast_to(gx, (GY, GX))
lip = -0.1 - 0.12 * fbm(gx / 0.5, gx * 0, 201)
Yg = lip[None] + 27 * gs[:, None] ** 1.8
rise = smooth(0.3, 4.5, Yg)
H = g0(Xg) * (1 - rise) + 0.08 * rise + 0.085 * np.clip(Yg, 0, 9) + rise * (fbm(Xg / 3.4, Yg / 3.4, 203) - 0.42) * 1.5
xc = lambda y: 13.4 + 2.5 * np.sin(y * 0.6 + 0.2) - 0.12 * y
zw = lambda y: 0.0 + 0.098 * np.clip(y - 1.9, 0, 9)
river = np.abs(Xg - xc(Yg)) / np.sqrt(1 + (1.5 * np.cos(Yg * 0.6 + 0.2)) ** 2) - (0.34 - 0.012 * Yg) + 0.1 * (fbm(Xg / 0.4, Yg / 0.4, 205) - 0.5)
pond = (np.hypot((Xg - xc(1.3)) / 2.3, (Yg - 1.2) / 0.95) - 1) * 0.95 + 0.16 * (fbm(Xg / 0.6, Yg / 0.6, 206) - 0.5)
shore = np.where(Yg < 13, np.minimum(river + 9 * smooth(1.6, 1.0, Yg), pond), 9.0)
H = np.minimum(H, zw(Yg) + 0.02 + 0.05 * np.clip(shore, 0, 1.5) + 0.5 * np.maximum(shore - 1.5, 0)) * smooth(-0.02, 0.1, shore) + (zw(Yg) - 0.09) * (1 - smooth(-0.02, 0.1, shore))
site = smooth(2.1, 1.35, np.hypot((Xg - RX) / 1.15, (Yg - 0.6) / 0.8))
H = H * (1 - site) + RZ * site
# вершины заданы местом в кадре: (x, высота, глубина, ширина)
peaks = [(2.9, 3.05, 19, 7.0), (0.3, 2.3, 17, 5.0), (5.2, 1.95, 16.5, 4.2), (14.4, 2.85, 21, 7.2), (17.4, 2.2, 18, 5.2), (20.4, 2.6, 20, 6.0), (11.0, 1.55, 23, 6.0), (8.2, 1.3, 23.5, 6.0)]
warp = fbm(Xg / 2.2, Yg / 2.2, 211) - 0.5
M = np.zeros(H.shape)
for xa, za, py, pw in peaks:
    fk = DIST / (DIST + py)
    dd = np.hypot(Xg - CX - (xa - CX) / fk + 1.6 * warp, (Yg - py) * 1.15 + 1.2 * warp) / pw
    M = np.maximum(M, (CAMZ + (za - CAMZ) / fk) * np.clip(1 - dd, 0, 1) ** 1.12)
rg = ridged(Xg / 2.3 + warp, Yg / 2.3, 213, 6)
f1, _, who, ax, ay = carve(Xg / 0.62 + warp, Yg / 0.62, 215)
M = M * (0.62 + 0.72 * rg) + smooth(0.15, 0.8, M) * (0.05 * (who - 0.5) + 0.34 * ax * (who - 0.5) - 0.1 * f1**2)
H = np.maximum(H, H * 0.6 + M)
H += 0.035 * (fbm(Xg / 0.09, Yg / 0.09, 217, 3) - 0.5) * smooth(12, 4, Yg) * (shore > 0)
H -= 0.12 * smooth(6 / GY, 0, gs)[:, None] * (0.6 + 0.8 * fbm(gx / 0.2, gx * 0, 219))[None]  # дёрн свисает на срез
slope = np.hypot(np.gradient(H, axis=1) / np.gradient(Xg, axis=1), np.gradient(H, axis=0) / np.gradient(Yg, axis=0))
n, n2 = fbm(Xg / 0.9, Yg / 0.9, 221), fbm(Xg / 0.12, Yg / 0.12, 223, 3)
moss = tone('#3f4d22', '#77803a', '#b59d55', '#6d5337')
C = mix(mix(moss[0], moss[1], np.clip(n * 1.5 - 0.2 + 0.7 * (n2 - 0.5), 0, 1)), moss[2], smooth(0.52, 0.7, fbm(Xg / 1.7, Yg / 1.7, 225) + 0.25 * (n2 - 0.5)))
C = mix(C, moss[3], 0.8 * smooth(0.62, 0.72, fbm(Xg / 0.5, Yg / 0.5, 227)))
high = smooth(0.25, 0.7, M + 0.4 * (n - 0.5))
C = mix(C, mix(hexrgb('#4b4648'), hexrgb('#93836f'), np.clip(0.75 * who + 0.6 * (n2 - 0.3), 0, 1)), np.maximum(high, smooth(0.75, 1.1, slope) * (Yg > 1)))
C = mix(C, hexrgb('#f4efe4'), smooth(1.45, 1.75, M + 1.1 * (rg - 0.4) + 0.4 * (n - 0.5)) * smooth(1.9, 1.2, slope))
C = mix(C, hexrgb('#a98f66') * (0.7 + 0.6 * n2)[..., None], np.maximum(smooth(0.3, 0.75, site + 0.3 * (n2 - 0.5)), smooth(0.2, 0.03, shore)))
C = mix(C, mix(hexrgb('#a4e0d2'), hexrgb('#2f94a8'), smooth(0, -0.25, shore)), smooth(0.02, -0.02, shore))
hc = H - gaussian_filter(H, 5 * Q)
C = C * (1 - 0.5 * smooth(0, -0.07, hc))[..., None]
C = mix(C, np.clip(C * 1.5 + 0.05, 0, 0.9), 0.5 * smooth(0.01, 0.06, hc))
C = mix(C, hexrgb('#b9c6c9'), 0.16 * smooth(12, 26, Yg))
print('верх гор в кадре', round(float((CAMZ + (H - CAMZ) * DIST / (DIST + Yg)).max()), 2), 'из', SKY)
grid_mesh('земля', np.stack([Xg, Yg, H], -1), C, mat('мох', 0.95, 0, None, Sheen_Weight=0.25))
ids = np.arange(GX * GY).reshape(GY, GX)
F = np.stack([ids[:-1, :-1], ids[:-1, 1:], ids[1:, 1:], ids[1:, :-1]], -1)[(shore < 0.06)[:-1, :-1]].reshape(-1, 4)
use, inv = np.unique(F, return_inverse=True)
Vw = np.stack([Xg, Yg, zw(Yg) + 0.006 * noise(Xg / 0.12, Yg / 0.3, 229)], -1).reshape(-1, 3)[use]
solid('река', Vw, [tuple(f) for f in inv.reshape(-1, 4).tolist()], resin('речная смола', '#8fd6d2', 0.1), True)


def ground(x, y):
    """высота, крутизна, берег и площадка в точке"""
    j = np.clip(((np.clip(y + 0.16, 0, None) / 27) ** (1 / 1.8) * (GY - 1)).round().astype(int), 0, GY - 1)
    i = np.clip(((x + 7.5) / (WS + 15) * (GX - 1)).round().astype(int), 0, GX - 1)
    return H[j, i], slope[j, i], shore[j, i], site[j, i], M[j, i]


# ─── деревья из мастерской: ёршики на проволоке и губка ───
leaf = vary(mat('хвоя', 0.9, 0, None, Sheen_Weight=0.2), 0.35, 0.025)
sponge = vary(mat('губка', 0.95, 0, None, Sheen_Weight=0.2), 0.3, 0.035)


def fir(seed):
    r = np.random.default_rng(seed)
    m, slim, skew = 900, 0.24 + 0.1 * r.random(), 0.05 * r.normal(size=2)
    t = np.sort(r.random(m) ** 1.25)
    an, z = r.random(m) * 2 * np.pi, 0.13 + 0.85 * t
    side = 1 + 0.25 * np.sin(an + seed)  # ёлка всегда чуть кривая
    w = slim * (1 - t) ** 0.8 * (0.62 + 0.5 * r.random(m)) * (0.82 + 0.3 * np.abs(np.sin(z * 19 + seed))) * side + 0.012
    dx, dy = np.cos(an), np.sin(an)
    lx, ly = skew[0] * z**2, skew[1] * z**2
    wide = 0.02 + 0.012 * (1 - t)
    A = np.stack([lx + dx * 0.02 - dy * wide, ly + dy * 0.02 + dx * wide, z + 0.02], 1)
    B = np.stack([lx + dx * 0.02 + dy * wide, ly + dy * 0.02 - dx * wide, z + 0.02], 1)
    T = np.stack([lx + dx * w, ly + dy * w, z - 0.35 * w], 1)
    V = np.stack([A, B, T], 1).reshape(-1, 3)
    a, b = hexrgb('#1c2f1e'), hexrgb(('#5b7a3f', '#6d8348', '#4f7348')[seed % 3])
    col3 = np.stack([np.tile(a, (m, 1)), np.tile(a, (m, 1)), b * (0.7 + 0.6 * r.random((m, 1)))], 1).reshape(-1, 3)
    k = 8  # ствол
    ring = np.array([[0.014 * np.cos(q), 0.014 * np.sin(q), 0] for q in np.arange(k) / k * 2 * np.pi])
    V = np.concatenate([V, ring - (0, 0, 0.05), [[skew[0], skew[1], 1.02]]])
    F = [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(m)] + [(3 * m + i, 3 * m + (i + 1) % k, 3 * m + k) for i in range(k)]
    return mesh(f'ёршик {seed}', V, F, np.concatenate([col3, np.tile(hexrgb('#5a4330'), (k + 1, 1))]), leaf)


def foam(seed, colors, trunk=True):
    r = np.random.default_rng(seed)
    Vs, Fs, Cs, k = [], [], [], 0
    for i in range(13 if trunk else 5):
        V, F = ico(3, seed * 9 + i, 0.42, 5)
        V = V * (0.88 + 0.3 * r.random(len(V)))[:, None]
        an, z = r.random() * 6.28, r.random()
        c = np.array([np.cos(an) * 0.26 * (1.1 - z), np.sin(an) * 0.26 * (1.1 - z), (0.36 + 0.5 * z) if trunk else 0.12 + 0.1 * z])
        P = c + V * (0.13 + 0.07 * r.random()) * np.array([1, 1, 0.85])
        shade = np.clip(0.5 + 0.9 * (np.linalg.norm(V, axis=1) - 1) + 0.35 * V[:, 2], 0, 1)
        Vs, Fs, Cs, k = Vs + [P], Fs + [np.array(F) + k], Cs + [mix(hexrgb(colors[0]), hexrgb(colors[1]), shade)], k + len(V)
    o = mesh(f'губка {seed}', np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Cs), sponge)
    if trunk:
        t = tube([(0, 0, -0.05), (0.01, 0, 0.2), (-0.01, 0.01, 0.5)], [0.03, 0.022, 0.012], sponge, 7)
        a = t.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.tile([*hexrgb('#5a4330'), 1], len(t.data.vertices)).astype(np.float32))
        o = join([o, t], o.name)
    return o


firs = [fir(i) for i in range(7)]
leafy = [foam(20, ('#3c4a20', '#8b9444')), foam(21, ('#574a22', '#b8953f')), foam(22, ('#4a351e', '#a5642f')), foam(23, ('#33451f', '#73853c'))]
bush = [foam(30, ('#36441f', '#7d8a3f'), False), foam(31, ('#5a4a20', '#b7913f'), False)]
for o in firs + leafy + bush:
    o.location = (0, 0, -60)
taken = np.empty((0, 3))


def plant(kinds, count, size, gap, dens, ymax, power):
    global taken
    n = 0
    for _ in range(count * 60):
        if n >= count:
            break
        y = 0.32 + (ymax - 0.32) * rng.random() ** power
        half = (WS / 2 + 0.6) * (DIST + y) / DIST
        x = CX + (rng.random() * 2 - 1) * half
        h, sl, sh, st, mt = (float(v) for v in ground(np.array(x), np.array(y)))
        d = float(fbm(np.array([x / 3.1]), np.array([y / 2.6]), 231)[0])
        s = size * (0.62 + 0.75 * rng.random() ** 1.4)
        if not dens(d) or sl > 1.0 or sh < 0.12 or st > 0.12 or mt > 0.75 or (len(taken) and (np.hypot(taken[:, 0] - x, taken[:, 1] - y) < gap * s + taken[:, 2]).any()):
            continue
        yy = np.linspace(y, y + 3.8, 9)  # не заслоняем реку и озеро
        if (y < 9 and np.min(np.abs(xc(yy) - x)) < 0.55) or (y < 2.4 and abs(x - xc(1.3)) < 2.2):
            continue
        o = bpy.data.objects.new('дерево', kinds[int(rng.random() * len(kinds))].data)
        o.location, o.scale, o.rotation_euler = (x, y, h - 0.01), (s * (0.9 + 0.3 * rng.random()),) * 2 + (s,), (0.05 * rng.normal(), 0.05 * rng.normal(), rng.random() * 6.28)
        bpy.context.collection.objects.link(o)
        taken = np.concatenate([taken, [[x, y, gap * s * 0.5]]])
        n += 1


plant(firs, 300, 0.95, 0.2, lambda d: d > 0.53, 14, 1.2)
plant(leafy, 85, 0.72, 0.3, lambda d: 0.4 < d < 0.53, 9, 1.5)
plant(bush, 150, 0.34, 0.2, lambda d: d > 0.36, 5, 1.6)

# трава щёткой, подушки мха и крошка: гуще всего на самой кромке
r = np.random.default_rng(77)
blades = np.array([[(np.cos(a) * 0.012, np.sin(a) * 0.012, 0), (-np.cos(a) * 0.012, -np.sin(a) * 0.012, 0), (np.sin(a * 2.3) * 0.05, np.cos(a * 1.7) * 0.05, 0.08 + 0.05 * np.sin(a * 5))] for a in np.arange(9) * 0.7]).reshape(-1, 3)
cov = lambda n, far, pw: (r.random(n) * (WS + 1) - 0.5, -0.2 + far * r.random(n) ** pw)
for name, V, F, n, far, pw, size, tones, m, up in (
    ('трава', blades, np.arange(27).reshape(-1, 3), 5200, 3.2, 1.7, (0.5, 1.15), ('#6b7532', '#c4ab62'), mat('флок', 0.95, 0, None), True),
    ('мох', *ico(2, 3, 0.5, 3), 4200, 0.9, 2.6, (0.016, 0.06), ('#3f4c1e', '#a39b4c'), mat('мох подушкой', 0.98, 0, None, Sheen_Weight=0.4), True),
    ('крошка', *ico(1, 6, 0.6, 2), 520, 2.4, 1.9, (0.012, 0.045), ('#7c6f63', '#cfc2ac'), mat('камешки', 0.85, 0, None), False)):
    x, y = cov(n, far, pw)
    h, _, sh, st, _ = ground(x, y)
    ok = (sh > (0.3 if name == 'трава' else 0.05)) & ((name == 'крошка') | (y < 0) | (np.abs(x - xc(1.3)) > 2.2)) & ((st < 0.35) | (name == 'крошка'))
    x, y, h = x[ok], y[ok], h[ok]
    s = size[0] + (size[1] - size[0]) * r.random((len(x), 1)) ** 1.6
    scatter(name, V, F, np.stack([x, y, h], 1), s * np.array([1, 1, 0.75 if name == 'мох' else 1]), mix(hexrgb(tones[0]), hexrgb(tones[1]), r.random(len(x))), m, r, up, name == 'мох')

# ─── вышка: травлёная латунь под эмалью ───
red, cream, grey, wood = mat('эмаль', 0.38, 0, RED, Coat_Weight=0.4), mat('сливочный', 0.5, 0, CREAM), mat('серый', 0.55, 0.1, '#7f8a8c'), mat('доски', 0.8, 0, '#8a6540')
at3 = lambda x, y, z: (RX + x, RY + y, RZ + z)
bar = lambda a, b, w, m, k=4: beam(at3(*a), at3(*b), w, m, k)
box3 = lambda c, s, m, turn=0.0: block(at3(*c), s, m, turn)
for i in range(9):
    box3((-0.6 + i * 0.15, 0, 0.015), (0.13, 1.0, 0.04), wood)
FL, TOP = 0.4, 2.42
for i in (-1, 1):
    for j in (-1, 1):
        bar((i * 0.44, j * 0.36, 0.02), (i * 0.44, j * 0.36, FL), 0.034, red)
        bar((i * 0.3, j * 0.25, FL), (i * 0.075, j * 0.065, TOP), 0.03, red)
    bar((-0.44, i * 0.36, 0.05), (-0.16, i * 0.36, FL), 0.016, red)
    bar((0.44, i * 0.36, 0.05), (0.16, i * 0.36, FL), 0.016, red)
box3((0, 0, FL), (1.02, 0.86, 0.05), grey)
for a, b in (((-0.5, -0.42), (0.5, -0.42)), ((-0.5, 0.42), (0.5, 0.42)), ((0.5, -0.42), (0.5, 0.42)), ((-0.5, -0.42), (-0.5, 0.42))):
    for z in (0.09, 0.16):
        bar((*a, FL + z), (*b, FL + z), 0.007, cream)
    for t in np.linspace(0, 1, 6):
        x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
        bar((x, y, FL), (x, y, FL + 0.16), 0.007, cream)
BAYS, wid = 8, lambda t: (0.3 - 0.225 * t, 0.25 - 0.185 * t)
for i in range(BAYS):
    t0, t1 = (i / BAYS) ** 0.92, ((i + 1) / BAYS) ** 0.92
    (a0, b0), (a1, b1), z0, z1 = wid(t0), wid(t1), FL + (TOP - FL) * t0, FL + (TOP - FL) * t1
    for s in (-1, 1):
        paint2 = cream if i in (3, 7) else red
        bar((-a0, s * b0, z0), (a1, s * b1, z1), 0.013, paint2)
        bar((a0, s * b0, z0), (-a1, s * b1, z1), 0.013, paint2)
        bar((s * a0, -b0, z0), (s * a1, b1, z1), 0.011, paint2)
        bar((-a1, s * b1, z1), (a1, s * b1, z1), 0.014, paint2)
        bar((s * a1, -b1, z1), (s * a1, b1, z1), 0.014, paint2)
box3((0, 0, TOP + 0.02), (0.3, 0.26, 0.045), cream)
for y in (-0.05, 0.05):
    tube([at3(0, y - 0.018, TOP + 0.11), at3(0, y + 0.018, TOP + 0.11)], 0.075, dark, 18)
bar((0.1, 0, TOP), (0.1, 0, TOP + 0.34), 0.008, cream)
solid('флажок', [at3(0.1, 0, TOP + 0.34), at3(0.1, 0, TOP + 0.22), at3(0.3, 0.03, TOP + 0.27)], [(0, 1, 2)], red)
box3((-0.24, 0, 1.62), (0.34, 0.34, 0.025), cream)  # балкон верхового
for z in (1.69, 1.75):
    bar((-0.41, -0.17, z), (-0.41, 0.17, z), 0.007, cream)
    bar((-0.41, -0.17, z), (-0.12, -0.17, z), 0.007, cream)
for x in (-0.03, 0.0, 0.03):
    bar((x, 0, 1.3), (x, 0, TOP + 0.05), 0.0045, dark)
box3((0, 0, 1.28), (0.13, 0.09, 0.15), mat('жёлтая эмаль', 0.4, 0, '#e0a22c'))
box3((0, 0, 1.12), (0.09, 0.08, 0.14), grey)
tube([at3(0, 0, FL), at3(0, 0, 1.06)], 0.024, steel, 12)
box3((-0.68, 0.05, 0.42), (0.4, 0.46, 0.36), cream)  # будка с тёплым окном
box3((-0.68, 0.05, 0.62), (0.47, 0.53, 0.035), red)
box3((-0.68, 0.05, 0.12), (0.34, 0.38, 0.24), grey)
glass = paint('окно', 0.2, 0, '#ffd48a', '#ffc070', 1.6)
box3((-0.75, -0.185, 0.47), (0.1, 0.012, 0.12), glass)
box3((-0.6, -0.185, 0.47), (0.1, 0.012, 0.12), glass)
for i in range(7):  # лестница
    box3((0.55 + i * 0.05, -0.25, FL - 0.03 - i * 0.055), (0.06, 0.16, 0.012), cream)
bar((0.5, -0.33, FL + 0.14), (0.88, -0.33, 0.14), 0.007, cream)
box3((1.2, 0.18, 0.17), (0.62, 0.36, 0.26), red)  # ёмкости и насос
for i in range(5):
    box3((0.96 + i * 0.12, -0.01, 0.17), (0.02, 0.03, 0.26), red)
tube([at3(1.0, -0.2, 0.13), at3(1.03, -0.2, 0.13), at3(1.4, -0.2, 0.13), at3(1.43, -0.2, 0.13)], [0.07, 0.1, 0.1, 0.07], cream, 20)
tube([at3(1.36, 0.2, 0.28), at3(1.36, 0.2, 0.5)], 0.02, dark, 10)
for row, k in ((0, 6), (1, 5), (2, 4)):  # штабель труб
    for i in range(k):
        y = -0.25 + (i + row / 2) * 0.062
        tube([at3(-1.68, y, 0.07 + row * 0.052), at3(-1.02, y, 0.07 + row * 0.052)], 0.029, steel, 12)
for x in (-1.55, -1.15):
    box3((x, -0.08, 0.02), (0.05, 0.5, 0.05), wood)
for x, y, t in ((1.72, -0.12, 0.3), (1.66, 0.12, 0.1), (-1.92, 0.05, 0.5)):
    box3((x, y, 0.07), (0.15, 0.14, 0.13), wood, t)
for x, y, z, c in ((0.66, -0.42, 0, '#e07b2e'), (-0.98, -0.42, 0, '#3e6a86'), (0.24, -0.34, FL + 0.03, '#e07b2e')):  # фигурки
    tube([at3(x, y, z + 0.01), at3(x, y, z + 0.08), at3(x, y, z + 0.14), at3(x, y, z + 0.155)], [0.022, 0.024, 0.03, 0.014], mat('куртка', 0.7, 0, c), 10)
    V, F = ico(2, 1)
    solid('каска', V * 0.022 + np.array(at3(x, y, z + 0.177)), F, cream, True)
# превентор: соединяет вышку с трубой на срезе
hx, hy = P[0, 0], P[0, 1] + 0.02
zs = np.array([-0.08, -0.02, -0.02, 0.02, 0.02, 0.12, 0.12, 0.15, 0.15, 0.25, 0.25, 0.28, 0.28, 0.42]) + RZ
tube([(hx, hy, z + 1e-4 * i) for i, z in enumerate(zs)], [0.12, 0.12, 0.17, 0.17, 0.11, 0.11, 0.155, 0.155, 0.12, 0.12, 0.15, 0.15, 0.05, 0.05], brass, 24)

# ─── подставка: орех и латунный кант ───
wx, wt = np.meshgrid(np.linspace(-1, WS + 1, 900), np.linspace(0, 1, 60))
grain = noise(wx / 1.6 + 2 * noise(wx / 3, wt * 3, 241), wt * 26 + 3 * noise(wx / 2.2, wt * 2, 243), 245)
wc = mix(hexrgb('#3a2114'), hexrgb('#7d4c2b'), np.clip(grain * 1.2 - 0.1, 0, 1)) * (0.85 + 0.3 * noise(wx / 0.5, wt * 90, 247))[..., None]
walnut, floor_z = mat('орех', 0.35, 0, None, Coat_Weight=0.5), -BOTTOM / U
grid_mesh('полка', np.stack([wx, 0.4 - 1.2 * wt, wx * 0 + floor_z], -1)[::-1], wc[::-1], walnut)
grid_mesh('торец', np.stack([wx, wx * 0 - 0.8, floor_z - 0.9 * wt], -1), wc, walnut)
block((CX, -0.8, floor_z - 0.035), (WS + 2, 0.04, 0.05), brass)

# ─── задник: небо, написанное кистью ───
BW, BH, BY = 1640, 410, 30.0
bx2, bz = np.meshgrid(np.linspace(CX - 20.5, CX + 20.5, BW), np.linspace(-1.5, 8.75, BH))
stroke = fbm(bx2 / 1.6, bz / 0.35, 251) - 0.5
v = np.clip((bz + 0.7 * stroke) / 4.6, 0, 1)
sky = mix(mix(hexrgb('#f6dfb8'), hexrgb('#b9d3d2'), smooth(0.05, 0.5, v)), hexrgb('#5f97b0'), smooth(0.4, 1.05, v))
r = np.random.default_rng(9)
for cxx, czz, wide, tall in ((-3.5, 2.7, 4.2, 1.0), (9.2, 1.75, 2.6, 0.55), (13.2, 3.05, 4.6, 1.15), (21.5, 2.2, 3.6, 0.8), (27.5, 3.3, 4.0, 1.0), (4.6, 3.6, 2.4, 0.45)):
    hgt = np.zeros(bz.shape)
    jx, jz = bx2 + 0.35 * (fbm(bx2 / 0.5, bz / 0.5, 253) - 0.5), bz + 0.35 * (fbm(bx2 / 0.5, bz / 0.5, 255) - 0.5)
    for _ in range(26):
        u = r.random() * 2 - 1
        R = tall * (0.3 + 0.45 * r.random()) * (1 - 0.6 * abs(u))
        hgt = np.maximum(hgt, np.sqrt(np.clip(R**2 - (jx - cxx - u * wide / 2) ** 2 - ((jz - czz - R * 0.5 - (1 - abs(u)) * tall * 0.5 * r.random())) ** 2, 0, None)))
    hgt *= smooth(czz - 0.12, czz + 0.12, jz)
    gz, gxx = np.gradient(gaussian_filter(hgt, 2))
    lit = np.clip(0.55 + 9 * (gxx * 0.75 - gz * 0.8) + 0.35 * (jz - czz) / tall, 0, 1)
    sky = mix(sky, mix(hexrgb('#a9b4bd'), hexrgb('#fff3dc'), lit), 0.94 * smooth(0.0, 0.16, hgt))
for lvl, amp, c, seed in ((1.0, 1.7, '#a9bfc4', 261), (0.45, 1.5, '#8fa9ae', 263)):  # дальние хребты
    line = lvl + amp * (ridged(bx2 / 5.5, bx2 * 0 + 0.5, seed, 5) - 0.35)
    sky = mix(sky, mix(hexrgb(c), hexrgb('#e3dcc8'), smooth(line, line - 1.6, bz)), smooth(0.03, -0.03, bz - line))
sky = sky * (1 + 0.1 * stroke + 0.05 * (noise(bx2 / 0.5, bz / 0.06, 257) - 0.5))[..., None]
img = bpy.data.images.new('задник', BW, BH, float_buffer=True)
img.pixels.foreach_set(np.concatenate([sky, np.ones(bz.shape + (1,))], -1).reshape(-1).astype(np.float32))
bm = bpy.data.materials.new('холст')
bm.use_nodes = True
t = bm.node_tree
tex, em = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeEmission')
tex.image, em.inputs[1].default_value = img, 1.35
t.links.new(tex.outputs[0], em.inputs[0])
t.links.new(em.outputs[0], next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
o = solid('задник', [(CX - 20.5, BY, -1.5), (CX + 20.5, BY, -1.5), (CX + 20.5, BY, 8.75), (CX - 20.5, BY, 8.75)], [(0, 1, 2, 3)], bm)
uv = o.data.uv_layers.new(name='UV')
for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
    uv.data[i].uv = c
o.visible_shadow = o.visible_diffuse = False


# ─── студийный свет и камера ───
def lamp(kind, color, power, loc, aim=None, rot=None, **more):
    l = bpy.data.lights.new('свет', kind)
    l.color, l.energy = hexrgb(color), power
    for k, val in more.items():
        setattr(l, k, val)
    o = bpy.data.objects.new('свет', l)
    o.location = loc
    o.rotation_euler = rot or ((Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler() if aim else (0, 0, 0))
    bpy.context.collection.objects.link(o)


lamp('SUN', '#ffe2bb', 2.9, (0, 0, 0), rot=(np.radians(50), 0, np.radians(-54)), angle=0.22)  # большой мягкий ключ слева
lamp('SUN', '#ffd2a0', 1.1, (0, 0, 0), rot=(np.radians(58), 0, np.radians(150)), angle=0.5)  # контровой по кронам
lamp('AREA', '#ffe9cc', 3000, (-9, -13, 12), aim=(CX - 1, 0, -3), size=8)  # пятно света: углы чуть темнее
lamp('POINT', '#ffb060', 14, tuple(end + np.array([0.15, -0.75, 0.25])), shadow_soft_size=0.15)
w = bpy.data.worlds.new('студия')
bpy.context.scene.world = w
w.use_nodes = True
bg = w.node_tree.nodes['Background']
t = w.node_tree
tc, sep, mr, ramp = (t.nodes.new(k) for k in ('ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeMapRange', 'ShaderNodeValToRGB'))
mr.inputs[1].default_value, bg.inputs[1].default_value = -1.0, 0.62
for s, d in ((tc.outputs['Generated'], sep.inputs[0]), (sep.outputs['X'], mr.inputs[0]), (mr.outputs[0], ramp.inputs[0]), (ramp.outputs[0], bg.inputs[0])):
    t.links.new(s, d)
ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (1.35, 1.25, 1.1, 1), (0.22, 0.32, 0.5, 1)

cam = bpy.data.cameras.new('камера')
cam.sensor_width, cam.lens, cam.clip_end = 36, 70, 500
co = bpy.data.objects.new('камера', cam)
co.location, co.rotation_euler = (CX, -DIST, CAMZ), (np.pi / 2, 0, 0)
cam.shift_y = (SKY - HS / 2 - CAMZ) / WS  # взгляд прямо, без наклона
cam.dof.use_dof, cam.dof.focus_distance, cam.dof.aperture_fstop = True, DIST, 0.27  # резок срез и вышка, горы мягче
bpy.context.collection.objects.link(co)
bpy.context.scene.camera = co
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.context.scene.view_settings.view_transform = 'AgX'
bpy.context.scene.view_settings.look = 'AgX - Medium High Contrast'
render(OUT, WIDTH, WIDTH * 9 // 16, SAMPLES)
print('Готово', OUT)
