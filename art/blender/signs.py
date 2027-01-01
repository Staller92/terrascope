"""Приметы на земле: рыжая земля, зелёные камни, чёрная лужа, озерцо, кварц, охра.
И приметы недр: родник над водой, просадка над пустотой, чёрные валуны над базальтом.
Маленькие и природные: пятно грунта, несколько камней, трава по краю. python3 art/blender/signs.py [имя]"""
from cine import *

NAMES, W, H = sys.argv[1:], int(os.environ.get('PX', 640)), 0
WIDE, TALL, EYE, DIST = 2.8, 1.05, 1.0, 7.0  # ширина и высота кадра, высота глаза
lin = np.linspace


def ball(n=150, m=220):
    p, q = np.meshgrid(lin(0.001, np.pi - 0.001, n), lin(0, 2 * np.pi, m, endpoint=False), indexing='ij')
    return np.stack([np.sin(p) * np.cos(q), np.sin(p) * np.sin(q), np.cos(p)], -1)


def tri(N, f, seed, s):
    x, y, z = (N[..., i] * s for i in range(3))
    w = np.abs(N) ** 3
    w = w / w.sum(-1, keepdims=True)
    return f(x + 20, y + 20, seed) * w[..., 2] + f(y + 40, z + 40, seed + 1) * w[..., 0] + f(x + 60, z + 60, seed + 2) * w[..., 1]


def stone(at, size, seed, shade, rough=0.85, planes=13, lie=(1, 0.8, 0.72)):
    """камень с гранями: шар, срезанный плоскостями. shade(N, P, r) даёт цвет"""
    r, N = np.random.default_rng(seed), ball()
    P = N * (1 + 0.16 * (tri(N, fbm, seed, 1.6) - 0.5))[..., None]
    for _ in range(planes):
        n = r.normal(0, 1, 3)
        n /= np.linalg.norm(n)
        over = np.maximum((P * n).sum(-1) - r.uniform(0.58, 0.86), 0)
        P = P - over[..., None] * n * 0.94
    P = P + N * (0.05 * (tri(N, fbm, seed + 9, 6) - 0.5) + 0.02 * (tri(N, noise, seed + 4, 22) - 0.5))[..., None]
    a = r.uniform(0, 6.28)
    x, y = P[..., 0] * np.cos(a) - P[..., 1] * np.sin(a), P[..., 0] * np.sin(a) + P[..., 1] * np.cos(a)
    P = np.stack([x, y, P[..., 2]], -1) * lie
    c = shade(N, P, seed)
    P = P * size + np.array(at)
    grid_mesh('камень', np.concatenate([P, P[:, :1]], 1), np.concatenate([c, c[:, :1]], 1), paint('камень', rough))


def ground(shade, rx=1.12, ry=0.62, rise=0.05, rough=0.95, seed=3, dig=None):
    """пятно грунта с рваным краем"""
    X, Y = np.meshgrid(lin(-1.4, 1.4, 560), lin(-0.8, 0.8, 320), indexing='xy')
    d = np.hypot(X / rx, Y / ry) + 0.34 * (fbm(X * 2.3 + 5, Y * 3.1, seed) - 0.5) + 0.12 * (fbm(X * 9, Y * 9 + 3, seed + 1) - 0.5)
    h, e, w = chips(X * 11, Y * 11, seed + 2)
    Z = rise * smooth(1, 0.2, d) + 0.022 * h * (w > 0.45) + 0.03 * (fbm(X * 7, Y * 7, seed + 3) - 0.5)
    if dig is not None:
        Z = Z + dig(X, Y, d)
    c = shade(X, Y, d, w)
    ob = grid_mesh('грунт', np.stack([X, Y, Z], -1), c, paint('грунт', rough))
    import bmesh
    bm, keep = bmesh.new(), (d < 1).reshape(-1)
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep[v.index]], context='VERTS')
    bm.to_mesh(ob.data)


