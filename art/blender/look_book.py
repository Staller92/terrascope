"""Направление вида «книжная иллюстрация»: гуашь и бумага, пейзаж листами-силуэтами.
  npm run world -- copper 12        сначала карта
  python3 art/blender/look_book.py day art/out/look-book.png 960 24
Света в сцене нет. Каждый лист рисуется здесь же (фигуры в PIL, краска в numpy), кладётся на свою плоскость
с Emission, Blender складывает листы по глубине. Готовый кадр получает бумажное зерно."""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import CubicSpline
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from kit import cells, fbm, noise, smooth

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
STYLE, OUT = args[0] if args else 'day', os.path.abspath(args[1] if len(args) > 1 else 'art/out/look-book.png')
WIDTH, SAMPLES = int(args[2]) if len(args) > 2 else 960, int(args[3]) if len(args) > 3 else 24
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W = json.load(open(os.path.join(ROOT, 'art/out/world.json')))
HEIGHT = WIDTH * 9 // 16

target = next(b for b in W['bodies'] if b['target'])
SPAN, SKY = 2050.0, 398.0  # метров в кадре по ширине и метров неба над нулём
X0 = float(np.clip(target['x'] - SPAN * 0.42, 0, W['W'] - SPAN))
X1 = X0 + SPAN
TW, TH = WIDTH * 2, HEIGHT * 2
PX = TW / SPAN  # точек холста в метре
J, I = np.mgrid[0:TH, 0:TW].astype(np.float32)
X, Z = X0 + (I + 0.5) / PX, (J + 0.5) / PX - SKY  # Z вниз, как в правилах игры
rng = np.random.default_rng(W['seed'])
nodes = np.array(W['xs'], float)
RIG = W['route'][0][0]
ground = lambda q: np.interp(q, nodes, W['layers'][0])


# ─── инструменты художника ───
def ink(c):
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255 if isinstance(c, str) else np.asarray(c, float)


def tone(a, b, t):
    return ink(a) * (1 - t) + ink(b) * t


def mixc(a, b, t):
    t = np.asarray(t, np.float32)[..., None]
    return a * (1 - t) + ink(b).astype(np.float32) * t


def ribbon(pts, w, off=0.0):
    """полоса вдоль линии: ширина может меняться, off сдвигает вбок"""
    p = np.asarray(pts, float)
    t = np.gradient(p, axis=0)
    t /= np.hypot(t[:, 0], t[:, 1])[:, None] + 1e-9
    n, w = np.stack([-t[:, 1], t[:, 0]], 1), np.broadcast_to(w, len(p))[:, None] / 2
    return np.concatenate([p + n * (off + w), (p + n * (off - w))[::-1]])


def turn(pts, x, z, rot=0.0, k=1.0):
    p = np.asarray(pts, float) * k
    c, s = np.cos(rot), np.sin(rot)
    return np.stack([x + p[:, 0] * c - p[:, 1] * s, z + p[:, 0] * s + p[:, 1] * c], 1)


def ring(r=1.0, n=28, a0=0.0, a1=2 * np.pi):
    a = np.linspace(a0, a1, n)
    return np.stack([np.cos(a) * r, np.sin(a) * r], 1)


class Sheet:
    """прозрачный лист, рисуем в метрах"""
    def __init__(s):
        s.im = Image.new('RGBA', (TW * 2, TH * 2))
        s.d = ImageDraw.Draw(s.im)

    def poly(s, pts, c):
        q = (np.asarray(pts, float) - (X0, -SKY)) * PX * 2
        s.d.polygon([tuple(v) for v in q], fill=(*(int(round(255 * min(1, max(0, v)))) for v in ink(c)), 255))

    def line(s, pts, w, c, off=0.0):
        s.poly(ribbon(pts, w, off), c)

    def dot(s, x, z, r, c, rz=None, rot=0.0):
        s.poly(turn(ring() * (r, rz or r), x, z, rot), c)


def gouache(rgb, k=1.0, seed=0):
    """мазки и разводы: цвет гуляет, но форма остаётся крупной"""
    wash = fbm(X / 170, Z / 120, 201 + seed, 3)
    brush = fbm((X + 0.3 * Z) / 120 + 0.6 * wash, (Z - 0.07 * X) / 11 + 5 * wash, 211 + seed, 2)
    warm = fbm(X / 260, Z / 200, 221 + seed, 2) - 0.5
    rgb = rgb * (1 + k * (0.26 * (wash - 0.5) + 0.1 * (brush - 0.5)))[..., None]
    return (rgb + k * 0.11 * warm[..., None] * np.array([1, 0.25, -0.9])).astype(np.float32)


def lay(sheet, seed=0, wob=1.5, k=1.0, blur=0):
    """лист в краску: край чуть дрожит, как от руки, у кромки краска гуще"""
    a = np.asarray(sheet.im.reduce(2), np.float32) / 255
    a = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], -1)
    dx, dy = ((noise(X / 13, Z / 13, 231 + seed + i) - 0.5) * wob * 1.6 * PX + (noise(X / 45, Z / 45, 241 + seed + i) - 0.5) * wob * 3 * PX for i in (0, 3))
    a = np.stack([map_coordinates(a[..., i], [J + dy, I + dx], order=1, mode='nearest') for i in range(4)], -1)
    al = a[..., 3]
    near = distance_transform_edt(al < 0.6, return_distances=False, return_indices=True)
    rgb = (a[..., :3] / np.maximum(al, 1e-3)[..., None])[near[0], near[1]].astype(np.float32)
    if blur:
        return rgb, gaussian_filter(al, blur * PX)
    return gouache(rgb, k, seed), al


def over(dst, top, alpha=1.0):
    a = (top[1] * alpha)[..., None].astype(np.float32)
    return dst * (1 - a) + top[0] * a


# ─── деревья: каждое своё ───
def spruce(s, x, h, H, dark, light):
    n, w, z = int(rng.integers(3, 6)), H * rng.uniform(0.2, 0.29), -h
    s.poly([(x - H * 0.03, z + 1), (x + H * 0.03, z + 1), (x + H * 0.02, z - H * 0.3), (x - H * 0.02, z - H * 0.3)], '#5b3b38')
    lean = rng.uniform(-0.04, 0.04) * H
    for i in range(n):
        a, b = i / n, min(1, (i + 1.75) / n)
        z0, z1, q = z - H * (0.12 + 0.88 * a), z - H * (0.12 + 0.88 * b), w * (1 - a) ** 0.85 * rng.uniform(0.88, 1.12)
        cx = x + lean * a
        s.poly([(cx - q, z0), (cx - q * 0.45, z0 - H * 0.02), (cx, z0 + H * 0.025), (cx + q * 0.5, z0 - H * 0.02), (cx + q, z0), (cx + lean / n, z1)], dark)
        s.poly([(cx + q * 0.12, z0 + H * 0.01), (cx + q * 0.5, z0 - H * 0.02), (cx + q, z0), (cx + lean / n, z1)], light)


def leafy(s, x, h, H, dark, light):
    z, w = -h, H * rng.uniform(0.26, 0.42)
    s.line([(x, z + 1), (x + H * 0.02, z - H * 0.3), (x, z - H * 0.62)], [H * 0.09, H * 0.06, H * 0.03], '#5b3b38')
    lobes = [(rng.uniform(-0.55, 0.55) * w, rng.uniform(0.42, 0.72) * H, rng.uniform(0.5, 0.72) * w) for _ in range(4)] + [(0, 0.74 * H, 0.62 * w)]
    for a, b, r in lobes:
        s.dot(x + a, z - b, r, dark)
    for a, b, r in lobes:
        s.dot(x + a + r * 0.2, z - b - r * 0.2, r * 0.68, light)


