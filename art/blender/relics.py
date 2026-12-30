"""Находки по пути: каждая отдельной картинкой, как снимок для музея. python3 art/blender/relics.py [имя]"""
from cine import *

NAMES, SIZE = sys.argv[1:], int(os.environ.get('PX', 420))
lin = np.linspace


def sheet(name, P, color, m, close=False):
    """сетка точек; close сшивает края по столбцам"""
    if close:
        P, color = np.concatenate([P, P[:, :1]], 1), np.concatenate([color, color[:, :1]], 1)
    return grid_mesh(name, P, color, m)


def tooth():  # корона с пилкой по краю и толстый корень
    v, u = np.meshgrid(lin(0, 1, 260), lin(0, 2 * np.pi, 220, endpoint=False), indexing='ij')
    wide = np.where(v < 0.68, 1.0 * (v / 0.68) ** 0.78, 1.0 - 0.16 * smooth(0.68, 1, v))
    saw = 0.018 * (np.abs((v * 46) % 1 - 0.5) * 2) * (v < 0.68)
    deep = 0.34 * np.sin(np.clip(v, 0, 1) * np.pi * 0.62) + 0.03
    x = np.sign(np.cos(u)) * np.abs(np.cos(u)) ** 0.9 * (wide + saw)
    y = np.sin(u) * deep * (1 - 0.35 * np.abs(np.cos(u)) ** 3)
    z = -1.15 + 2.2 * v
    z = z - 0.42 * smooth(0.7, 1, v) * np.exp(-(x / 0.4) ** 2)  # выемка между корнями
    z = np.where(v > 0.985, z - 0.05, z)
    x = x + 0.14 * (1 - v) ** 2
    root = smooth(0.66, 0.7, v + 0.07 * (np.abs(x) - 0.5) + 0.012 * noise(x * 14, y * 9 + 3, 3))
    grain = fbm(x * 9 + 5, z * 22 + y * 5, 8)
    y = y - root * 0.05 * (grain - 0.5) * np.sign(-np.sin(u))
    enamel = mix(hx('#b7a78e'), hx('#4a4038'), smooth(0.35, 0.72, fbm(x * 2 + 1, z * 1.5, 4) + 0.12 * v))
    enamel = mix(enamel, hx('#e6dcc6'), 0.6 * smooth(0.62, 0.8, noise(x * 26, z * 1.4, 9)))
    c = mix(enamel, mix(hx('#7a5636'), hx('#33241a'), grain), root)
    top = np.array([[0.02, 0, z[-1].mean() - 0.12]])
    m = paint('зуб', 0.42)
    sheet('зуб', np.stack([x, y, z], -1), c, m, True)
    ring = np.stack([x[-1], y[-1], z[-1]], -1)
    q = np.stack([ring * (1 - t) + top * t for t in lin(0, 1, 12)])
    sheet('корень', q, np.broadcast_to(hx('#4a3423'), q.shape).copy(), paint('корень', 0.8), True)


def ammonite():  # спираль с рёбрами
    turns = 3.6
    t, u = np.meshgrid(lin(0, 1, 1500), lin(0, 2 * np.pi, 72, endpoint=False), indexing='ij')
    a = t * turns * 2 * np.pi
    R = 0.075 * np.exp(0.118 * a)
    r = R * 0.43
    ribs = np.sin(a * 19) ** 2
    q = r * (1 + 0.10 * ribs * np.abs(np.cos(u)) ** 0.4)
    c = R + q * np.cos(u) * 1.05
    x, z, y = c * np.cos(a + 0.6), -c * np.sin(a + 0.6), -q * np.sin(u) * 0.82
    s = 1.12 / np.abs(np.stack([x, z])).max()
    P = np.stack([x * s - 0.05, y * s, z * s], -1)
    n = fbm(x * 9, z * 9 + 4, 6)
    col = mix(mix(hx('#6b4326'), hx('#c98d4b'), n), hx('#f0c98a'), 0.6 * ribs * np.clip(np.cos(u) * 0.5 + 0.5, 0, 1))
    pearl = 0.55 * smooth(0.55, 0.75, fbm(x * 5 + 9, z * 5, 12))
    col = mix(col, mix(hx('#3f8f6a'), hx('#c2452e'), smooth(0.35, 0.65, noise(a * 1.3, u, 5))), pearl)
    sheet('раковина', P, col, paint('раковина', 0.24), True)


