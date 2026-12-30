"""Пейзаж слоями: при прокрутке дальние слои едут медленнее. Числа из look_cine.py, кадр шире: вся карта 4000 м.
python3 art/blender/land.py                 все слои
python3 art/blender/land.py far near        только эти
WIDTH=1024 SAMPLES=8 python3 ...            черновик"""
from cine import *
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from plants import boulder, bush, leafy, spruce, tuft

NAMES = sys.argv[1:]
WIDTH, SAMPLES = int(os.environ.get('WIDTH', 4096)), int(os.environ.get('SAMPLES', 20))
FINE = min(1.0, max(0.5, WIDTH / 2600))
FW, HALF, HORIZON = 40.0, 10.0, 2.1  # ширина карты, половина утверждённого кадра, высота глаз
DIST, CX, WIDEST = 2 * HALF * 32 / 36, FW / 2, FW / 2 / HALF
# слой: от какой до какой дали, сколько метров снизу и сверху от земли
LAYERS = {'far': (17, 90, -20, 440), 'mid': (2.6, 25, -40, 260), 'near': (-0.02, 3.4, -30, 190), 'edge': (-0.5, 0.02, -16, 24)}
rng = np.random.default_rng(12)
fog = lambda m, tint=0.0: misty(m, CX, HALF, DIST, tint)

scene(clear=True)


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


MX, MY, STEP = int(520 * WIDEST * 0.9), 270, 0.22
mx, my = np.meshgrid((np.arange(MX) - MX / 2) * STEP, 19 + np.arange(MY) * STEP)
hump = lambda u, y, a, b: np.exp(-(((mx / (1 + my / DIST) / HALF) - u) / a) ** 2 - ((my - y) / b) ** 2)
# место в долях полукадра, даль, ширина, глубина. Главная вершина одна
peaks = massif((1.0 * hump(0.42, 43, 0.27, 12) + 0.42 * hump(0.98, 50, 0.30, 12) + 0.34 * hump(-0.10, 58, 0.28, 9) + 0.32 * hump(-0.85, 54, 0.38, 12) + 0.5 * hump(-1.62, 48, 0.32, 12) + 0.45 * hump(1.66, 50, 0.3, 12) + 0.08) * (0.45 + fbm(mx / 9, my / 9, 7)), STEP * U) / U
peaks = gaussian_filter(peaks, 0.5)
peaks *= np.min((HORIZON - 1.4 + 1.62 * (1 + my / DIST)) / np.maximum(peaks, 0.3))  # вершина точно в кадре

# ─── река: даль, место по ширине, ширина. К лугу не подходит: луг едет быстрее ───
R = np.array([(48, 0.02, 1.2), (38, 0.12, 1.2), (30, 0.0, 1.3), (24, 0.14, 1.4), (18.5, -0.04, 1.5), (14, 0.2, 1.6), (10.5, 0.02, 1.7), (8.0, 0.3, 1.8), (6.4, 0.75, 1.9), (5.6, 1.4, 1.9), (5.2, 2.3, 1.9)])
s = np.linspace(0, len(R) - 1, 1100)
R = np.stack([gaussian_filter(np.interp(s, np.arange(len(R)), R[:, i]), 32, mode='nearest') for i in range(3)], 1)
stream = np.stack([CX + R[:, 1] * HALF * (1 + R[:, 0] / DIST), R[:, 0]], 1)
floor = lambda x, y: 0.05 * np.minimum(np.maximum(y, 0), 15) + 0.012 * np.maximum(y - 15, 0)