def tall(s, x, h, H, dark, light):
    z = -h
    s.line([(x, z + 1), (x, z - H * 0.3)], H * 0.05, '#f3ead8')
    leaf = np.array([(0, -1), (0.1, -0.72), (0.16, -0.42), (0.13, -0.2), (0, -0.14), (-0.13, -0.2), (-0.16, -0.42), (-0.1, -0.72)])
    s.poly(turn(leaf, x, z, 0, H), dark)
    s.poly(turn(leaf[:5] * (0.95, 1), x + H * 0.015, z, 0, H), light)


def wood(s, hill, count, size, dark, light, drop, seed, mix=(0.7, 0.2, 0.1), skip=lambda q: False, need=0.47, under=None):
    """роща: густо в одних местах, пусто в других"""
    trees = []
    for _ in range(count * 40):
        q = rng.uniform(X0 - 40, X1 + 40)
        if len(trees) >= count or skip(q) or noise(np.array([q / 120]), np.array([0.5]), seed)[0] < need:
            continue
        trees.append((q, float(hill(q)) - drop * rng.random() ** 1.5, size * rng.uniform(0.55, 1.2)))
    for q, h, H in trees if under else ():  # солнце справа, тень мягко ложится влево
        s.dot(q - H * 0.24, -h - 0.5, H * 0.4, under, H * 0.06)
    for q, h, H in sorted(trees, key=lambda t: -t[1]):
        t = rng.random() * 0.5
        kind = (spruce, leafy, tall)[int(np.searchsorted(np.cumsum(mix), rng.random() * 0.999))]
        a, b = tone(dark, light, t * 0.5), tone(light, dark, t * 0.6)
        if kind is not spruce:
            a, b, H = tone(a, '#7d9a3a', 0.35), tone(b, '#c9c44e', 0.45), H * 0.8
        kind(s, q, h, H, a, b)


# ─── небо ───
h = -Z
sky = mixc(mixc(np.broadcast_to(ink('#fbe6b6'), (*X.shape, 3)), '#b7e0d8', smooth(95, 235, h + 14 * (noise(X / 260, Z / 30, 5) - 0.5))), '#58aecd', smooth(190, 420, h + 40 * (fbm(X / 330, Z / 60, 6, 3) - 0.5)))
SUN = (2585.0, 232.0)
sd = np.hypot(X - SUN[0], h - SUN[1]) + 5 * (noise(X / 25, Z / 25, 8) - 0.5)
for r, a in ((150, 0.22), (100, 0.35), (64, 0.45)):
    sky = mixc(sky, '#ffeeb0', a * smooth(r + 5, r - 5, sd))
sky = mixc(sky, '#fff9df', smooth(38.5, 36.5, sd))
sky = gouache(sky, 0.6, 40)


def cloud(x, h, w, seed):
    """кучевое облако: круглые клубы сверху, ровное дно, тень прохладная"""
    global sky
    r = np.random.default_rng(seed)
    at_ = np.array([-0.4, -0.2, 0.04, 0.25, 0.42]) + r.uniform(-0.04, 0.04, 5)
    size = np.array([0.1, 0.165, 0.215, 0.15, 0.085]) * r.uniform(0.85, 1.15, 5)
    if seed % 2:
        at_ = -at_
    low, top = Sheet(), Sheet()
    for a, q in zip(at_, size):
        low.dot(x + w * a, -h - w * q * 0.55, w * q, '#a4cbdb')
        top.dot(x + w * a + w * q * 0.16, -h - w * q * 0.78, w * q * 0.86, '#fffaf0')
    low.poly(turn(ring() * (0.47, 0.05), x, -h, 0, w), '#a4cbdb')
    flat_ = smooth(-w * 0.055, -w * 0.045, -Z - h + 3 * (noise(X / 30, X * 0, seed) - 0.5))
    body, lit = lay(low, seed, 0.9), lay(top, seed + 1, 1.2)
    sky = over(sky, (body[0], body[1] * flat_), 0.95)
    sky = over(sky, (lit[0], lit[1] * body[1] * flat_))


for c in ((1545, 322, 205, 3), (2170, 318, 290, 11), (2905, 296, 215, 7), (1985, 212, 120, 19), (2470, 176, 150, 23)):
    cloud(*c)
birds = Sheet()
for bx, bh, bw in ((2375, 262, 15), (2402, 276, 12), (2428, 258, 10), (1895, 268, 11)):
    birds.line([(bx - bw, -bh - bw * 0.25), (bx - bw * 0.45, -bh - bw * 0.45), (bx, -bh), (bx + bw * 0.5, -bh - bw * 0.5), (bx + bw, -bh - bw * 0.15)], [0.8, 3, 2.6, 3, 0.8], '#3d5a7a')
sky = over(sky, lay(birds, 5, 0.6))


# ─── горы ───
def mountain(s, x, h, wl, wr, lit, shade, seed, snow=5):
    r = np.random.default_rng(seed)
    t = np.linspace(0, 1, 13)
    prof = lambda w: np.stack([x + w * (t + 0.02 * r.uniform(-1, 1, 13) * (t > 0)), -(h * (1 - t) ** 1.18 + h * 0.028 * r.uniform(-1, 1, 13) * (t > 0) * (t < 1))], 1)
    L, Rr = prof(-wl), prof(wr)
    ridge = np.stack([x - wl * 0.1 * t + wl * 0.075 * t * np.where(np.arange(13) % 2, 1, -1) * r.uniform(0.5, 1, 13), -h * (1 - t) ** 1.05], 1)
    s.poly([*L[::-1], *Rr], lit)
    s.poly([*L[::-1], *ridge], shade)
    for j in (3, 6, 9):  # отроги: на свету тень, в тени свет
        p, q = ridge[j], wr * r.uniform(0.1, 0.17)
        s.poly([p, p + (q * 1.25, h * 0.2), p + (q * 1.9, h * 0.42), p + (q * 0.6, h * 0.3)], tone(lit, shade, 0.5))
        p = ridge[j - 1] - (wl * 0.12, -h * 0.1)
        s.poly([p, p + (-wl * 0.05, h * 0.26), p + (-wl * 0.17, h * 0.34)], tone(shade, lit, 0.4))
    if snow:
        def teeth(a, b, n):
            q = a + (b - a) * np.sort(np.r_[0, 1, r.uniform(0.06, 0.94, n - 2)])[:, None]
            q[1:-1, 1] += h * np.where(np.arange(n - 2) % 2, r.uniform(-0.09, 0.0, n - 2), r.uniform(0.02, 0.17, n - 2))
            return q
        s.poly([*Rr[:snow], *teeth(Rr[snow], ridge[snow], 7), *ridge[:snow][::-1]], '#fffaf0')
        s.poly([*L[:snow], *teeth(L[snow], ridge[snow], 6), *ridge[:snow][::-1]], '#bcd9e6')


far = Sheet()
for m in ((1640, 150, 170, 190, 1), (1835, 182, 200, 190, 2), (2420, 158, 230, 210, 3), (2700, 128, 210, 220, 4), (2960, 165, 230, 230, 5)):
    mountain(far, *m[:4], '#c3dfdc', '#a5cdd4', 300 + m[4], 0)
for m in ((2235, 208, 210, 240, 7), (2055, 268, 225, 250, 6)):
    mountain(far, *m[:4], '#93c1cb', '#6ba2bb', 300 + m[4])
