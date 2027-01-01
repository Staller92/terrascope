"""Плитки руд и помех. Видны только после находки.
python3 art/blender/ores.py            все
python3 art/blender/ores.py copper     одна"""
from rocks import *


def lumps(x, z, seed, s=9):
    """куски двух размеров: рельеф и номер куска"""
    h1, _, w1 = chips(x / s, z / (s * 0.75), seed)
    h2, _, w2 = chips(x / (s * 0.38), z / (s * 0.32), seed + 1)
    return 6 * h1 + 2.5 * h2, 0.6 * w1 + 0.4 * w2


def web(x, z, seed, thin=0.05, s=26):
    """жилы: где два шума проходят через середину"""
    w = fbm(x / 14, z / 14, seed)
    v = np.minimum(np.abs(noise(x / s + 0.8 * w, z / (s * 0.5), seed + 1) - 0.5), np.abs(noise(x / (s * 0.6), z / s + 0.8 * w, seed + 2) - 0.5))
    return smooth(thin, thin * 0.35, v)


def copper(x, z, f, b):  # малахит кольцами, в нём самородная медь
    r = fbm(x / 22, z / 13, 97) * 6
    ring = np.abs(r - np.floor(r) - 0.5) * 2
    h, w = lumps(x, z, 98)
    n = np.maximum(smooth(0.55, 0.6, fbm(x / 34, (z - 0.2 * x) / 15, 100, 4)), 0.8 * web(x, z, 88, 0.03, 34))
    c = mix(hx('#06382c'), hx('#2fa577'), ring) * (0.6 + 0.8 * w)[..., None]
    return mix(c, hx('#e0905c') * (0.55 + 0.8 * w)[..., None], n), 1.4 * h + 5 * n, 0.8 + 0 * x, 0.85 * n, 0.05 + 0 * x


def iron(x, z, f, b):  # красная яшма и стальной гематит полосами
    q = z + 8 * noise(x / 60, z / 40, 111) + 3 * f
    s = smooth(0.46, 0.56, noise(x / 160, q / 6.5, 112))
    h, w = lumps(x, z, 113, 12)
    c = mix(hx('#7a2414'), hx('#c2553a'), np.clip(w + 0.4 * (noise(x / 80, q / 2.4, 114) - 0.5), 0, 1))
    return mix(c, hx('#8d929c') * (0.4 + 0.8 * w)[..., None], s), h + 4 * s, 0.35 + 0.5 * s, 0.8 * s, 0 * x


def gold(x, z, f, b):  # белый кварц с прожилками золота
    h, w = lumps(x, z, 121, 14)
    n = np.maximum(web(x, z, 122, 0.06, 20), smooth(0.6, 0.66, fbm(x / 13, z / 9, 125, 3)))
    return mix(mix(hx('#a89f95'), hx('#f3eee4'), w), hx('#ffc33c') * (0.7 + 0.5 * w)[..., None], n), 1.3 * h + 4 * n, 0.45 + 0.4 * n, 0.9 * n, 0.04 * n


def oil(x, z, f, b):  # песчаник, пропитанный чёрным: блестит, поры видны
    p, _, w = cells(x / 5, z / 4, 131)
    q = noise(x / 90, (z + 6 * f) / 5, 132)
    c = mix(hx('#0b0908'), hx('#3a2a1a'), np.clip(0.7 * q * w + 0.35 * smooth(0.3, 0.6, p), 0, 1))
    return c, 5 * q + 4 * smooth(0.5, 0.1, p) * w + 5 * f, 1.15 + 0 * x, 0 * x, 0 * x


def diamond(x, z, f, b):  # голубая земля: обломки в туфе и кристаллы
    p, _, w = cells(x / 11 + 0.6 * f, z / 9, 141)
    k, e, kw = cells(x / 12, z / 12, 142)
    gem = (kw > 0.72) * smooth(0.05, 0.0, k - 0.09 - 0.13 * (kw - 0.72) / 0.28)
    face, _, _ = chips(x / 2.6, z / 2.6, 144)
    h, _ = lumps(x, z, 143)
    c = mix(hx('#2c4148'), hx('#6f8f93'), np.clip(smooth(0.5, 0.2, p) * w + 0.5 * (f - 0.4), 0, 1))
    return mix(c, hx('#e6fbff'), gem), h + 3 * smooth(0.5, 0.2, p) + (6 + 3 * face) * gem, 0.3 + 0.95 * gem, 0 * x, (0.35 + 0.6 * face) * gem


def uranium(x, z, f, b):  # чёрная смолка с лимонной коркой
    h, w = lumps(x, z, 151, 10)
    n = np.maximum(smooth(0.5, 0.6, fbm(x / 17, z / 11, 152, 4)), web(x, z, 153, 0.05))
    return mix(hx('#14150f') * (0.7 + 1.2 * w)[..., None], mix(hx('#8fa21c'), hx('#e8ee5a'), w), n), h + 3 * n, 0.6 - 0.4 * n, 0 * x, 0.22 * n


def graphite(x, z, f, b):  # чешуя с жирным блеском
    h, _, w = chips((x + 6 * f) / 14, (z + 0.2 * x) / 3.2, 161, 0.6)
    return mix(hx('#0c0e11'), hx('#4a515a'), w), 6 * h + 5 * f, 0.95 + 0 * x, 0.35 + 0 * x, 0 * x


def thor(x, z, f, b):  # розовый гранит: крупные зёрна
    p, _, w = cells(x / 5, z / 4.4, 171)
    c = mix(mix(hx('#8a5348'), hx('#e0ab9c'), w), hx('#2c2728'), (w < 0.16) * 0.9)
    return c, 3 * w + 6 * f, 0.4 + 0 * x, 0 * x, 0 * x


def hard(x, z, f, b):  # плита: гранёные столбы долерита, трещин мало
    s = (x + 0.12 * z) / 21 + 0.5 * noise(z / 60, x / 120, 181)
    n = np.floor(s)
    t = z / (38 + 22 * hash2(n, n * 0, 184)) + 5 * hash2(n, n * 0, 185)  # столб разбит на блоки
    k, e, g = np.floor(t), s - n, t - np.floor(t)
    w = hash2(n, k, 182)
    j = np.maximum(smooth(0.07, 0.0, np.minimum(e, 1 - e)), smooth(0.05, 0.0, np.minimum(g, 1 - g)))
    c = mix(hx('#3c3d46'), hx('#8d8f9b'), np.clip(0.2 + 0.6 * w + 0.6 * (f - 0.4), 0, 1))
    return c * (1 - 0.45 * j)[..., None], 2.6 * w + 5 * (e - 0.5) * (w - 0.5) + 4 * (g - 0.5) * (hash2(n, k, 186) - 0.5) + 4 * f - 1.6 * j, 0.5 + 0 * x, 0 * x, 0 * x


ORES = [copper, iron, gold, oil, diamond, uranium, graphite, thor, hard]

if __name__ == '__main__':
    import rocks
    rocks.STEP, rocks.PX = float(os.environ.get('STEP', 0.28)), float(os.environ.get('PX', 4))
    for q in ORES:
        if not NAMES or q.__name__ in NAMES:
            bake(q.__name__, q, 256, 128, True, 'ore', 5.6, 6)