def tusk():  # дуга бивня
    t, u = np.meshgrid(lin(0, 1, 700), lin(0, 2 * np.pi, 90, endpoint=False), indexing='ij')
    a = 2.55 * t - 0.55
    r = 0.235 * (1 - t ** 2.6) ** 0.62 + 0.004
    n = fbm(t * 60, u * 1.6 + 7, 5)
    crack = smooth(0.6, 0.95, noise(u * 7, t * 5, 21)) * (1 - t) ** 0.5
    q = r * (1 - 0.05 * crack + 0.02 * (n - 0.5))
    cx, cz = -np.cos(a) * 1.02 + 0.12, -np.sin(a) * 1.18 + 0.38
    nx, nz = -np.cos(a), -np.sin(a)
    P = np.stack([cx + nx * q * np.cos(u), -q * np.sin(u) - 0.25 * t, cz + nz * q * np.cos(u)], -1)
    col = mix(mix(hx('#e6d2a6'), hx('#a87a46'), smooth(0.3, 0.75, n)), hx('#4b2f1b'), 0.85 * crack)
    col = mix(col, hx('#5a3a22'), smooth(0.12, 0, t) * 0.7)
    sheet('бивень', P, col, paint('бивень', 0.38), True)
    e = P[0]
    mid = e.mean(0, keepdims=True)
    sheet('скол', np.stack([e * (1 - s) + mid * s for s in lin(0, 1, 10)]), np.stack([np.broadcast_to(mix(hx('#d8bd8a'), hx('#3a2415'), np.array([s])), e.shape) for s in lin(0, 1, 10)]).copy(), paint('внутри', 0.8), True)


def trilobite():  # три доли, сегменты, большие глаза, лежит на плитке сланца
    n = 520
    X, Z = np.meshgrid(lin(-1.25, 1.25, n), lin(1.25, -1.25, n), indexing='xy')
    half = 0.74 * np.sqrt(np.clip(1 - np.abs(Z / 1.12) ** 2.4, 0, 1)) * (1 + 0.12 * Z)
    u = np.where(half > 0.01, X / np.maximum(half, 0.01), 9)
    on = smooth(1.0, 0.94, np.abs(u))
    axis = np.exp(-(u / 0.30) ** 4)
    seg = (Z + 0.10 * np.abs(u) ** 1.5) * 9.5
    ribs = np.abs((seg % 1) - 0.5) * 2
    body = (Z < 0.42) & (Z > -0.72)
    H = 0.30 * np.sqrt(np.clip(1 - u ** 2, 0, 1)) + 0.13 * axis
    H = H - np.where(body, 0.085 * smooth(0.35, 0.0, ribs), 0) - np.where(Z <= -0.72, 0.045 * smooth(0.4, 0, np.abs(((Z * 17) % 1) - 0.5) * 2), 0)
    H = H - 0.05 * np.exp(-((np.abs(u) - 0.36) / 0.04) ** 2) - 0.07 * np.exp(-((Z - 0.42) / 0.02) ** 2)
    for s in (-1, 1):  # глаза
        H = H + 0.15 * np.exp(-(((X - s * 0.33) / 0.10) ** 2 + ((Z - 0.64) / 0.14) ** 2) ** 2)
    g = fbm(X * 7, Z * 7, 3)
    h2, e2, w2 = chips(X * 2.4 + 9, Z * 2.4, 5)
    slab = 0.05 * h2 + 0.05 * g
    Y = -(np.where(on > 0, H * on, 0) + slab * (1 - on) + 0.012 * noise(X * 60, Z * 60, 2) * on)
    col = mix(mix(hx('#5d6066'), hx('#34363b'), g), mix(hx('#1d1712'), hx('#6d4a2c'), np.clip(H * 2.2, 0, 1) * (0.6 + 0.4 * g)), on)
    edge = np.hypot(X, Z * 0.96) + 0.09 * fbm(X * 3, Z * 3 + 2, 7) + 0.04 * h2
    keep = edge < 1.2
    P = np.stack([X, np.where(keep, Y, 0.35), Z], -1)
    ob = sheet('трилобит', P, col, paint('камень', 0.36))
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep.reshape(-1)[v.index]], context='VERTS')
    bm.to_mesh(ob.data)


def ball(n=420, m=640):
    p, q = np.meshgrid(lin(0.001, np.pi - 0.001, n), lin(0, 2 * np.pi, m, endpoint=False), indexing='ij')
    return p, q, np.stack([np.sin(p) * np.cos(q), np.sin(p) * np.sin(q), np.cos(p)], -1)