for m in ((1070, 238, 200, 210, 8), (1425, 226, 190, 200, 9), (1245, 330, 260, 270, 10)):
    mountain(far, *m[:4], '#7db3c1', '#4a86a6', 300 + m[4])
rgb, al_far = lay(far, 50, 2.2, 0.8)
far_rgb = mixc(rgb, '#f6ecc9', 0.75 * smooth(150, 40, h + 24 * (noise(X / 160, Z / 30, 12) - 0.5)))

# ─── холмы, озеро, река ───
wave = lambda q, a, b, seed: np.sin(np.asarray(q) / a + b) + 0.8 * (noise(np.asarray(q, float) / a * 0.9, np.zeros(np.shape(q)), seed) * 2 - 1)
hillA = lambda q: 104 + 15 * wave(q, 150, 0.4, 61) + 26 * smooth(1750, 1050, q) - 26 * smooth(2300, 2900, q)
hillB = lambda q: 72 + 12 * wave(q, 190, 2.4, 62) + 14 * smooth(1700, 1050, q) - 10 * smooth(2350, 2800, q)
hillC = lambda q: 14 + (28 + 9 * wave(q, 130, 4.1, 63)) * smooth(2460, 2130, q) + 20 * smooth(2900, 3120, q)
line = np.linspace(X0 - 60, X1 + 60, 260)
crest = lambda f, low=-60: [*np.stack([line, -f(line)], 1), (X1 + 60, -low), (X0 - 60, -low)]

A = Sheet()
wood(A, hillA, 150, 25, '#5f9c95', '#7db5a5', 4, 71, (1, 0, 0), need=0.38)
A.poly(crest(hillA), '#8cc3ab')
wood(A, lambda q: hillA(q) - 9, 60, 25, '#5f9c95', '#7db5a5', 14, 72, (0.9, 0.1, 0), need=0.5)
rgb, al_a = lay(A, 60, 1.6)
a_rgb = mixc(rgb, '#e3ecc4', 0.55 * smooth(0, 55, hillA(X) - h))

B = Sheet()
wood(B, hillB, 60, 38, '#3b8470', '#63a97c', 3, 73, (0.8, 0.15, 0.05), need=0.5)
B.poly(crest(hillB), '#7dbd72')
for i in range(5):  # тропинки-мазки по склону
    q = np.linspace(0, 1, 14)
    a = X0 + 120 + i * 430
    B.line(np.stack([a + 260 * q, -(hillB(a + 260 * q) - 6 - 16 * q)], 1), 5 * np.sin(np.pi * q), '#a6d27c')
wood(B, lambda q: hillB(q) - 8, 46, 40, '#3b8470', '#63a97c', 18, 74, (0.65, 0.25, 0.1), skip=lambda q: q > 2230, need=0.52, under='#5fa56c')
shore = lambda q: 22 + 26 * smooth(2200, 2420, q) + 3 * np.sin(np.asarray(q) / 60)
q = np.linspace(2170, X1 + 60, 90)
B.poly([*np.stack([q, -shore(q) - 3], 1), (X1 + 60, 20), (2170, 20)], '#f3dfa6')
B.poly([*np.stack([q + 8, -shore(q)], 1), (X1 + 60, 20), (2180, 20)], '#4fb7cf')
t = np.linspace(0, 1, 40)  # река сбегает от гор к озеру
flow = np.stack([2050 + 330 * t + 46 * np.sin(t * 9.5) * (0.3 + t), -(76 - 38 * t)], 1)
B.line(flow, 5 + 17 * t, '#f3dfa6')
B.line(flow, 2.5 + 15 * t, '#4fb7cf')
for _ in range(46):
    a, b, l = rng.uniform(2330, X1), rng.uniform(17, 45), rng.uniform(16, 62)
    if b < shore(a) - 4:
        sunny = abs(a - SUN[0]) < 50
        B.line([(a - l / 2, -b), (a, -b - 0.6), (a + l / 2, -b)], [0.5, 2.7, 0.5], '#fff3c4' if sunny else ('#8fdae0', '#2f97bd')[int(rng.random() < 0.4)])
rgb, al_b = lay(B, 62, 1.5)
b_rgb = mixc(rgb, '#4a9a80', 0.32 * smooth(0.52, 0.6, fbm(X / 300, h / 40, 84, 2)) * (h > shore(X) + 4))

C = Sheet()
wood(C, hillC, 26, 52, '#23705f', '#4a9a68', 2, 75, (0.6, 0.25, 0.15), skip=lambda q: abs(q - RIG) < 165 or 2330 < q < 2840, need=0.5)
C.poly(crest(hillC), '#a5cf5a')
for i in range(9):
    a, l = X0 + rng.uniform(0, 1250), rng.uniform(120, 300)
    q = np.linspace(0, 1, 12)
    C.line(np.stack([a + l * q, -(hillC(a + l * q) - 5 - 20 * rng.random() - 4 * q)], 1), rng.uniform(3, 7) * np.sin(np.pi * q), ('#c3de6e', '#86bb50')[i % 2])
wood(C, lambda q: hillC(q) - 9, 30, 44, '#23705f', '#4a9a68', 12, 82, (0.5, 0.3, 0.2), skip=lambda q: abs(q - RIG) < 235 or 2200 < q < 2960, need=0.56, under='#5d9f4c')
rgb, al_c = lay(C, 64, 1.4)
c_rgb = mixc(rgb, '#4f9f63', 0.42 * smooth(0.52, 0.6, fbm(X / 330, h / 34, 83, 2)))  # тень облака ползёт по лугу

# ─── срез: шесть пород, у каждой свой рисунок ───
F = W['faults'][0]
FX = lambda z: F['x'] + F['k'] * (z - ground(F['x'])) + 5 * (noise(z / 38, np.zeros(np.shape(z)), 91) * 2 - 1)
side = X > FX(Z)


def bed(k):
    """кровля слоя слева и справа от разлома, чтобы сдвиг был резким"""
    L = np.array(W['layers'][k], float)
    right = nodes > F['x'] + F['k'] * (L - ground(F['x']))
    i = int(np.argmax(right))
    fit = lambda a, b, n: np.interp(X[0], nodes[a:b], L[a:b]) + np.where((X[0] < nodes[a]) | (X[0] > nodes[b - 1]), np.polyfit(nodes[a:b][-6:] if n else nodes[a:b][:6], L[a:b][-6:] if n else L[a:b][:6], 1)[0] * (X[0] - nodes[b - 1 if n else a]), 0)
    hand = (noise(X[0] / 75, np.zeros(TW), 400 + k) - 0.5) * (13 if k else 0) + (noise(X[0] / 21, np.zeros(TW), 410 + k) - 0.5) * (4 if k else 0)
    return np.where(side, (fit(i + 1, len(L), 0) + hand)[None], (fit(0, i - 1, 1) + hand)[None])


E = [bed(k) for k in range(6)]
calm = lambda sx, sz, seed, a=0.42, b=0.62: smooth(a, b, fbm(X / sx, Z / sz, seed, 2))  # где рисунок есть, а где краска отдыхает


def flat(c):
    return np.broadcast_to(ink(c).astype(np.float32), (*X.shape, 3)).copy()


way = np.array(W['route'], float)


def free(x, z, pad):
    """рисунок породы не лезет на тела и трубу"""
    if np.min(np.hypot(way[:, 0] - x, way[:, 1] - z)) < 16 + pad:
        return False
    return all(((x - b['x']) / (b['a'] + 30 + pad)) ** 2 + ((z - b['y']) / (b['b'] + 22 + pad)) ** 2 > 1 for b in W['bodies'])


