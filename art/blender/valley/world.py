"""Мир долины: кадр, высоты, река, озеро, скалы. Только числа, Blender здесь не нужен.
Кадр тот, которого ждёт src/view/land.ts: камера, горизонт и границы слоёв совпадают, поэтому игра ставит слои на прежние места."""
from cine import *
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

from valley.cache import relief
from valley.erode import massif

FW, HALF, HORIZON = 40.0, 10.0, 2.1  # ширина карты, половина утверждённого кадра, высота глаз
DIST, CX, WIDEST = 2 * HALF * 32 / 36, FW / 2, FW / 2 / HALF
# слой: от какой до какой дали, сколько метров снизу и сверху от земли
LAYERS = {'far': (17, 90, -20, 440), 'mid': (2.6, 25, -40, 260), 'near': (-0.02, 3.4, -30, 190), 'edge': (-0.5, 0.02, -16, 24)}
wide = lambda y: HALF * (1 + y / DIST)
to_x = lambda u, y: CX + u * wide(y)  # u: место в кадре в долях полукадра, игрок видит от -1.2 до 1.2
to_u = lambda x, y: (x - CX) / wide(y)
seen = lambda h, y: HORIZON + (h - HORIZON) * DIST / (DIST + y)  # на какой высоте кадра видна точка
tall = lambda s, y: HORIZON + (s - HORIZON) * (DIST + y) / DIST  # какой высоты должна быть точка, чтобы встать в кадре на s
bell = lambda x, y, x0, y0, a, b: np.exp(-((x - x0) / a) ** 2 - ((y - y0) / b) ** 2)

# ─── дно долины: от среза идёт луг-терраса, за её бровкой земля уходит вниз, там течёт река и лежит озеро.
# Посередине к зрителю спускается пологий конус боковой долины: по нему река видна вся, а не полоской ───
DEPTH = np.array([(-1, 0), (0, 0), (3.3, 0.2), (7.9, -0.4), (10, -0.42), (14, -0.38), (24, -0.3), (99, -0.3)])
FAN = np.array([(12.5, 0), (16, 0.3), (20, 0.8), (25, 1.3), (34, 1.9), (46, 2.7), (60, 3.6), (99, 3.6)])
gap = lambda u, y: np.abs(u - 0.08 - 0.07 * np.sin(y / 5.5) - 0.3 * smooth(44, 58, y))  # сколько до оси боковой долины


def floor(x, y):
    u = to_u(x, y)
    a = sum(np.interp(y + d, DEPTH[:, 0], DEPTH[:, 1]) for d in (-0.25, 0, 0.25)) / 3
    fan = sum(np.interp(y + d, FAN[:, 0], FAN[:, 1]) for d in (-0.5, 0, 0.5)) / 3 * smooth(0.66, 0.24, gap(u, y))
    return np.where(y <= 0, 0, a + fan + smooth(8, 11, y) * (0.12 * smooth(-0.3, -1.2, u) - 0.10 * smooth(-0.2, 1.0, u)))


# ─── скальный гребень слева: осыпь, стена уступами, водопад в выемке, за гребнем полка с лесом ───
XW = to_x(-0.98, 15.6)  # где падает вода
ROCK = 2.6  # сколько единиц сцены занимает плитка скалы: одна и та же в сетке и в материале