# ─── земля ───
GX = int(1900 * FINE)
uu = np.linspace(-1.08, 1.08, GX) * WIDEST
yy = np.concatenate([[-0.1], np.linspace(0, 1, int(330 * FINE)) ** 1.7 * 20, np.linspace(20, 76, int(520 * FINE))[1:]])
GU, GYY = np.meshgrid(uu, yy)
GXX = CX + GU * HALF * (1 + GYY / DIST)
near, who = cKDTree(stream).query(np.stack([GXX, GYY], -1).reshape(-1, 2), workers=2)
near, wide = near.reshape(GU.shape), R[who, 2].reshape(GU.shape) / 2
hill = fbm(GXX / 7.5, GYY / 7.5, 101, 6)
H = floor(GXX, GYY) + smooth(0.9, 5.5, near - wide) * smooth(3, 15, GYY) * np.maximum(hill - 0.3, 0) * 3.7 * (1 - 0.75 * smooth(24, 34, GYY))
H += (0.16 * (fbm(GXX / 1.6, GYY / 1.6, 103) - 0.5) + 0.05 * (noise(GXX / 0.2, GYY / 0.2, 104) - 0.5)) * smooth(0, 0.7, GYY)
pk = map_coordinates(peaks, [(GYY - 19) / STEP, (GXX - CX) / STEP + MX / 2], order=3, mode='constant')
rise = smooth(0.4, 2.2, pk)
H += np.maximum(pk, 0) * smooth(20, 34, GYY) + rise * (0.42 * (ridged(GXX / 2.3, GYY / 2.3, 121, 5) - 0.45) + 0.09 * (ridged(GXX / 0.6, GYY / 0.6, 122, 3) - 0.45))
bank = smooth(wide + 0.55, wide * 0.8, near)
H = H * (1 - bank) + (floor(GXX, GYY) - 0.2) * bank
sy, sx = np.gradient(H, axis=0) / np.gradient(GYY, axis=0), np.gradient(H, axis=1) / np.gradient(GXX, axis=1)
slope = np.hypot(sx, sy)
n1, n2 = fbm(GXX / 1.3, GYY / 1.3, 131), fbm(GXX / 0.28, GYY / 0.28, 132, 3)
wood = smooth(0.50, 0.56, fbm(GXX / 3.4, GYY / 3.4, 141) - 0.05 * smooth(7, 3, GYY) + 0.06 * smooth(9, 18, GYY)) * smooth(0.25, 0.9, near - wide) * smooth(1.35, 0.9, slope) * smooth(4.6, 3.6, H + n1) * smooth(0.25, 1.2, GYY)
C = mix(hx('#465f22'), hx('#a8994c'), np.clip(2.1 * n1 - 0.62 + 1.1 * (n2 - 0.5), 0, 1))
C = mix(C, hx('#7d6243'), np.clip(1.44 * smooth(0.6, 0.7, n1) * n2, 0, 0.95))
C = mix(C, hx('#26351b'), 0.85 * wood)
C = mix(C, mix(hx('#4c4642'), hx('#9a8c7e'), np.clip(0.5 * n1 + 0.8 * n2 - 0.1, 0, 1)), smooth(0.62, 0.95, slope + 0.5 * (n2 - 0.5)))
dent = H - gaussian_filter(H, 5)  # снег лежит в лощинах, рёбра голые
C = mix(C, mix(hx('#35363c'), hx('#77736f'), np.clip(0.4 * n1 + 0.9 * n2 - 0.15, 0, 1)), smooth(1.9, 3.0, H + 1.2 * (n1 - 0.5)) * (GYY > 20))
C = mix(C, hx('#f4f6fb'), smooth(2.0, 3.2, H + 1.6 * (n1 - 0.5)) * smooth(1.55, 1.0, slope * 0.9 + 3.0 * dent + 0.5 * (n2 - 0.5)) * (GYY > 20))
C = mix(C, hx('#a3937a') * (0.6 + 0.8 * n2)[..., None], smooth(0.1, 0.6, bank))
C *= np.clip(1 + 0.16 * rng.normal(size=H.shape), 0.6, 1.5)[..., None]
grid_mesh('земля', np.stack([GXX, GYY, H], -1), C, fog(paint('трава', 0.95)))

t = np.gradient(stream, axis=0)
t /= np.linalg.norm(t, axis=1)[:, None]
q = np.linspace(-1, 1, 34)[None]
wx, wy = stream[:, :1] + t[:, 1:] * q * (R[:, 2:] / 2 + 0.12), stream[:, 1:] - t[:, :1] * q * (R[:, 2:] / 2 + 0.12)
run = np.cumsum(np.r_[0, np.hypot(*np.diff(stream, axis=0).T)])[:, None]
rapid = smooth(0.45, 0.62, noise(run / 2.6 + 0 * q, 0 * run + 0 * q, 151))
foam = smooth(0.66, 0.78, fbm(run / 0.5 + 0 * q, q * 5 + noise(run * 1.5, 0 * run, 153), 152, 4) + 0.13 * rapid + 0.12 * np.abs(q) ** 5)
wave = 0.03 * (fbm(run / 0.22 + 0 * q, q * 6, 154, 3) - 0.5) * (0.5 + 1.5 * rapid)
wm = fog(paint('вода', 0.1))
wm.node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value = 1.45
grid_mesh('река', np.stack([wx, wy, floor(wx, wy) - 0.05 + wave], -1), mix(mix(hx('#0d3c46'), hx('#2f7f84'), np.abs(q) ** 3 + 0 * run), hx('#f3f6f2'), foam * 0.9), wm)