def grass(n, seed, where, tall=0.2, dead=0.3, reed=False, base=lambda x, y: 0.0):
    """пучки травы. dead: доля сухой. base: высота земли под пучком"""
    r = np.random.default_rng(seed)
    v, f, c = [], [], []
    for _ in range(n):
        x, y = where(r)
        dry = r.random() < dead
        lo, hi = (hx('#4a3c1f'), hx('#b79a58')) if dry else (hx('#27340f'), hx(['#7d8a34', '#93933f', '#5f7a2c'][int(r.integers(3))]))
        for _ in range(7 if not reed else 5):
            a, h = r.uniform(0, 6.28), tall * r.uniform(0.55, 1.15)
            bx, by, w = np.cos(a) * h * (0.42 if not reed else 0.12), np.sin(a) * h * 0.3, 0.006 if not reed else 0.007
            ox, oy, k = x + r.normal(0, 0.022), y + r.normal(0, 0.02), len(v)
            z = float(base(ox, oy))
            v += [(ox - w, oy, z - 0.03), (ox + w, oy, z - 0.03), (ox + bx * 0.45 + w * 0.8, oy + by * 0.45, z + h * 0.6), (ox + bx * 0.45 - w * 0.8, oy + by * 0.45, z + h * 0.6), (ox + bx, oy + by, z + h)]
            f += [(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 4)]
            c += [lo, lo, mix(lo, hi, 0.6), mix(lo, hi, 0.6), hi]
    m = paint('трава', 0.8)
    o = solid('трава', v, f, m)
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.concatenate([np.array(c), np.ones((len(v), 1))], 1).reshape(-1).astype(np.float32))


def rim(rx, ry, lo=0.92, hi=1.12):
    def at(r):
        a, k = r.uniform(0, 6.28), r.uniform(lo, hi)
        return rx * k * np.cos(a), ry * k * np.sin(a)
    return at


def field(rx, ry):
    return lambda r: (r.normal(0, rx * 0.55), r.normal(0, ry * 0.6))


def rust():  # железная шляпа: бурые ноздреватые камни в рыжей земле
    def shade(N, P, s):
        a, b = tri(N, fbm, s, 3.2), tri(N, fbm, s + 7, 11)
        c = mix(hx('#35231a'), hx('#7a4d2b'), smooth(0.3, 0.7, a))
        c = mix(c, hx('#c98f45'), 0.75 * smooth(0.56, 0.72, b))
        return mix(c, hx('#2b1712'), 0.85 * smooth(0.6, 0.74, tri(N, noise, s + 3, 8)))
    ground(lambda X, Y, d, w: mix(mix(hx('#7d5230'), hx('#573821'), w), hx('#4f3822'), smooth(0.55, 1, d)))
    for i, (x, y, s) in enumerate([(-0.42, 0.1, 0.3), (0.02, -0.06, 0.2), (0.36, 0.12, 0.25), (-0.08, 0.28, 0.24), (0.68, -0.08, 0.12), (-0.76, -0.1, 0.13), (0.2, -0.3, 0.07), (-0.3, -0.28, 0.08)]):
        stone((x, y, s * 0.38), s, 40 + i, shade)
    grass(46, 1, rim(1.05, 0.56), 0.17, 0.55)


def green():  # медная зелень корками на серых камнях
    def shade(N, P, s):
        a, b = tri(N, fbm, s, 2.6), tri(N, fbm, s + 5, 9)
        c = mix(hx('#5d574d'), hx('#a2978a'), a)
        k = smooth(0.52, 0.6, 0.6 * a + 0.4 * b + 0.07 * N[..., 2])
        g = mix(hx('#1f6b4c'), hx('#58a683'), b)
        return mix(mix(c, g, 0.95 * k), hx('#2d86a0'), 0.8 * smooth(0.62, 0.7, tri(N, noise, s + 2, 6)) * k)
    ground(lambda X, Y, d, w: mix(mix(hx('#6f5a3c'), hx('#4f7a58'), 0.75 * smooth(0.5, 0.75, fbm(X * 5, Y * 5, 8))), hx('#4c3b25'), smooth(0.5, 1, d)))
    for i, (x, y, s) in enumerate([(-0.3, 0.12, 0.28), (0.14, 0.02, 0.22), (0.5, 0.14, 0.26), (-0.66, 0.0, 0.15), (0.3, -0.24, 0.1), (-0.12, -0.24, 0.12), (0.8, -0.08, 0.1)]):
        stone((x, y, s * 0.4), s, 70 + i, shade)
    grass(58, 2, rim(1.05, 0.56), 0.18, 0.25)