def spots(n, k, gap, x0=X0, x1=X1, pad=6):
    """точки внутри слоя k, не ближе gap друг к другу"""
    out = []
    for _ in range(n * 60):
        a = rng.uniform(x0, x1)
        i = int(np.clip((a - X0) * PX, 0, TW - 1))
        j = int(np.clip((np.interp(a, nodes, W['layers'][k]) + 60 + SKY) * PX, 0, TH - 1))
        lo, hi = E[k][j, i] + pad, (E[k + 1][j, i] if k < 5 else 760) - pad
        if hi <= lo:
            continue
        b = rng.uniform(lo, hi)
        if free(a, b, pad) and all((a - u) ** 2 + (1.3 * (b - v)) ** 2 > gap * gap for u, v in out):
            out.append((a, b))
        if len(out) >= n:
            break
    return out


# суглинок: камешки и корни
D = Z - E[0]
rock0 = mixc(flat('#6e4636'), '#855843', 0.8 * smooth(0.5, 0.56, noise(X / 34, Z / 15, 21)))
s = Sheet()
for a in np.arange(X0 + 20, X1, 47):
    a, L, q = a + rng.uniform(-18, 18), rng.uniform(14, 34), np.linspace(0, 1, 9)
    root = np.stack([a + rng.uniform(-16, 16) * q + 3 * np.sin(q * 6 + a), ground(a) + L * q], 1)
    s.line(root, 3.2 * (1 - q) + 0.7, '#b98a62')
    s.line(np.stack([root[3, 0] + 13 * q * (1 if a % 2 < 1 else -1), root[3, 1] + L * 0.4 * q], 1), 2 * (1 - q) + 0.6, '#b98a62')
for a, b in spots(120, 0, 13, pad=3):
    s.dot(a, b, rng.uniform(2.6, 6.2), ('#d8b48a', '#a87c62', '#ecd6ac', '#4f3029')[int(rng.integers(4))], rng.uniform(2, 3.8), rng.uniform(-0.4, 0.4))
rock0 = over(rock0, lay(s, 70, 1))

# глина: мягкие полосы и короткие штрихи рядами
D = Z - E[1]
band = noise(X / 330, (D + 10 * noise(X / 140, Z / 50, 24)) / 15, 25)
rock1 = mixc(mixc(flat('#cb553d'), '#dd7150', 0.85 * smooth(0.56, 0.6, band)), '#b24433', 0.8 * smooth(0.38, 0.34, band))
s = Sheet()
for a, b in spots(190, 1, 21, pad=5):
    l = rng.uniform(7, 15)
    s.line([(a - l, b + 1), (a - l * 0.3, b - 0.8), (a + l * 0.4, b - 0.8), (a + l, b + 1)], [0.8, 3.2, 3.2, 0.8], ('#f2a27c', '#f2a27c', '#8f3230')[int(rng.integers(3))])
rock1 = over(rock1, lay(s, 72, 1), 0.85)

# песчаник: косая слоистость, застывшие дюны, и редкие зёрна
D = Z - E[2]
pack = (D + 24 * noise(X / 260, Z / 120, 27)) / 41
n, fr = np.floor(pack), pack - np.floor(pack)
ph = (X + 70 * (1 - fr) ** 2 + 37 * n + 8 * noise(X / 60, Z / 30, 28)) / 23
st = np.abs(ph - np.floor(ph) - 0.5) * 2
rock2 = mixc(flat('#f3b64c'), '#f9cd72', 0.75 * smooth(0.5, 0.6, noise(ph * 0.5, n, 29)))
rock2 = mixc(rock2, '#d98c35', 0.75 * smooth(0.2, 0.08, st) * smooth(0.04, 0.2, fr) * calm(190, 70, 30, 0.36, 0.55))
rock2 = mixc(rock2, '#d98c35', 0.7 * smooth(0.045, 0.02, np.minimum(fr, 1 - fr)))
s = Sheet()
for a, b in spots(260, 2, 14):
    s.dot(a, b, rng.uniform(1.3, 2.6), ('#b9682a', '#fff0bd')[int(rng.random() < 0.4)])
rock2 = over(rock2, lay(s, 74, 0.8), 0.9)

# сланец: длинные тонкие листы и отпечатки папоротника
D = Z - E[3]
lam = noise(X / 420, (D + 9 * noise(X / 170, Z / 110, 33)) / 8.5, 34)
rock3 = mixc(mixc(flat('#796a98'), '#9182ae', 0.85 * smooth(0.6, 0.65, lam)), '#63557f', 0.85 * smooth(0.36, 0.31, lam))
hair = noise(X / 300, (D + 9 * noise(X / 170, Z / 110, 33)) / 3.1, 35)
rock3 = mixc(rock3, '#c6b8d8', 0.75 * smooth(0.86, 0.9, hair) * calm(240, 60, 36))
s = Sheet()


def fern(s, x, z, L, rot, c):
    q = np.linspace(0, 1, 11)
    stem = np.stack([L * (q - 0.5), 0.14 * L * np.sin(q * 2.4)], 1)
    s.line(turn(stem, x, z, rot), 3 * (1 - q) + 1, c)
    for i in range(1, 10):
        l = L * 0.25 * (1 - q[i]) ** 0.8 + 3
        for sg in (-1, 1):
            leaf = stem[i] + np.array([[0, 0], [0.36 * l, 0.36 * l * sg], [0.72 * l, 0.62 * l * sg], [0.95 * l, 0.92 * l * sg]])
            s.line(turn(leaf, x, z, rot), [1.6, L * 0.05, L * 0.038, 0.6], c)


for a, b in spots(6, 3, 290, X0 + 70, X1 - 70, 44):
    fern(s, a, b, rng.uniform(80, 112), rng.uniform(-0.5, 0.4) + np.pi * (rng.random() < 0.4), '#b9a9cf')
rock3 = over(rock3, lay(s, 76, 0.8), 0.8)

# известняк: древнее море, ракушки
D = Z - E[4]
lam = noise(X / 380, (D + 14 * noise(X / 190, Z / 90, 41)) / 24, 42)
rock4 = mixc(mixc(flat('#f3e2bb'), '#fbf1d8', smooth(0.55, 0.6, lam)), '#e9cf9f', 0.9 * smooth(0.36, 0.31, lam))


def ammonite(s, x, z, r, rot, c, l):
    q = np.linspace(0, 5.2 * np.pi, 90)
    spiral = np.stack([np.cos(q), np.sin(q)], 1) * (r * np.exp(-0.15 * q))[:, None]
    s.dot(x, z, r * 1.12, l)
    s.dot(x, z, r * 0.98, c)
    for a in np.arange(0, 2 * np.pi, 0.42):
        s.line(turn([(r * 0.66 * np.cos(a), r * 0.66 * np.sin(a)), (r * np.cos(a + 0.16), r * np.sin(a + 0.16))], x, z, rot), r * 0.09, l)
    s.line(turn(spiral, x, z, rot), np.maximum(r * 0.17 * np.exp(-0.1 * q), 1), l)