# ─── лес, трава, камни ───
def spot(u, y):
    q = [np.interp(y, yy, np.arange(len(yy))), (u / WIDEST + 1.08) / 2.16 * (GX - 1)]
    return [map_coordinates(A, q, order=1, mode='nearest') for A in (H, wood, near - wide, slope)]


def scatter(data, u, y, z, size):
    for i in range(len(u)):
        o = bpy.data.objects.new('лес', data[int(rng.integers(len(data)))])
        k = float(size[i])
        o.location, o.scale, o.rotation_euler = (CX + u[i] * HALF * (1 + y[i] / DIST), y[i], z[i]), (k, k, k * (0.85 + 0.35 * rng.random())), (0, 0, rng.random() * 6.28)
        bpy.context.collection.objects.link(o)


def pick(n, far, power, rule):
    n = int(n * WIDEST)
    u, y = rng.uniform(-1.05, 1.05, n) * WIDEST, 0.12 + far * rng.random(n) ** power
    h, w, r, s = spot(u, y)
    m = rng.random(n) < rule(y, h, w, r, s)
    return u[m], y[m], h[m]


u, y, h = pick(15000, 40, 1.5, lambda y, h, w, r, s: np.where(w > 0.35, 0.5 * w, 0.015 * (r > 0.4) * (s < 0.8)))
scatter([spruce(i, fog) for i in range(9)], u, y, h, 0.44 * rng.uniform(0.45, 1.25, len(u)) ** 1.2 + 0.08)
u, y, h = pick(3500, 11, 1.4, lambda y, h, w, r, s: 0.22 * smooth(0.02, 0.4, w) * smooth(0.95, 0.5, w) + 0.03 * (r > 0.15) * (r < 0.9))
scatter([leafy(i, fog) for i in range(4)], u, y, h, rng.uniform(0.2, 0.42, len(u)))
u, y, h = pick(5500, 26, 1.5, lambda y, h, w, r, s: 0.35 * (r > 0.1) * (fbm(y * 0.9 + r, h * 3 + r * 0.7, 160) > 0.5))
scatter([bush(i, fog) for i in range(5)], u, y, h, rng.uniform(0.03, 0.10, len(u)))
u = np.concatenate([rng.normal(c, 0.09, 7) for c in (-1.86, -1.2, -0.55, 0.12, 0.8, 1.3, 1.9)])  # рощицы у края держат кадр
y = rng.uniform(0.35, 2.2, len(u))
scatter([spruce(i, fog) for i in range(9, 14)], u, y, spot(u, y)[0], rng.uniform(0.4, 0.95, len(u)))
u, y, h = pick(5000, 16, 1.6, lambda y, h, w, r, s: 0.4 * (r > -0.12) * (r < 0.3) + 0.03 * (r > 0.3) + 0.3 * (s > 0.7) * (r > 0))
scatter([boulder(i, fog) for i in range(6)], u, y, h - 0.01, 0.025 + 0.12 * rng.random(len(u)) ** 4)
tufts = [tuft(i, fog) for i in range(6)]
u, y, h = pick(20000, 8, 1.7, lambda y, h, w, r, s: 0.8 * (r > 0.12))
scatter(tufts, u, y, h, rng.uniform(0.035, 0.085, len(u)))
n = int(2600 * WIDEST)
scatter(tufts, rng.uniform(-1.05, 1.05, n) * WIDEST, rng.uniform(-0.12, 0.0, n), np.full(n, -0.045), rng.uniform(0.05, 0.11, n))

sun((-0.92, -0.20, 0.27), '#ffbd80', 7.6)
for q in bpy.data.materials:  # дымка светится сама, но лампой её не считаем: иначе память уходит в гигабайты
    q.cycles.emission_sampling = 'NONE'

for name, (a, b, low, high) in LAYERS.items():
    if NAMES and name not in NAMES:
        continue
    tall = (high - low) / U
    camera((CX, -DIST, HORIZON), FW, FW * 32 / 36 / WIDEST * 1.0, ((high + low) / 2 / U - HORIZON) / FW, (DIST + a, DIST + b)).sensor_width = FW
    tmp = os.path.join(TMP, f'land-{name}.png')
    render(tmp, WIDTH, round(WIDTH * tall / FW), SAMPLES)
    save(f'land/{name}.webp', film(tmp), 90)