def quartz():  # белая жила торчит гребнем
    def shade(N, P, s):
        a, b = tri(N, fbm, s, 3), tri(N, fbm, s + 5, 13)
        c = mix(hx('#cfc8bd'), hx('#fbf8f2'), smooth(0.25, 0.65, a))
        c = mix(c, hx('#a8743f'), 0.75 * smooth(0.54, 0.7, b))
        c = mix(c, hx('#8b8073'), 0.8 * smooth(0.05, 0.0, np.abs(tri(N, noise, s + 8, 5) - 0.5)))
        return mix(c, hx('#6c5d4c'), 0.7 * smooth(0.1, -0.5, N[..., 2]))
    ground(lambda X, Y, d, w: mix(mix(hx('#7b6447'), hx('#d9cfbf'), 0.85 * (w > 0.72)), hx('#4c3b25'), smooth(0.5, 1, d)))
    for i, (x, y, s) in enumerate([(-0.52, 0.12, 0.2), (-0.22, 0.08, 0.28), (0.12, 0.04, 0.33), (0.45, 0.02, 0.23), (0.72, -0.04, 0.13), (-0.02, -0.24, 0.09), (0.32, -0.24, 0.07), (-0.8, 0.05, 0.1)]):
        stone((x, y, s * 0.42), s, 100 + i, shade, 0.38, 17, (0.85, 0.7, 0.95))
    grass(58, 3, rim(1.05, 0.56), 0.17, 0.3)


def yellow():  # охристый налёт на светлом песке и камнях
    def shade(N, P, s):
        a, b = tri(N, fbm, s, 2.8), tri(N, fbm, s + 5, 10)
        c = mix(hx('#7d6a50'), hx('#b7a27e'), a)
        return mix(c, mix(hx('#c69a12'), hx('#f2dc3f'), b), 0.95 * smooth(0.44, 0.56, 0.55 * a + 0.45 * b + 0.12 * N[..., 2]))
    ground(lambda X, Y, d, w: mix(mix(hx('#a78a55'), hx('#e2c02c'), 0.9 * smooth(0.46, 0.64, fbm(X * 4, Y * 6, 12))), hx('#5b4a2c'), smooth(0.55, 1, d)), rise=0.09)
    for i, (x, y, s) in enumerate([(-0.36, 0.14, 0.2), (0.1, 0.08, 0.15), (0.44, 0.16, 0.22), (-0.7, -0.02, 0.1), (0.24, -0.22, 0.08), (-0.1, -0.26, 0.09)]):
        stone((x, y, s * 0.36), s, 130 + i, shade, 0.9)
    grass(50, 4, rim(1.05, 0.56), 0.16, 0.6)


def puddle(color, rough, rx, ry, z, coat=0.0, shine=0.5, at=(0, 0)):
    a = lin(0, 6.2832, 160, endpoint=False)
    k = 1 + 0.3 * (fbm(np.cos(a) * 1.6 + 5, np.sin(a) * 1.6 + 5, 6) - 0.5)
    m = paint('гладь', rough, 0, color)
    m.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = coat
    m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = shine
    solid('гладь', [(at[0] + rx * q * np.cos(t), at[1] + ry * q * np.sin(t), z) for t, q in zip(a, k)], [tuple(range(160))], m)