def tri(N, f, seed, s):
    """шум по трём плоскостям: на шаре нет шва"""
    x, y, z = (N[..., i] * s for i in range(3))
    w = np.abs(N) ** 3
    w = w / w.sum(-1, keepdims=True)
    return f(x + 20, y + 20, seed) * w[..., 2] + f(y + 40, z + 40, seed + 1) * w[..., 0] + f(x + 60, z + 60, seed + 2) * w[..., 1]


def meteorite():  # оплавленное железо с вмятинами, как от пальцев
    p, q, N = ball()
    dent = tri(N, lambda x, y, s: np.minimum(cells(x, y, s)[0], 0.75), 4, 3.1)
    big, fine = tri(N, fbm, 9, 1.5), tri(N, fbm, 30, 16)
    r = 0.88 + 0.36 * (big - 0.5) + 0.24 * (dent - 0.45) + 0.018 * fine
    P = N * r[..., None] * [1.16, 0.95, 0.9]
    col = mix(hx('#2a211c'), hx('#8d8378'), smooth(0.35, 0.78, dent + 0.25 * (fine - 0.5)))
    col = mix(col, hx('#7a4322'), 0.7 * smooth(0.52, 0.68, tri(N, fbm, 50, 4)))
    sheet('метеорит', P, col, paint('железо', 0.32, 0.85), True)


def geode():  # расколотый камень с аметистами
    p, q, N = ball()
    r = 1.06 + 0.12 * (tri(N, fbm, 3, 2.4) - 0.5) + 0.035 * tri(N, fbm, 8, 12)
    P = N * r[..., None]
    front = P[..., 1] < -0.18  # спереди спил
    P[..., 1] = np.where(front, -0.18, P[..., 1])
    rad = np.hypot(P[..., 0], P[..., 2]) / 1.05
    wob = rad + 0.05 * (fbm(P[..., 0] * 3 + 4, P[..., 2] * 3, 5) - 0.5)
    hole = front * smooth(0.74, 0.60, wob)
    P[..., 1] += hole * 0.66 * np.sqrt(np.clip(1 - (rad / 0.8) ** 2, 0.05, 1))
    skin = mix(hx('#5b4c40'), hx('#2f2824'), tri(N, fbm, 13, 9))
    bands = mix(hx('#e9e2ea'), hx('#7f6f95'), smooth(0.3, 0.7, np.sin(wob * 74) * 0.5 + 0.5))
    col = np.where(front[..., None], np.where(wob[..., None] > 0.93, skin, bands), skin)
    col = mix(col, hx('#3a1466'), hole)
    sheet('жеода', P, col, paint('камень', 0.42), True)
    am = paint('аметист', 0.06, 0, '#b45bd8', '#7a1fb0', 0.16)
    am.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value = 0.2
    rng = np.random.default_rng(4)
    for _ in range(230):
        a, d = rng.uniform(0, 2 * np.pi), 0.70 * np.sqrt(rng.uniform(0, 1))
        x, z = d * np.cos(a), d * np.sin(a)
        y = -0.18 + 0.66 * np.sqrt(max(0.05, 1 - (d / 0.8) ** 2)) + 0.03
        to = np.array([-x * 0.9, -0.75, -z * 0.9]) + rng.normal(0, 0.22, 3)
        to /= np.linalg.norm(to)
        L, w = rng.uniform(0.16, 0.36), rng.uniform(0.055, 0.105)
        b = np.array([x, y, z])
        o = tube([b - to * 0.03, b + to * L * 0.66, b + to * L], np.array([w, w, 0.002]), am, 6)
        for f in o.data.polygons:
            f.use_smooth = False


for make in (tusk, tooth, trilobite, ammonite, geode, meteorite):
    if NAMES and make.__name__ not in NAMES:
        continue
    scene(clear=True)
    make()
    sun((-0.7, -0.62, 0.62), '#ffd6a8', 5.4)
    sun((0.9, -0.1, 0.2), '#8fb6ff', 2.6)
    camera((0, -12, 0), 2.7)
    tmp = os.path.join(TMP, f'relic-{make.__name__}.png')
    render(tmp, SIZE, SIZE, int(os.environ.get('SAMPLES', 48)))
    save(f'relic/{make.__name__}.webp', film(tmp), 90)