def scallop(s, x, z, r, rot, c, l):
    a = np.linspace(-1.15, 1.15, 40)
    fan = np.stack([np.sin(a), -np.cos(a)], 1) * (r * (1 + 0.06 * np.abs(np.sin(a * 6.8))))[:, None]
    s.poly(turn([(-r * 0.3, r * 0.28), *fan * 1.13, (r * 0.3, r * 0.28)], x, z, rot), l)
    s.poly(turn([(-r * 0.2, r * 0.17), *fan * 0.98, (r * 0.2, r * 0.17)], x, z, rot), c)
    for a in np.linspace(-0.85, 0.85, 5):
        s.line(turn([(0, r * 0.1), (np.sin(a) * r * 0.9, -np.cos(a) * r * 0.9)], x, z, rot), [r * 0.05, r * 0.14], l)


def star(s, x, z, r, rot, c, l):
    a = np.arange(10) * np.pi / 5
    p = np.stack([np.sin(a), -np.cos(a)], 1) * np.where(np.arange(10) % 2, 0.5, 1.0)[:, None]
    s.poly(turn(p, x, z, rot, r * 1.2), l)
    s.poly(turn(p, x, z, rot, r * 0.8), c)


def whorl(s, x, z, r, rot, c, l):
    s.poly(turn([(-1.5, 0), (0.9, -0.56), (1.2, 0), (0.9, 0.56)], x, z, rot, r), l)
    s.poly(turn([(-1.25, 0), (0.82, -0.4), (1.0, 0), (0.82, 0.4)], x, z, rot, r), c)
    for q in (-0.7, -0.25, 0.2, 0.62):
        s.line(turn([(q, -0.25 - q * 0.2), (q + 0.12, 0.25 + q * 0.2)], x, z, rot, r), r * 0.12, l)


s = Sheet()
fills, edge = ('#fdf6e4', '#f3cf9f', '#eebb95', '#f7dcae'), ('#b5804f', '#ab6f54')
for a, b in spots(20, 4, 94, pad=20):
    kind = (ammonite, ammonite, scallop, scallop, whorl)[int(rng.integers(5))]
    r = rng.uniform(13, 21) * (1.25 if kind is ammonite else 1)
    kind(s, a, b, r, rng.uniform(-0.9, 0.9), fills[int(rng.integers(4))], edge[int(rng.integers(2))])
    for _ in range(int(rng.integers(2, 6))):  # гнездо: мелкие рядом
        c, z = a + rng.choice([-1, 1]) * rng.uniform(r + 12, r + 46), b + rng.uniform(-13, 13)
        if free(c, z, 6):
            (scallop, whorl, star, scallop)[int(rng.integers(4))](s, c, z, rng.uniform(5.5, 9.5), rng.uniform(-1.5, 1.5), fills[int(rng.integers(4))], edge[int(rng.integers(2))])
rock4 = over(rock4, lay(s, 78, 0.7, 0.6))

# гранит: тёмный, с кристаллами и кварцевыми прожилками
rock5 = mixc(flat('#2d3e66'), '#3a5080', 0.9 * smooth(0.52, 0.57, fbm(X / 62, Z / 46, 45, 2)))
rock5 = mixc(rock5, '#222f50', 0.9 * smooth(0.42, 0.37, fbm(X / 74, Z / 50, 46, 2)))
s = Sheet()
for i, a in enumerate((X0 - 40, X0 + 300, X0 + 620)):
    q = np.linspace(0, 1, 26)
    vein = np.stack([a + 230 * q + 9 * np.sin(q * 11 + i), 760 - 210 * q ** 0.8 + 13 * np.sin(q * 7 + 2 * i)], 1)
    s.line(vein, 5 * np.sin(np.pi * q) ** 0.6 + 0.8, '#7f95c0')
    s.line(np.stack([vein[12, 0] + 70 * q, vein[12, 1] + 34 * q + 5 * np.sin(q * 8)], 1), 3 * (1 - q) + 0.8, '#7f95c0')
for a, b in spots(230, 5, 15, pad=4):
    r, m = rng.uniform(2.6, 6.4), int(rng.integers(4, 6))
    p = ring(1, m + 1)[:m] * rng.uniform(0.65, 1.15, (m, 1))
    s.poly(turn(p, a, b, rng.random() * 6, r), ('#e39a97', '#f5d8c4', '#86a3cc', '#5f7cb0', '#18223c', '#e39a97')[int(rng.integers(6))])
rock5 = over(rock5, lay(s, 80, 0.7))

cut = rock0
for k, r in enumerate((rock1, rock2, rock3, rock4, rock5), 1):
    D = Z - E[k]
    r = r * (1 - 0.2 * smooth(17, 0, D))[..., None] * (1 - smooth(17, 0, D)[..., None] * np.array([0, 0.03, -0.05]))
    cut = cut * (1 - smooth(-0.6, 0.6, D * PX)[..., None]) + r * smooth(-0.6, 0.6, D * PX)[..., None]
for k in range(1, 6):  # между красками осталась полоска бумаги
    w = 0.4 + 1.5 * noise(X / 44, np.full(X.shape, k * 3.0), 420)
    cut = mixc(cut, '#fbeccb', 0.85 * smooth(w + 0.8, w - 0.3, np.abs(Z - E[k])))
cut = gouache(cut, 0.8, 90)
e = X - FX(Z)
w = 2.2 + 2.8 * noise(Z / 30, X * 0, 93)
cut = mixc(cut, '#fbeccb', 0.7 * smooth(1.2, 0, np.abs(e - w - 1.4)) * (noise(Z / 22, X * 0, 94) > 0.35))
cut = mixc(cut, '#2f2747', 0.92 * smooth(w + 0.7, w - 0.7, np.abs(e)))


# ─── вода, пустоты, руда ───
def lens(b, grow=0.0, seed=0, sharp=0.0, bump=0.16):
    """контур тела: не овал, а неровный карман"""
    a = np.linspace(0, 2 * np.pi, 120, endpoint=False)
    r = 1 + bump * 2 * (noise(np.cos(a) * 1.7 + 9, np.sin(a) * 1.7 + 9, seed) - 0.5) + bump * (noise(np.cos(a) * 4 + 9, np.sin(a) * 4 + 9, seed + 1) - 0.5)
    v = np.sin(a) * np.abs(np.sin(a)) ** sharp
    return turn(np.stack([np.cos(a) * r * (b['a'] + grow), v * r * (b['b'] + grow)], 1), b['x'], b['y'], b['t'])


def clip(sheet, pts):
    m = Sheet()
    m.poly(pts, '#ffffff')
    sheet.im.putalpha(Image.fromarray(np.minimum(np.asarray(sheet.im)[..., 3], np.asarray(m.im)[..., 3])))
    return sheet