def ridge(x, y):
    """ответ: высота над дном и её части: wall стена, shade оттенок камня, talus осыпь, bench верх гребня и полка за ним.
    Стена из столбов и сколотых блоков, с полками: так её лепит косой свет"""
    end = smooth(10.5, 5.0, x) ** 1.5
    fall = np.exp(-((x - XW) / 1.5) ** 2)
    big, small = cells(x / 1.9, 0 * x + 3.1, 301)[2], cells(x / 0.5, 0 * x + 5.3, 308)[2]  # столбы: у каждого свой вынос
    t = y - (16.0 + 0.8 * np.sin(x / 6.5 + 0.8) + (fbm(x / 3.1, 0 * x + 0.7, 302, 3) - 0.5) + 0.35 * fall)
    top = 2.5 + 0.34 * (fbm(x / 4.2, 0 * x + 7.7, 304, 3) - 0.5) * 2 + 0.12 * (big - 0.5)
    top = top - (top - 1.86) * np.exp(-((x - XW) / 0.2) ** 2)  # русло прорезает гребень
    foot = (0.85 + 0.45 * (fbm(x / 2.2, 0 * x, 306, 3) - 0.5) * 2) * (1 - 0.97 * fall)
    z0 = foot + (top - foot) * smooth(-0.6, 0.0, t)  # гладкая стена: по её высоте считаем сколы и полки
    c1, e1, _ = chips(x / 0.9 + 7 * big, z0 / 0.55, 311)
    c2, e2, _ = chips(x / 0.3, z0 / 0.2, 312)
    q = z0 / 0.45 + 3 * big
    t2 = t + (0.34 * (big - 0.5) + 0.12 * (small - 0.5)) * (1 - fall) + 0.13 * (q - np.floor(q) - 0.5) + 0.1 * c1 + 0.035 * c2
    t2 = t2 + 0.5 * relief('cliff_side', x / ROCK, (z0 + floor(x, y)) / ROCK)  # крупные формы настоящей скалы со скана
    wall = smooth(-0.6, 0.0, t2) ** 0.9
    scree = foot * smooth(-0.6 - 1.9 * foot, -0.6, t + 0.12 * (fbm(x / 0.7, y / 0.7, 303, 3) - 0.5)) ** 1.7
    back = top - (top - 1.95) * smooth(0, 2.3, t)
    shade = (0.8 + 0.4 * big) * (1 - 0.5 * smooth(0.07, 0.0, e1)) * (1 - 0.3 * smooth(0.08, 0.0, e2)) * (0.9 + 0.2 * np.clip(c1, -0.5, 0.5))
    talus = (scree / np.maximum(foot, 0.05)) * (1 - wall) * smooth(0.1, 0.3, foot) * end
    return (scree + (back - foot) * wall) * end, dict(wall=wall * (1 - wall) * 4 * end, shade=shade, talus=talus, bench=smooth(0.8, 1.0, wall) * end)


# ─── горы: место в кадре, даль, ширина, глубина, где вершина встанет в кадре ───
PEAKS = [(0.50, 46, 0.42, 12, 4.15), (-0.78, 35, 0.46, 9, 3.3), (-0.10, 74, 0.34, 10, 3.0), (1.30, 40, 0.42, 9, 3.5), (-1.65, 44, 0.40, 10, 3.4), (2.0, 46, 0.35, 10, 3.25), (-2.3, 40, 0.30, 9, 3.2)]
MSTEP = 0.11
MX, MY = int(240 / MSTEP) // 2 * 2, int(76 / MSTEP) // 2 * 2
mx, my = np.meshgrid(CX + (np.arange(MX) - MX / 2) * MSTEP, 20 + np.arange(MY) * MSTEP)
mu = to_u(mx, my)


def peaks():
    humps = [bell(mu, my, u, y, a, b) for u, y, a, b, _ in PEAKS]
    up = sum(tall(s, y) / 10 * h for h, (u, y, a, b, s) in zip(humps, PEAKS)) + 0.05 + 0.10 * fbm(mx / 15, my / 15, 21, 3)
    up *= (0.7 + 0.6 * fbm(mx / 16, my / 16, 7, 3)) * smooth(21.5, 28, my)
    up *= 0.1 + 0.9 * (1 - (1 - smooth(0.03, 0.24, gap(mu, my))) * smooth(62, 46, my))
    cap = 0.72 + 1.8 * smooth(0.5, 0.7, fbm(mx / 7, my / 7, 9))  # где порода крепкая, склон стоит стеной
    e, water = massif(up * 14, cap, MSTEP * U, 5, TMP)
    e = gaussian_filter(e, 0.6) / U
    base = floor(mx, my)
    rate = [(tall(s, y) - base[h > 0.35].mean()) / e[h > 0.35].max() for h, (u, y, a, b, s) in zip(humps, PEAKS)]
    w = [h * h for h in humps]
    e *= (sum(r * q for r, q in zip(rate, w)) + 0.02 * np.mean(rate)) / (sum(w) + 0.02)
    s = seen(e + base, my)
    return np.where(s > 4.12, tall(4.12 + 0.12 * np.tanh((s - 4.12) / 0.12), my) - base, e), water


E, WATER = peaks()
pick = lambda A, x, y, order=3: map_coordinates(A, [(y - 20) / MSTEP, (x - CX) / MSTEP + MX / 2], order=order, mode='nearest')


