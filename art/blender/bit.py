"""Долото: три зубчатых конуса, центратор и утяжелённая труба. Восемь поворотов в ряд, дальше рисунок повторяется.
python3 art/blender/bit.py. Кадр 26x72 м карты, острие в 4 м от низа."""
from cine import *

PX, FRAMES, WIDE, TALL, LOW = float(os.environ.get('PX', 7)), 8, 26, 72, 4
k = 1 / 10  # единиц сцены в метре карты: крупнее, чтобы Blender не спотыкался о мелочь
P3 = lambda *p: np.array(p, float) * k


def bit(turn):
    steel, dark, worn = paint('сталь', 0.33, 0.95, '#a39c90'), paint('тёмный', 0.45, 0.7, '#33363b'), paint('стёртый', 0.24, 1.0, '#d8d2c6')
    T = lambda pts, r, m, n=36: tube([P3(*p) for p in pts], np.asarray(r, float) * k, m, n)
    T([(0, 0, 70), (0, 0, 55), (0, 0, 54.4), (0, 0, 53.4), (0, 0, 52.8), (0, 0, 51), (0, 0, 32)], [4.7, 4.7, 5.9, 5.9, 5.3, 5.3, 5.3], steel)
    T([(0, 0, 32), (0, 0, 30), (0, 0, 25), (0, 0, 22)], [5.3, 6.4, 6.4, 5.4], dark)
    T([(0, 0, 22), (0, 0, 19), (0, 0, 12), (0, 0, 9)], [5.4, 7.2, 7.6, 6.0], steel)
    for j in range(3):  # рёбра центратора завиты вокруг трубы
        a = np.linspace(0, 1.5, 16) + turn + j * 2.0944
        z = np.linspace(33.5, 49.5, 16)
        r = 5.2 + 3.0 * np.sin(np.linspace(0, np.pi, 16)) ** 0.35
        for d in np.linspace(-0.2, 0.2, 5):
            tube([P3(np.cos(q + d) * (w - 1.0), np.sin(q + d) * (w - 1.0), h) for q, w, h in zip(a, r, z)], 1.25 * k, worn if abs(d) < 0.15 else steel, 8)
    for j in range(3):
        a = turn + j * 2.0944
        out = np.array([np.cos(a), np.sin(a), 0])
        side = np.array([-np.sin(a), np.cos(a), 0])
        # лапа, на которой сидит конус
        tube([(out * 6.0 + [0, 0, 16]) * k, (out * 7.4 + [0, 0, 11]) * k, (out * 8.0 + [0, 0, 7]) * k, (out * 7.6 + [0, 0, 4.6]) * k], np.array([3.0, 3.1, 2.7, 1.6]) * k, steel, 14)
        axis = -out * 0.86 + np.array([0, 0, -0.32])
        axis /= np.linalg.norm(axis)
        base = out * 7.6 + [0, 0, 6.6]
        n = np.cross(axis, side)
        rows = [(0.0, 3.3), (0.4, 4.9), (2.6, 4.7), (5.4, 3.4), (7.6, 1.7), (8.6, 0.4)]
        tube([(base + axis * s) * k for s, _ in rows], np.array([r for _, r in rows]) * k, dark, 30)
        for s, r, m, h in ((1.4, 4.8, 12, 2.2), (4.0, 4.1, 10, 2.2), (6.6, 2.5, 6, 1.9)):
            for q in np.arange(m) / m * 2 * np.pi + s - turn * 2.4 * 0:
                d = side * np.cos(q) + n * np.sin(q)
                p = base + axis * s
                tube([(p + d * (r - 0.7)) * k, (p + d * (r + h * 0.55)) * k, (p + d * (r + h)) * k], np.array([1.05, 0.75, 0.16]) * k, worn, 6)


for i in range(FRAMES):
    scene(clear=True)
    bit(i / FRAMES * 2.0944)
    sun((-0.74, -0.52, 0.42), '#ffc78e', 5.6)
    sun((0.8, -0.35, -0.25), '#ff8a3c', 2.6)
    mid = TALL / 2 - LOW
    camera((0, -30, mid * k), TALL * k)
    render(os.path.join(TMP, f'bit-{i}.png'), round(WIDE * PX), round(TALL * PX), int(os.environ.get('SAMPLES', 40)))
save('rig/bit.webp', np.concatenate([film(os.path.join(TMP, f'bit-{i}.png')) for i in range(FRAMES)], 1), 92)