for i, b in enumerate(W['bodies']):
    if not X0 - 150 < b['x'] < X1 + 150:
        continue
    u = lambda p: turn(p, b['x'], b['y'], b['t'])
    if b['type'] == 'water':
        wet, s, top = Sheet(), Sheet(), Sheet()
        wet.poly(lens(b, 17, 500 + i, 0.6, 0.1), '#2f5f9b')
        cut = over(cut, lay(wet, 100 + i, 2, blur=6), 0.55)
        for sg, dz, L, w in ((-1, 16, 46, 7), (1, -13, 58, 8), (1, 15, 34, 5)):  # малые линзы рядом, вдоль пласта
            q = np.linspace(-1, 1, 24)
            v = u(np.stack([sg * b['a'] * 0.92 + L * q, dz + 2.5 * np.sin(q * 3 + dz)], 1))
            if min(np.hypot(*(way - p).T).min() for p in v) < 30:  # украшение не должно выглядеть так, будто труба прошла сквозь воду
                continue
            s.line(v, (w + 4.5) * (1 - q ** 2) + 0.5, '#1f5795')
            s.line(v[2:-2], w * (1 - q[2:-2] ** 2), '#3bb6e0')
        s.poly(lens(b, 2.5, 500 + i, 0.6, 0.1), '#1f5795')
        s.poly(lens(b, -1.5, 500 + i, 0.6, 0.1), '#43bfe4')
        cut = over(cut, lay(s, 104 + i, 1))
        q = np.linspace(-1, 1, 120)
        roll = lambda lv, L, A, p: np.stack([q * L, lv + A * np.sin(q * L / 7.5 + p)], 1)
        top.poly(u([*roll(-3, 200, 2.6, 0), (200, 80), (-200, 80)]), '#2597cd')
        top.poly(u([*roll(8, 200, 2, 2), (200, 80), (-200, 80)]), '#1a74b2')
        top.line(u(roll(-3, b['a'] * 0.8, 2.6, 0)), 3.4 * (1 - q ** 4) + 0.4, '#f7fff8')
        top.line(u(roll(8, b['a'] * 0.42, 2, 2) + (b['a'] * 0.14, 0)), 2.4 * (1 - q ** 4) + 0.3, '#9fe3ee')
        cut = over(cut, lay(clip(top, lens(b, -2.5, 500 + i, 0.6, 0.1)), 108 + i, 0.6))
        s = Sheet()
        for dx, dz, r in ((-0.22, 17, 8), (0.1, 27, 5.5))[:1 + i % 2 + 1]:  # капли: вода и без подписи
            x, z = b['x'] + dx * b['a'], b['y'] + b['b'] + dz
            drop = np.array([(0, -1.9), (0.55, -0.75), (0.95, 0.1), (0.7, 0.8), (0, 1.05), (-0.7, 0.8), (-0.95, 0.1), (-0.55, -0.75)])
            s.poly(turn(drop, x, z, 0, r * 1.3), '#1f5795')
            s.poly(turn(drop, x, z, 0, r * 0.95), '#3bb6e0')
            s.dot(x + r * 0.25, z + r * 0.1, r * 0.26, '#f4fdf6')
        cut = over(cut, lay(s, 112 + i, 0.6))
    if b['type'] == 'void':
        s, inn = Sheet(), Sheet()
        host = ('#c98a3c', '#e9b257') if b['y'] < 300 else ('#6f5f92', '#a293c2')  # свод того же цвета, что порода вокруг
        s.poly(lens(b, 7, 520 + i, 0, 0.2), '#f6e6c8')
        s.poly(lens(b, 4.5, 520 + i, 0, 0.2), host[0])
        cut = over(cut, lay(s, 120 + i, 1.2))
        inn.poly(turn(lens(b, -2, 520 + i, 0, 0.2) - (b['x'], b['y']), b['x'], b['y'] + 2.5), '#3a2856')
        inn.poly(turn((lens(b, -8, 531 + i, 0, 0.3) - (b['x'], b['y'])), b['x'] + 3, b['y'] + 3), '#261a3d')
        inn.poly(turn((lens(b, -17, 537 + i, 0, 0.3) - (b['x'], b['y'])) * (0.9, 0.8), b['x'] + 8, b['y'] + 4), '#140d22')  # ход вглубь
        flip = -1 if i % 2 else 1
        roof = lambda a: -np.sqrt(max(0, 1 - a * a)) * b['b'] - 6
        for a, w, L in ((-0.6, 5, 11), (-0.42, 8, 31), (0.12, 5, 9), (0.55, 7, 19)):  # сосульки растут кучкой, не рядом
            a *= flip
            c, z = a * b['a'], roof(a)
            inn.poly(u([(c - w, z), (c + w, z), (c + w * 0.3, z + L * 0.55), (c + 0.6, z + L + 5), (c - w * 0.35, z + L * 0.5)]), host[0])
            inn.poly(u([(c + w * 0.1, z), (c + w, z), (c + w * 0.3, z + L * 0.55), (c + 0.6, z + L + 5)]), host[1])
        for a, r in ((-0.5, 9), (-0.25, 6), (0.05, 8), (0.32, 12), (0.62, 9)):  # обвал на полу
            c, z = a * flip * b['a'], -roof(a) - 5
            p = ring(1, 7)[:6] * rng.uniform(0.75, 1.15, (6, 1)) * (1.15, 0.75)
            inn.poly(u(turn(p, c, z, 0, r)), host[0])
            inn.poly(u(turn(p * (0.7, 0.55), c + r * 0.15, z - r * 0.22, 0, r)), host[1])
        cut = over(cut, lay(clip(inn, lens(b, 3, 520 + i, 0, 0.2)), 124 + i, 0.8))
    if b['type'] == 'graphite':
        s = Sheet()
        s.poly(lens(b, 4, 540, 0.3), '#c9cfdf')
        s.poly(lens(b, 1, 540, 0.3), '#20222f')
        for _ in range(26):
            a, c, l = rng.uniform(-0.8, 0.8), rng.uniform(-0.6, 0.6), rng.uniform(7, 16)
            if a * a + c * c < 0.66:
                s.line(u([(a * b['a'] - l, c * b['b'] + 2), (a * b['a'], c * b['b'] - 1), (a * b['a'] + l, c * b['b'] + 1)]), [0.6, 3, 0.6], ('#6f7488', '#a8aec2')[int(rng.random() < 0.3)])
        cut = over(cut, lay(s, 128, 1))
    if b['target']:
        g = Sheet()
        g.poly(lens(b, 30, 550, 0.1), '#ffc64f')
        cut = over(cut, lay(g, 130, 2, blur=15), 0.8)
        s = Sheet()
        for sg, dz, L in ((-1, -14, 95), (-1, 8, 70), (1, -10, 84), (1, 12, 110), (1, 26, 60), (-1, 24, 60)):  # жилы расходятся в породу
            q = np.linspace(0, 1, 16)
            v = u(np.stack([sg * (b['a'] * 0.72 + L * q), dz * (0.3 + 1.1 * q) + 6 * np.sin(q * 7 + dz)], 1))
            s.line(v, 10 * (1 - q) + 1.5, '#7c2f2c')
            s.line(v, 6 * (1 - q) + 0.6, '#f08a35')
        s.poly(lens(b, 7, 550, 0.1), '#5c2636')
        lumps = []
        for _ in range(4000):
            a, c = rng.uniform(-1, 1), rng.uniform(-1, 1)
            x, z = u([(a * b['a'], c * b['b'])])[0]
            if a * a + c * c < 0.92 and all((x - p) ** 2 + (1.3 * (z - r)) ** 2 > 19 ** 2 for p, r in lumps):
                lumps.append((x, z))
        for k, (x, z) in enumerate(sorted(lumps, key=lambda p: p[1])):
            r, m = rng.uniform(10, 19), 6 if k % 2 else 5
            p = ring(1, m + 1)[:m] * rng.uniform(0.72, 1.18, (m, 1)) * (1.2, 0.85)
            if k % 7 in (1, 4):  # малахит: волнистые полосы, как на срезе камня
                p = ring(1, 25)[:24] * (1 + 0.32 * (noise(ring(1.6, 25)[:24, 0] + 9, ring(1.6, 25)[:24, 1] + 9, 560 + k) - 0.5))[:, None] * (1.15, 0.9)
                s.poly(turn(p, x, z, 0, r * 1.12), '#0c4a4a')
                for f, c in ((0.95, '#14886f'), (0.78, '#5fcfa0'), (0.66, '#14886f'), (0.46, '#8fe6bd'), (0.3, '#14886f')):
                    s.poly(turn(p, x - r * 0.55 * (0.95 - f), z + r * 0.45 * (0.95 - f), 0, r * f), c)
                continue
            rot = rng.uniform(-0.7, 0.7)
            s.poly(turn(p, x, z, rot, r * 1.16), '#6d2530')
            p = turn(p, x, z, rot, r * 0.95)
            m = np.array([x - r * rng.uniform(0, 0.35), z + r * rng.uniform(0, 0.3)])  # скол смещён, грани разные
            for v in range(len(p)):
                lit_ = ((p[v] + p[(v + 1) % len(p)]) / 2 - (x, z)) @ np.array([0.6, -0.8]) / r
                s.poly([p[v], p[(v + 1) % len(p)], m], tone('#ee7427', '#ffcf80', min(1, lit_ * 1.35)) if lit_ > 0 else tone('#ee7427', '#a5352a', min(1, -lit_ * 1.4)))
        for x, z, r in ((-88, -24, 13), (-30, -31, 17), (62, -29, 13), (100, 4, 10), (-58, 22, 9)):
            a = np.arange(8) * np.pi / 4
            s.poly(turn(np.stack([np.sin(a), -np.cos(a)], 1) * np.where(np.arange(8) % 2, 0.2, 1.0)[:, None], b['x'] + x, b['y'] + z, 0, r), '#fffbe6')
        cut = over(cut, lay(s, 132, 0.7, 0.5))