def seep():  # нефть сочится: чёрная гладь, вокруг мёртвая трава
    ground(lambda X, Y, d, w: mix(hx('#0b0908'), mix(hx('#3a2a1a'), hx('#5b442a'), w), smooth(0.62, 0.9, d)), dig=lambda X, Y, d: -0.05 * smooth(0.75, 0.5, d))
    puddle('#030202', 0.3, 0.8, 0.44, 0.012, 0.0, 0.06)

    def shade(N, P, s):
        c = mix(hx('#4d4338'), hx('#8b7c69'), tri(N, fbm, s, 3))
        return mix(hx('#0a0807'), c, smooth(-0.25, 0.25, P[..., 2] + 0.2 * (tri(N, fbm, s + 3, 5) - 0.5)))
    for i, (x, y, s) in enumerate([(-0.62, 0.22, 0.15), (0.6, 0.24, 0.18), (0.3, -0.3, 0.08), (-0.3, -0.32, 0.09), (0.05, 0.1, 0.09)]):
        stone((x, y, s * 0.3), s, 160 + i, shade, 0.4)
    grass(60, 5, rim(0.98, 0.54), 0.17, 1.0)


def pond():  # круглое озерцо в кольце осоки
    ground(lambda X, Y, d, w: mix(hx('#1b2a24'), mix(hx('#4f4a2a'), hx('#6b5b36'), w), smooth(0.7, 0.92, d)), dig=lambda X, Y, d: -0.08 * smooth(0.85, 0.6, d))
    puddle('#16343a', 0.04, 0.94, 0.5, 0.0, 1.0)
    def bank(r):  # спереди осока ниже и реже, иначе воды не видно
        while True:
            x, y = rim(1.0, 0.55, 0.96, 1.1)(r)
            if y > -0.2 or r.random() < 0.25:
                return x, y
    grass(80, 6, bank, 0.25, 0.12, True)
    grass(46, 7, rim(1.08, 0.58), 0.1, 0.2)


def mossy(N, P, s):  # серый камень, сверху мох
    c = mix(hx('#4b4a45'), hx('#8d8a80'), tri(N, fbm, s, 3))
    return mix(c, mix(hx('#2f4a1c'), hx('#6c8a32'), tri(N, fbm, s + 4, 9)), 0.9 * smooth(0.1, 0.55, N[..., 2] + 0.5 * (tri(N, fbm, s + 2, 5) - 0.5)))


def spring():  # родник: вода выходит из-под мшистых камней, лужица и ручеёк к зрителю, позади сочная трава
    way = lambda X: -0.16 - 0.3 * (X - 0.2) + 0.03 * np.sin(X * 12)
    bed = lambda X, Y, d: -0.075 * smooth(0.62, 0.3, np.hypot((X + 0.08) / 1.12, (Y + 0.1) / 0.5)) - 0.075 * np.exp(-(((Y - way(X)) / 0.075) ** 2)) * smooth(0.1, 0.3, X) * smooth(1.0, 0.8, d)
    ground(lambda X, Y, d, w: mix(hx('#141c16'), mix(hx('#3c4a24'), hx('#58592e'), w), smooth(0.45, 0.9, d)), dig=bed, seed=21)
    puddle('#5aa3b4', 0.14, 0.52, 0.2, 0.0, 1.0, at=(-0.08, -0.1))
    xs = lin(0.2, 0.9, 40)
    v = [(x, way(x) + k * 0.06, -0.004) for x in xs for k in (-1, 1)]
    m = paint('ручей', 0.14, 0, '#5aa3b4')
    m.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 1.0
    solid('ручей', v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(39)], m)
    for i, (x, y, s) in enumerate([(-0.42, 0.2, 0.26), (-0.02, 0.24, 0.2), (0.36, 0.22, 0.15), (-0.8, 0.02, 0.1), (0.72, 0.1, 0.09)]):
        stone((x, y, s * 0.36), s, 210 + i, mossy, 0.6)
    grass(34, 9, lambda r: (r.uniform(-0.95, 0.95), r.uniform(0.3, 0.5)), 0.27, 0.0, True)
    grass(40, 10, lambda r: (r.uniform(-1.05, 1.05), r.uniform(0.18, 0.5)), 0.2, 0.05)
    grass(16, 14, lambda r: ((-1 if r.random() < 0.6 else 1) * r.uniform(0.7, 1.05), r.uniform(-0.35, 0.1)), 0.15, 0.1)