def rough(x, y):
    """земля без русла и мелочей: дно, гребень, холм за озером, горы"""
    r, parts = ridge(x, y)
    hill = 1.7 * bell(x, y, 57, 29.5, 15, 5.5) * (0.55 + 0.9 * fbm(x / 6, y / 6, 31, 4))
    parts['hill'] = hill
    return floor(x, y) + r + hill + np.maximum(pick(E, x, y), 0) * smooth(21.5, 27, y), parts


# ─── вода: место в кадре, даль, ширина ───
def path(points, n=900, blur=26):
    p = np.array(points, float)
    s = np.linspace(0, len(p) - 1, n)
    p = np.stack([gaussian_filter(np.interp(s, np.arange(len(p)), p[:, i]), blur, mode='nearest') for i in range(3)], 1)
    xy = np.stack([to_x(p[:, 0], p[:, 1]), p[:, 1]], 1)
    level = np.minimum.accumulate(gaussian_filter(rough(xy[:, 0], xy[:, 1])[0], 12, mode='nearest')) - 0.07
    return xy, p[:, 2], level


RIVER = path([(0.40, 58, 0.8), (0.24, 46, 0.9), (0.08, 39, 1.0), (0.18, 33, 1.1), (0.0, 28.5, 1.3), (0.13, 25, 1.5), (-0.12, 22, 1.7), (0.18, 19, 1.8), (-0.15, 16.2, 2.0), (0.10, 14, 2.1), (0.36, 13.0, 2.2), (0.52, 13.8, 2.3), (0.68, 15.4, 2.6)])
LAKE = RIVER[2][-1] - 0.03  # уровень озера
BROOK = path([(-0.98, 14.75, 0.5), (-0.93, 14.0, 0.6), (-0.78, 12.9, 0.7), (-0.56, 13.5, 0.7), (-0.36, 12.6, 0.8), (-0.12, 13.1, 0.8), (0.10, 12.5, 0.9), (0.28, 12.9, 1.0)], 500, 14)
BROOK = (BROOK[0], BROOK[1], np.maximum(BROOK[2], RIVER[2][np.argmin(np.hypot(*(RIVER[0] - BROOK[0][-1]).T))]))
STREAMS = [(cKDTree(s[0]), *s) for s in (RIVER, BROOK)]


def lake(x, y):
    """меньше нуля в воде, больше нуля на берегу: сколько до уреза"""
    d = (np.hypot((x - 42.5) / 10.0, (y - 18.2) / 5.4) - 1) * 5.4 + 2.6 * (fbm(x / 5, y / 5, 41, 4) - 0.5)
    return d + 2.4 * bell(x, y, 46.5, 22.6, 1.3, 2.6) + 1.6 * bell(x, y, 37.5, 13.4, 1.6, 1.0)


# ─── ледник: стекает по ближней к зрителю стороне главной вершины, между двумя рёбрами ───
def ice_path():
    p = np.array([(0.53, 47.5, 1.3), (0.49, 44.5, 1.6), (0.46, 41.5, 1.6), (0.44, 39, 1.4), (0.44, 37, 1.1), (0.45, 35.6, 0.7)])
    t = np.linspace(0, len(p) - 1, 400)
    p = np.stack([gaussian_filter(np.interp(t, np.arange(len(p)), p[:, i]), 12, mode='nearest') for i in range(3)], 1)
    xy = np.stack([to_x(p[:, 0], p[:, 1]), p[:, 1]], 1)
    d = np.gradient(xy, axis=0)
    d /= np.linalg.norm(d, axis=1)[:, None]
    q = np.linspace(-1, 1, 15)[None] * p[:, 2:]
    across = rough(xy[:, :1] + d[:, 1:] * q, xy[:, 1:] - d[:, :1] * q)[0]
    top = np.minimum.accumulate(gaussian_filter(np.quantile(across, 0.75, axis=1), 10, mode='nearest'))  # лёд заливает лощины, гребни торчат
    return cKDTree(xy), p[:, 2], top + 0.22 * np.sin(np.linspace(0.12, 1, 400) * np.pi) ** 0.5


ICE = ice_path()


def glacier(x, y):
    """высота льда, место поперёк языка (1 на краю) и место вдоль него (0 наверху, 1 у конца)"""
    d, who = ICE[0].query(np.stack([x, y], -1).reshape(-1, 2), workers=2)
    d, who = d.reshape(x.shape), who.reshape(x.shape)
    rel = d / ICE[1][who]
    return ICE[2][who] + 0.1 * (1 - np.minimum(rel, 1) ** 2), rel, who / 399