# ─── трава на кромке, ближние деревья ───
G = Sheet()
clear = lambda q: abs(q - RIG) < 215
wood(G, lambda q: -ground(q) + 2, 16, 56, '#17504a', '#2f7f5c', 1, 77, (0.62, 0.23, 0.15), skip=clear, need=0.53)
for c, spread, n, H in ((X0 + 30, 48, 8, 104), (X1 - 45, 60, 9, 100), (2085, 46, 6, 82), (X0 + 330, 30, 4, 70)):
    for a in np.sort(c + spread * rng.uniform(-1, 1, n)):
        (spruce, spruce, leafy)[int(rng.integers(3))](G, a, -float(ground(a)) + 2, H * rng.uniform(0.5, 1.15) * (1 - 0.35 * abs(a - c) / spread), tone('#123f45', '#1b5a50', rng.random()), tone('#24705a', '#3a8a5c', rng.random()))
q = np.linspace(X0 - 20, X1 + 20, 900)
drip = 4 + 6 * noise(q / 9, q * 0, 78) + 4 * noise(q / 40, q * 0, 79)
G.poly([*np.stack([q, ground(q) - 9 - 4 * noise(q / 50, q * 0, 80)], 1), *np.stack([q, ground(q) + drip], 1)[::-1]], '#3f8f4a')
G.poly([*np.stack([q, ground(q) - 9 - 4 * noise(q / 50, q * 0, 80)], 1), *np.stack([q, ground(q) - 3 + 3 * noise(q / 30, q * 0, 81)], 1)[::-1]], '#7cbf4c')
for _ in range(520):
    a, H = rng.uniform(X0, X1), rng.uniform(5, 12)
    if abs(a - RIG) < 100:
        continue
    b, l = ground(a) + rng.uniform(-8, 4), rng.uniform(-4, 4)
    G.line([(a, b), (a + l * 0.4, b - H * 0.6), (a + l, b - H)], [2.6, 1.8, 0.5], ('#2f7d49', '#5aa84a', '#a5d35c')[int(rng.integers(3))])
for a in (1130, 1390, 2090, 2145, 2540, 2960):  # цветы пятнами, не по всей поляне
    for _ in range(9):
        x = a + rng.normal() * 22
        G.dot(x, ground(x) - rng.uniform(6, 15), rng.uniform(2, 3.2), ('#f4594a', '#ffd84d', '#fff6e0')[int(rng.integers(3))])
grass = lay(G, 140, 1)

# ─── труба по дороге из правил игры ───
s_ = np.r_[0, np.cumsum(np.hypot(*np.diff(way, axis=0).T))]
run = np.linspace(0, s_[-1], 400)
path = np.stack([CubicSpline(s_, way[:, i])(run) for i in (0, 1)], 1)
along = lambda a, b: path[(run >= a) & (run <= b)]


def tube(s, pts, w):
    """стальная труба: контур, тело, тень слева, блик справа"""
    s.line(pts, w + 6, '#27304f')
    s.line(pts, w, '#b9cdd6')
    s.line(pts, w * 0.32, '#7690a8', w * 0.34)
    s.line(pts, w * 0.2, '#ffffff', -w * 0.2)


P = Sheet()
end = s_[-1] - 30
tube(P, along(0, end), 14)
for a in np.arange(150, end - 40, 92):  # муфты редкие и того же металла
    P.line(along(a - 9, a + 9), 25, '#27304f')
    P.line(along(a - 7, a + 7), 19, '#93abbc')
    P.line(along(a - 7, a + 7), 4, '#eef6f6', -4)
tube(P, along(0, 112), 22)  # обсадная колонна: наверху труба толще
P.line(along(104, 118), 34, '#27304f')
P.line(along(106, 116), 28, '#ffc93f')
d = path[-1] - path[-12]
rot, (ex, ez) = np.arctan2(-d[0], d[1]), path[-1]
tip = lambda p: turn(p, ex, ez, rot)  # бур: вниз по ходу трубы
P.poly(tip([(-12, -46), (12, -46), (23, -18), (23, -1), (-23, -1), (-23, -18)]), '#27304f')
P.poly(tip([(-8, -43), (8, -43), (17, -17), (17, -4), (-17, -4), (-17, -17)]), '#ffc93f')
P.poly(tip([(-8, -43), (-3, -43), (-8, -17), (-8, -4), (-17, -4), (-17, -17)]), '#d98a24')
for sg, c in ((0, '#8ba3b6'), (-1, '#b4c7d2'), (1, '#e6eff0')):
    cone = np.array([(1, -5), (20, -5), (25, 3), (19, 15), (9, 21), (1, 12)]) if sg else np.array([(-11, -3), (11, -3), (13, 14), (0, 25), (-13, 14)])
    fang = np.array([(24, 1), (31, 9), (21, 11), (23, 20), (14, 17), (11, 27), (5, 17)]) if sg else np.array([(8, 17), (0, 31), (-8, 17)])
    side_ = np.array([sg or 1, 1])
    P.poly(tip(fang * side_), '#27304f')
    P.poly(tip(cone * side_ * 1.12), '#27304f')
    P.poly(tip(cone * side_ * 0.95), c)
    if sg:
        P.line(tip(np.array([(4, 3), (13, 5), (20, 2)]) * side_), 2.4, '#5d7590')
        P.line(tip(np.array([(4, 11), (10, 13), (16, 11)]) * side_), 2.4, '#5d7590')
shade = Sheet()
shade.line(along(20, end + 20) - (9, -5), 26, '#2a2350')
pipe_shadow, pipe = lay(shade, 150, 0.5, blur=3), lay(P, 150, 0.5, 0.5)
cut = over(cut, pipe_shadow, 0.38)

