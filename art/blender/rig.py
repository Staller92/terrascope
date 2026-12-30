"""Буровая вышка с будкой, трубами и ёмкостями. Прозрачный фон и тень на траве. python3 art/blender/rig.py
Кадр 440x360 м, устье скважины в 240 м от левого края, земля в 24 м от низа."""
from cine import *

PX = float(os.environ.get('PX', 3))  # точек на метр
WIDE, TALL, LEFT, LOW = 4.4, 3.6, 2.4, 0.24
s = scene(clear=True)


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


def box(c, size, m):
    c, h = np.array(c), np.array(size) / 2
    v = [c + h * [i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    return solid('ящик', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)


at3 = lambda x, y, z: (x, y, z)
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
tube([at3(0, -0.24, z) for z in (FLOOR, 0.3, 0.2, 0.1, 0.0)], 0.055, steel, 24)
for z, r in ((0.33, 0.1), (0.24, 0.085), (0.15, 0.1)):
    tube([at3(0, -0.24, z), at3(0, -0.24, z - 0.05)], r, red, 14)
box(at3(-0.34, 0.1, FLOOR + 0.13), (0.26, 0.3, 0.26), white)  # будка бурильщика
box(at3(-0.34, 0.1, FLOOR + 0.27), (0.3, 0.34, 0.025), rust)
box(at3(-0.34, -0.055, FLOOR + 0.16), (0.15, 0.01, 0.09), lampm)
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
    tube([at3(x, 0.55, z) for z in (0.12, 0.2, 0.215, 0.7, 0.715, 0.74, 0.77)], [0.04, 0.112, 0.115, 0.115, 0.113, 0.09, 0.03], white, 28)

ground = solid('тень', [(-4, 0.02, 0), (4, 0.02, 0), (4, 3, 0.14), (-4, 3, 0.14)], [(0, 1, 2, 3)], paint('луг', 1, 0, '#555555'))
ground.is_shadow_catcher = True
sun((-0.92, -0.20, 0.27), '#ffbd80', 7.6)
DIST, EYE = 17.78, 2.1
camera((WIDE / 2 - LEFT, -DIST, EYE), WIDE, DIST, (TALL / 2 - LOW - EYE) / WIDE).sensor_width = WIDE
tmp = os.path.join(TMP, 'rig.png')
render(tmp, round(WIDE * U * PX), round(TALL * U * PX), int(os.environ.get('SAMPLES', 64)))
save('rig/rig.webp', film(tmp), 92)