def sink():  # просадка: земля просела к зрителю и оголилась, стенка светлая сверху и сырая внизу, дёрн сполз комьями
    sag = lambda X, Y: -0.16 * np.exp(-((X / 0.6) ** 2)) * smooth(0.45, -0.3, Y)
    def shade(X, Y, d, w):
        q = -sag(X, Y) / 0.16
        bare = mix(mix(hx('#a98552'), hx('#8a693c'), w), mix(hx('#4a3520'), hx('#1d140c'), w), smooth(0.35, 0.95, q + 0.25 * (fbm(X * 6, Y * 6, 35) - 0.5)))
        bare = mix(bare, hx('#3a2a19'), 0.5 * smooth(0.5, 0.42, fbm(X * 3, Y * 26, 33)))
        return mix(mix(hx('#5a4a2c'), hx('#6d5a35'), w), bare, smooth(0.04, 0.22, q))
    ground(shade, rise=0.03, dig=lambda X, Y, d: sag(X, Y), seed=31)
    def turf(N, P, s):  # ком дёрна: бурая земля, сверху трава
        c = mix(hx('#3b2a18'), hx('#6a4f2d'), tri(N, fbm, s, 4))
        return mix(c, mix(hx('#3c4f1c'), hx('#7d8a34'), tri(N, fbm, s + 4, 9)), 0.9 * smooth(0.25, 0.6, N[..., 2]))
    for i, (x, y, s) in enumerate([(0.16, -0.22, 0.1), (-0.24, -0.1, 0.08), (-0.05, -0.3, 0.06), (0.4, -0.12, 0.07)]):
        stone((x, y, s * 0.3 + sag(np.float64(x), np.float64(y))), s, 230 + i, turf, 0.9, 9, (1, 0.8, 0.55))
    def edge(r):  # трава только там, где земля ещё держится
        while True:
            x, y = rim(1.05, 0.56, 0.3, 1.1)(r)
            if sag(x, y) > -0.03:
                return x, y
    grass(70, 11, edge, 0.19, 0.4, base=sag)


def boulder():  # чёрные базальтовые валуны: угловатые, с серым лишайником
    def shade(N, P, s):
        a, b = tri(N, fbm, s, 3), tri(N, fbm, s + 5, 12)
        c = mix(hx('#121316'), hx('#3b3e46'), a)
        return mix(c, hx('#9a9f90'), 0.75 * smooth(0.6, 0.72, b) * smooth(0.0, 0.5, N[..., 2]))
    ground(lambda X, Y, d, w: mix(mix(hx('#4a4030'), hx('#2f2c27'), w), hx('#4c3b25'), smooth(0.5, 1, d)), seed=41)
    for i, (x, y, s) in enumerate([(-0.46, 0.1, 0.36), (0.12, 0.06, 0.3), (0.58, 0.12, 0.25), (-0.05, -0.27, 0.11), (0.84, -0.06, 0.1), (-0.86, -0.05, 0.12)]):
        stone((x, y, s * 0.42), s, 250 + i, shade, 0.5, 19, (1, 0.85, 0.9))
    grass(44, 13, rim(1.05, 0.56), 0.17, 0.35)


for make in (rust, green, seep, pond, quartz, yellow, spring, sink, boulder):
    if NAMES and make.__name__ not in NAMES:
        continue
    scene('#9db7dc', 0.85, True)
    make()
    sun((-0.85, -0.45, 0.42), '#ffcf98', 6.2)
    camera((0, -DIST, EYE), 36, 36 * DIST / WIDE, (TALL / 2 - 0.22 - EYE) / WIDE)
    tmp = os.path.join(TMP, f'sign-{make.__name__}.png')
    os.makedirs(TMP, exist_ok=True)
    render(tmp, W, int(W * TALL / WIDE), int(os.environ.get('SAMPLES', 40)))
    p = film(tmp)
    soft = gaussian_filter(p[..., 3], 3.2)
    p[..., 3] = np.minimum(p[..., 3], smooth(0.32, 0.86, soft))
    save(f'sign/{make.__name__}.webp', p, 88)