# ─── вышка ───
V = Sheet()
gz = float(ground(RIG))
at = lambda p: np.asarray(p, float) * (1, -1) + (RIG, gz)  # x от скважины, высота над землёй
bar = lambda a, b, w, c, o=2.6: (V.line(at([a, b]), w + o, '#34263f'), V.line(at([a, b]), w, c))
box = lambda x, y, w, H, c, o=1.6: (V.poly(at([(x - o, y - o), (x + w + o, y - o), (x + w + o, y + H + o), (x - o, y + H + o)]), '#34263f'), V.poly(at([(x, y), (x + w, y), (x + w, y + H), (x, y + H)]), c))
RED, DEEP, CREAM, TEAL, SUNNY = '#ee4f30', '#b8323a', '#fff1d2', '#1f7f8c', '#ffc93f'
V.poly(turn(ring() * (128, 6.5), RIG - 78, gz - 5), '#3f8a50')  # тень вышки на траве
V.poly(at([(-150, -4), (175, -4), (160, 5), (-135, 5)]), '#c99a63')  # утоптанная площадка
FLOOR, TOPH = 34, 268
half = lambda y: 37 - 28 * (y - FLOOR) / (TOPH - FLOOR)
for sg in (-1, 1):
    bar((sg * 40, 3), (sg * 40, FLOOR), 7, TEAL)
bar((-40, 5), (40, FLOOR - 3), 3.5, TEAL)
bar((40, 5), (-40, FLOOR - 3), 3.5, TEAL)
ys = FLOOR + (TOPH - FLOOR) * np.array([0, 0.27, 0.5, 0.7, 0.86, 1])
for a, b in zip(ys[:-1], ys[1:]):
    bar((-half(a), a), (half(b), b), 3.4, DEEP, 1.6)
    bar((half(a), a), (-half(b), b), 3.4, DEEP, 1.6)
for y in ys[1:-1]:
    bar((-half(y) - 3, y), (half(y) + 3, y), 3.8, SUNNY, 1.8)
bar((0, 20), (0, TOPH), 2.2, '#dfe9ea', 2)  # канат, крюк и свеча труб
box(-9, 142, 18, 24, SUNNY)
box(-5, 118, 10, 22, '#93abbc')
bar((0, 6), (0, 118), 6, '#b9cdd6', 3)
for sg in (-1, 1):
    bar((sg * half(FLOOR), FLOOR), (sg * half(TOPH), TOPH), 8, RED if sg > 0 else DEEP, 4)
box(-17, TOPH, 34, 9, CREAM)
box(-9, TOPH + 11, 18, 11, DEEP)
bar((0, TOPH + 24), (0, TOPH + 52), 2, '#34263f', 0.6)
V.poly(at([(1, TOPH + 52), (30, TOPH + 45), (1, TOPH + 36)]), SUNNY)
# устье скважины и пол вышки
V.poly(at([(-60, -2), (44, -2), (36, 5), (-48, 5)]), '#8d6a63')
box(-15, -3, 30, 9, SUNNY)
box(-10, 8, 20, 9, RED)
box(-62, FLOOR - 5, 124, 7, SUNNY)
box(40, FLOOR + 4, 48, 30, CREAM)  # кабина бурильщика
bar((82, 3), (82, FLOOR - 4), 6, TEAL)
V.poly(at([(34, FLOOR + 33), (94, FLOOR + 33), (86, FLOOR + 47), (42, FLOOR + 47)]), '#34263f')
V.poly(at([(38, FLOOR + 35), (90, FLOOR + 35), (84, FLOOR + 44), (44, FLOOR + 44)]), RED)
box(46, FLOOR + 14, 14, 12, '#7fd0dc', 1.2)
box(67, FLOOR + 6, 12, 21, TEAL, 1.2)
bar((-62, FLOOR - 2), (-104, 3), 4, SUNNY)  # лестница
for i in range(1, 6):
    bar((-62 - 7 * i, FLOOR - 2 - 5.6 * i), (-62 - 7 * i, FLOOR + 9 - 5.6 * i), 1.4, '#34263f', 0)
bar((-62, FLOOR + 11), (-104, 15), 1.8, '#34263f', 0)
for i in range(3):  # трубы ждут на стеллаже
    for j in range(4 - i):
        V.dot(*at([(112 + j * 13 + i * 6.5, 9 + i * 11.5)])[0], 7.4, '#34263f')
        V.dot(*at([(112 + j * 13 + i * 6.5, 9 + i * 11.5)])[0], 5.6, '#b9cdd6')
        V.dot(*at([(112 + j * 13 + i * 6.5, 9 + i * 11.5)])[0], 2.8, '#27304f')
box(-178, 5, 50, 22, TEAL)  # бак и дизель
box(-178, 13, 50, 5, CREAM, 0)
bar((-166, 27), (-166, 44), 5, '#34263f', 0)
rig = lay(V, 160, 0.6, 0.6)

# ─── листы на плоскости, прямая камера без перспективы ───
one = np.ones(X.shape)
soil = smooth(-0.6, 0.6, (Z - E[0]) * PX)
sheets = [('небо', sky, one), ('горы', far_rgb, al_far), ('дальний лес', a_rgb, al_a), ('холмы', b_rgb, al_b), ('луг', c_rgb, al_c), ('срез', cut, soil), ('трава', *grass), ('труба', *pipe), ('вышка', *rig)]
bpy.ops.wm.read_factory_settings(use_empty=True)
w_, h_ = SPAN / 100, SPAN / 100 * HEIGHT / WIDTH
for i, (name, rgb, al) in enumerate(sheets):
    im = bpy.data.images.new(name, TW, TH, alpha=True)
    im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set(np.concatenate([np.clip(rgb, 0, 1), np.clip(al, 0, 1)[..., None]], -1)[::-1].astype(np.float32).ravel())
    im.update()
    me = bpy.data.meshes.new(name)
    y = -i * 1.0
    me.from_pydata([(0, y, 0), (w_, y, 0), (w_, y, h_), (0, y, h_)], [], [(0, 1, 2, 3)])
    me.uv_layers.new().data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    tex, em, tr, mx, out = (nt.nodes.new('ShaderNode' + k) for k in ('TexImage', 'Emission', 'BsdfTransparent', 'MixShader', 'OutputMaterial'))
    tex.image, tex.extension = im, 'EXTEND'
    nt.links.new(tex.outputs['Color'], em.inputs['Color'])
    nt.links.new(tex.outputs['Alpha'], mx.inputs[0])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(em.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs[0])
    me.materials.append(m)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, me))
cam = bpy.data.cameras.new('камера')
cam.type, cam.ortho_scale = 'ORTHO', w_
co = bpy.data.objects.new('камера', cam)
co.location, co.rotation_euler = (w_ / 2, -30, h_ / 2), (np.pi / 2, 0, 0)
bpy.context.collection.objects.link(co)
sc = bpy.context.scene
sc.camera = co
sc.render.engine = 'CYCLES'
sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces, sc.cycles.transparent_max_bounces = SAMPLES, False, 0, 32
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = WIDTH, HEIGHT, 100
sc.view_settings.view_transform = 'Standard'  # краски остаются такими, какими намешаны
sc.render.image_settings.file_format = 'PNG'
sc.render.filepath = OUT
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.render.render(write_still=True)

# ─── бумага: зубчики листа ловят краску ───
pic = np.asarray(Image.open(OUT).convert('RGB'), float) / 255
g = np.random.default_rng(7)
tooth, fibre = gaussian_filter(g.normal(size=pic.shape[:2]), 0.8), gaussian_filter(g.normal(size=pic.shape[:2]), (0.7, 3.5))
tooth = tooth - np.roll(tooth, (1, 1), (0, 1))
grain = 0.0105 * tooth / tooth.std() + 0.003 * fibre / fibre.std()
pic = pic * (1 + grain)[..., None]
pic = pic * 0.985 + 0.015 * ink('#fff0d0')
Image.fromarray((np.clip(pic, 0, 1) * 255 + 0.5).astype(np.uint8)).save(OUT)
print('Готово', OUT)
