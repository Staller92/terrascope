"""Окаменелости в разрезе земли: скелеты, папоротники, ракушечник, кристаллы. python3 art/blender/fleet/fossils.py [имя]
Лежат плашмя на стене разреза: x вдоль, z вверх, y от зрителя. Тень ложится на породу за ними."""
from studio import *

RNG = np.random.default_rng(7)


def stuff():
    return {
        'кость': pbr('кость', '#c9b088', .72, 0, coat=.04, dirt=1, mud=.34, mud_top=9, wear=.3, bump=.45, edge=.03, bare='#efe2c4', soil='#6b4a2c'),
        'череп': pbr('череп', '#cfb78f', .70, 0, coat=.05, dirt=1, mud=.32, mud_top=9, wear=.35, bump=.5, edge=.03, bare='#f2e7cc', soil='#6b4a2c'),
        'тьма': pbr('тьма', '#1c130c', .9, 0, dirt=.3, edge=0),
        'зуб': pbr('зуб', '#e6d9bd', .35, 0, coat=.3, dirt=.4, edge=0),
        'уголь': pbr('уголь', '#2a2019', .55, 0, coat=.15, dirt=.7, mud=.5, mud_top=9, bump=.3, edge=.02, soil='#4a4650'),
        'ракушка': pbr('ракушка', '#d8c19c', .5, 0, coat=.15, dirt=.6, mud=.3, mud_top=3, wear=.25, bump=.12, edge=.03, bare='#fff2da', soil='#8a6a44'),
        'раковина': pbr('раковина', '#b98a5a', .42, 0, coat=.3, dirt=.55, mud=.25, mud_top=3, wear=.25, bump=.1, edge=.03, bare='#f0d8b0', soil='#7a5a3a'),
        'порода': pbr('порода', '#2a2623', .85, 0, dirt=.4, bump=.3, edge=.02),
    }


def wall(w, h, y=.42):
    """стена разреза: ловит только тень"""
    g = solid('стена', [(-w, y, -h), (w, y, -h), (w, y, h), (-w, y, h)], [(0, 1, 2, 3)], paint('стена', 1, 0, '#4a4030'))
    g.is_shadow_catcher = True


def curve(pts, n):
    """гладкая линия через точки: места и направления"""
    p = np.array(pts, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, 60, endpoint=False):
            a, b, c, d = q[i - 1:i + 3]
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.array(out + [q[-2]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]
    at = np.linspace(0, s[-1], n)
    pos = np.stack([np.interp(at, s, out[:, k]) for k in range(out.shape[1])], 1)
    way = np.gradient(pos, axis=0)
    return pos, way / np.linalg.norm(way, axis=1)[:, None], at / s[-1]


def limb(a, b, r, m, y=0.0, k=1.7, bow=.0):
    """кость конечности: тонкая посередине, с шишками суставов"""
    a, b = V(a[0], y, a[1]), V(b[0], y, b[1])
    t = np.linspace(0, 1, 26)
    side = np.cross(b - a, V(0, 1, 0))
    p = a + (b - a) * t[:, None] + side * (bow * np.sin(np.pi * t))[:, None]
    e = np.abs(2 * t - 1)
    q = r * (1 + (k - 1) * e ** 5) * np.where(e > .97, .72, 1)
    pipe(p, q, m, 14)


def rib(root, way, down, long, m, y, lean=.35, r=.075):
    """ребро: выходит из позвонка, гнётся наружу и вниз"""
    t = np.linspace(0, 1, 22)
    p = V(root[0], 0, root[1]) + np.outer(t * long, V(down[0], 0, down[1])) + np.outer(np.sin(t * 1.9) * long * lean, V(-way[0], 0, -way[1]))
    p[:, 1] = y * np.sin(np.pi * np.clip(t * 1.15 + .08, 0, 1))
    pipe(p, r * (1.15 - .75 * t), m, 9)


def spine(pts, n, size, tall, m, below=lambda t: 0, lean=0.0):
    """позвоночник: диски с отростками вверх и вниз"""
    pos, way, t = curve(pts, n)
    for p, w, q in zip(pos, way, t):
        up = np.array([-w[1], w[0]])
        r = size(q)
        c = V(p[0], 0, p[1])
        d = V(w[0], 0, w[1])
        pipe([c - d * r * .62, c - d * r * .5, c - d * r * .1, c + d * r * .3, c + d * r * .5], [r * .7, r, r * .8, r, r * .7], m, 12)
        for h, s in ((tall(q), 1), (below(q), -1)):
            if h > .04:
                e = up * s * h - w * h * (.35 + lean)
                pipe([c, c + V(e[0], 0, e[1]) * .5, c + V(e[0], 0, e[1])], [r * .5, r * .34, r * .2], m, 8)
    return pos, way, t


def dino():
    """хищный ящер лежит на боку: хвост дугой, пасть приоткрыта"""
    m = stuff()
    b = m['кость']
    wall(18, 9)
    line = [(-13.2, 3.7), (-10.5, 1.5), (-7, .9), (-3.4, 1.5), (-.4, 2.4), (2.6, 2.3), (4.7, 2.9), (5.9, 4.4), (7.4, 5.6)]
    pos, way, t = spine(line, 62, lambda q: np.interp(q, [0, .25, .45, .68, .85, 1], [.07, .20, .40, .38, .30, .26]),
                        lambda q: np.interp(q, [0, .2, .44, .66, .8, 1], [.05, .35, .95, .9, .55, .45]), b,
                        lambda q: np.interp(q, [0, .1, .36, .42], [.05, .3, .75, 0]))
    for q in np.linspace(.485, .70, 13):  # рёбра с двух сторон
        i = np.argmin(np.abs(t - q))
        w = way[i]
        long = 3.7 * np.sin(np.pi * np.interp(q, [.485, .70], [.22, .80])) ** .8
        for y in (-.62, .30):
            rib(pos[i] - (0, .15), w, (w[1] * .9 + .12, -1), long, b, y, .30, .10)
    # таз
    prism([(-4.6, 2.1), (-2.2, 2.3), (-1.9, 1.5), (-2.7, .9), (-3.9, .8), (-4.9, 1.4)], -.42, .1, b, .16)
    limb((-3.2, 1.1), (-1.9, -1.0), .17, b, -.2, 1.7)
    limb((-3.6, 1.0), (-5.3, -.9), .15, b, -.1, 1.7)
    # ноги: бедро, голень, плюсна, пальцы
    for hip, knee, ankle, ball, y in (((-3.1, 1.2), (.2, -1.0), (-1.9, -4.2), (-.6, -6.0), -.5), ((-3.4, 1.1), (-4.9, -2.0), (-7.4, -3.5), (-7.2, -5.5), .12)):
        limb(hip, knee, .30, b, y, 1.8, .05)
        limb(knee, ankle, .22, b, y, 1.8, -.04)
        limb((knee[0] + .12, knee[1] - .1), ankle, .10, b, y - .22, 1.4, -.08)
        limb(ankle, ball, .17, b, y, 1.7)
        for dx, dz in ((1.7, -.35), (1.35, -.95), (.55, -1.35)):
            mid = (ball[0] + dx * .55, ball[1] + dz * .55)
            limb(ball, mid, .115, b, y, 1.6)
            limb(mid, (ball[0] + dx, ball[1] + dz), .09, b, y, 1.5)
            pipe([(ball[0] + dx, y, ball[1] + dz), (ball[0] + dx * 1.22, y, ball[1] + dz * 1.1), (ball[0] + dx * 1.36, y, ball[1] + dz * 1.32)], [.12, .08, .01], b, 9)
    # лапка
    limb((3.1, 1.7), (4.2, .2), .15, b, -.45, 1.7)
    limb((4.2, .2), (5.5, .7), .11, b, -.45, 1.6)
    for dx, dz in ((.8, .0), (.72, -.42)):
        pipe([(5.5, -.45, .7), (5.5 + dx * .7, -.45, .7 + dz * .7), (5.5 + dx, -.45, .5 + dz * 1.3)], [.10, .08, .01], b, 9)
    # череп и челюсть
    S = lambda pts, a, at: [(at[0] + x * np.cos(a) - z * np.sin(a), at[1] + x * np.sin(a) + z * np.cos(a)) for x, z in pts]
    a, at = np.radians(-14), (7.2, 5.5)
    prism(S([(-.3, -.35), (-.35, .55), (.3, 1.05), (1.3, 1.15), (2.5, .98), (3.7, .72), (4.7, .35), (5.0, -.05), (4.75, -.42), (3.4, -.52), (1.7, -.50), (.7, -.78), (.1, -.8)], a, at), -.62, .05, m['череп'], .20)
    for pts in ([(.75, .25), (1.0, .72), (1.45, .72), (1.6, .35), (1.2, .02)], [(2.0, .12), (2.35, .62), (3.0, .52), (3.15, .1), (2.6, -.12)], [(.0, -.2), (.1, .35), (.5, .3), (.45, -.3)], [(4.1, .22), (4.45, .24), (4.4, .02), (4.1, .02)]):
        prism(S(pts, a, at), -.70, -.60, m['тьма'], .05)
    b2 = np.radians(-37)
    prism(S([(.0, -.25), (.5, .22), (1.4, .12), (3.0, .05), (4.4, .12), (4.55, -.18), (3.4, -.42), (1.6, -.52), (.4, -.55)], b2, (7.25, 4.85)), -.55, .05, m['череп'], .13)
    for x in np.linspace(1.5, 4.7, 13):
        for (px, pz), ang, long in ((S([(x, -.46)], a, at)[0], a, -1), (S([(x - .15, .08)], b2, (7.25, 4.85))[0], b2, 1)):
            q = .30 + .16 * RNG.random()
            n = V(-np.sin(ang), 0, np.cos(ang)) * long * q
            pipe([(px, -.5, pz), V(px, -.5, pz) + n * .6, V(px, -.5, pz) + n + V(-.08, 0, 0)], [.10, .075, .008], m['зуб'], 8)


def ichthyo():
    """морской ящер: длинная морда, огромный глаз, ласты из мелких косточек"""
    m = stuff()
    b = m['кость']
    wall(18, 7)
    line = [(-13.4, -2.6), (-11.4, -.7), (-8, .5), (-3.5, 1.0), (1.5, .9), (5.3, .35)]
    pos, way, t = spine(line, 74, lambda q: np.interp(q, [0, .2, .6, 1], [.06, .16, .27, .2]), lambda q: np.interp(q, [0, .2, .6, 1], [.05, .4, .85, .4]), b, lambda q: np.interp(q, [0, .1, .4, .46], [.04, .2, .35, 0]))
    for q in np.linspace(.50, .955, 25):
        i = np.argmin(np.abs(t - q))
        long = 2.75 * np.sin(np.pi * np.interp(q, [.5, .955], [.12, .82])) ** .7
        for y in (-.5, .25):
            rib(pos[i] - (0, .1), way[i], (.05, -1), long, b, y, .33, .07)
    # ласты
    for (x, z), wide, long, turn in (((3.6, -1.1), 1.7, 3.5, -62), ((-5.3, -.3), 1.0, 2.0, -70)):
        a = np.radians(turn)
        limb((x, z + .7), (x + .2, z), .24, b, -.35, 1.5)
        for i in range(9):
            for j in range(5):
                u, v = i / 8 * long, (j - 2) / 2 * wide * .5 * (1 - (i / 8.6) ** 2.2)
                r = .235 * (1 - .062 * i) * (wide / 1.7) ** .6
                spun((x - u * np.cos(a) * .55 + v * np.cos(a + 1.57) - .3 * u * .4, -.35, z + u * np.sin(a) * .92 + v * np.sin(a + 1.57) * -1), [(-.10, r * .7), (-.05, r), (.05, r), (.10, r * .7)], b, 'y', 14)
    # череп с длинной мордой
    prism([(5.0, -.75), (4.9, .55), (5.7, 1.25), (6.9, 1.2), (7.9, .55), (10.0, .16), (13.2, -.12), (13.3, -.30), (9.0, -.38), (7.2, -.62)], -.55, .05, m['череп'], .16)
    prism([(5.1, -.85), (6.4, -1.12), (9.0, -.72), (13.0, -.48), (13.1, -.60), (9.0, -.98), (6.6, -1.45), (5.3, -1.25)], -.45, .05, m['череп'], .08)
    spun((6.45, -.60, .32), [(0, .66), (-.14, .72), (-.16, .56), (-.05, .46)], m['череп'], 'y', 36)
    spun((6.45, -.58, .32), [(-.06, .47), (-.02, .47)], m['тьма'], 'y', 30)
    spun((6.45, -.62, .32), [(-.10, .26), (-.04, .30)], m['череп'], 'y', 26)
    for x in np.linspace(7.6, 12.9, 30):
        z = np.interp(x, [7.2, 9, 13.2], [-.55, -.36, -.28])
        pipe([(x, -.42, z), (x + .02, -.42, z - .17)], [.045, .006], m['зуб'], 6)


def fern():
    """папоротники углём на сланце"""
    m = stuff()['уголь']
    wall(11, 8, .16)
    for pts, size in (([(-8.6, -3.6), (-5.2, -1.6), (-1.6, 1.4), (.6, 5.0)], 2.5), ([(-2.6, -5.2), (1.0, -3.0), (5.0, -1.8), (9.0, -2.4)], 2.2), ([(1.4, -1.0), (3.8, 1.4), (6.6, 3.0), (8.6, 5.2)], 1.6)):
        pos, way, t = curve(pts, 30)
        pipe([(p[0], 0, p[1]) for p in pos], .085 * (1.1 - .9 * t), m, 8)
        for p, w, q in zip(pos[2:], way[2:], t[2:]):
            for s in (-1, 1):
                long = size * np.sin(np.pi * np.clip(q * .93 + .09, 0, 1)) ** .75 * (1 - .25 * q) * RNG.uniform(.88, 1.06)
                d = np.array([w[0] * .50 - s * w[1] * .87, w[1] * .50 + s * w[0] * .87])
                n = np.array([-d[1], d[0]])
                line = lambda k: p + d * k * long + n * s * -.10 * k * k * long
                pipe([(*line(k)[:1], 0, line(k)[1]) for k in np.linspace(0, 1, 8)], .035 * np.linspace(1, .3, 8), m, 6)
                for k in np.linspace(.10, .97, 15):  # листочки вдоль каждой веточки
                    c, leaf = line(k), .235 * size / 2.5 * (1 - k * .78) ** .6
                    for side in (-1, 1):
                        e = d * .62 + n * side * .78
                        g = np.array([-e[1], e[0]])
                        prism([tuple(c), tuple(c + e * leaf * .5 + g * leaf * .24), tuple(c + e * leaf), tuple(c + e * leaf * .5 - g * leaf * .24)], -.03, .03, m, 0)


def spiral(x, z, r, turn, m, y=0.0, flip=1):
    """завиток с рёбрами"""
    a = np.linspace(0, 2 * np.pi * 3.1, 300)
    g = r * np.exp((a - a[-1]) * .155)
    w = g * .30 * (1 + .10 * np.sign(np.sin(a * 11)) * np.abs(np.sin(a * 11)) ** .5)
    pipe(np.stack([x + flip * (g - g * .30) * np.cos(a + turn), np.full_like(a, y) - .35 * w, z + (g - g * .30) * np.sin(a + turn)], 1), w, m, 14)


def scallop(x, z, r, turn, m, y=0.0):
    """гребешок: веер с рёбрами"""
    u, v = np.meshgrid(np.linspace(-1, 1, 90), np.linspace(.03, 1, 40), indexing='ij')
    ang = u * 1.15 + np.pi / 2
    ridge = np.cos(u * 34)
    R = v * r * (1 + .035 * ridge * v)
    P = np.stack([x + R * np.cos(ang + turn), y - r * (.34 * np.sin(np.pi * np.clip(v * .82 + .1, 0, 1)) * np.cos(u * 1.35) + .035 * ridge * v), z + R * np.sin(ang + turn)], -1)
    grid_mesh('гребешок', P, np.ones(P.shape), m)
    for s in (-1, 1):
        q = turn + np.pi / 2 + s * .95
        c, d = np.array([x, z]), np.array([np.cos(q), np.sin(q)])
        n = np.array([np.cos(turn + np.pi / 2), np.sin(turn + np.pi / 2)])
        prism([tuple(c - n * .06 * r), tuple(c + d * .34 * r), tuple(c + n * .16 * r)], y - .06 * r, y + .02 * r, m, .01)


def shells():
    """ракушечник: дно тёплого моря, где раковины легли горкой"""
    m = stuff()
    wall(13, 5, .30)
    spiral(-6.2, .2, 2.5, .6, m['раковина'])
    spiral(4.6, .5, 1.9, 2.4, m['раковина'], .02, -1)
    spiral(.2, -1.4, 1.2, 4.0, m['раковина'], -.05)
    spiral(9.0, -1.0, 1.35, 1.2, m['раковина'])
    for x, z, r, t in ((-9.6, -1.1, 1.6, .5), (-2.9, -.4, 1.75, -.35), (-1.7, 1.5, 1.2, .9), (1.9, -.6, 1.7, .2), (6.9, .9, 1.45, -.6), (-4.0, -2.2, 1.0, 2.6), (3.0, -2.2, 1.05, -2.4), (10.8, .3, .9, 1.4), (-8.0, 1.8, .95, -1.0), (7.0, -2.0, 1.1, .5)):
        scallop(x, z, r, t, m['ракушка'], RNG.uniform(-.1, .1))
    for _ in range(26):  # обломки и белемниты
        x, z, a = RNG.uniform(-11, 11), RNG.uniform(-2.9, 2.2) * .9, RNG.uniform(0, 3.1)
        q = RNG.uniform(.35, .8)
        pipe([(x, .12, z), (x + q * np.cos(a), .12, z + q * .5 * np.sin(a))], [.12, .015], m['ракушка'], 9)


def druse():
    """полость в граните: по стенам кристаллы аметиста и дымчатого кварца"""
    m = stuff()
    a = np.linspace(0, 2 * np.pi, 90, endpoint=False)
    edge = 1 + .10 * np.sin(3 * a + 1) + .06 * np.sin(7 * a) + .04 * np.sin(13 * a + 2)
    out = [(7.6 * e * np.cos(q), 3.7 * e * np.sin(q)) for q, e in zip(a, edge)]
    prism(out, .55, .70, m['тьма'], 0)
    inks = [pbr(f'кристалл{i}', c, .08, 0, coat=1, dirt=0, bump=0, edge=.0) for i, c in enumerate(('#7a3fd6', '#a874f0', '#5a28a8', '#d9c8f4'))]
    rim = pbr('агат', '#d8d0e0', .3, 0, coat=.5, dirt=.2, edge=.02)
    lace = .13 + .05 * np.sin(np.arange(len(out) + 1) * .9) + .05 * RNG.random(len(out) + 1)
    pipe([(x * 1.005, .42, z * 1.005) for x, z in out + out[:1]], lace, rim, 10)
    for i in range(420):  # задняя стенка тоже вся в кристаллах, к середине темнее и мельче
        q, k = RNG.uniform(0, 2 * np.pi), RNG.random() ** .5
        e = np.interp(q, a, edge)
        c = V(7.1 * e * k * np.cos(q), .55, 3.35 * e * k * np.sin(q))
        d = V(-np.cos(q) * .5 * k + RNG.normal(0, .35), -1, -np.sin(q) * .5 * k + RNG.normal(0, .35))
        d /= np.linalg.norm(d)
        long = RNG.uniform(.25, .75) * (.45 + .55 * k)
        w = long * RNG.uniform(.25, .4)
        pipe([c - d * .3, c + d * long * .6, c + d * long], [w, w * .96, w * .04], inks[RNG.choice(4, p=[.35, .15, .45, .05])], 6)
    for i in range(210):
        q = RNG.uniform(0, 2 * np.pi)
        e = np.interp(q, a, edge)
        long = RNG.uniform(.5, 1.9) * (1.15 if np.sin(q) < 0 else .8)
        c = V(7.4 * e * np.cos(q), RNG.uniform(-.1, .5), 3.6 * e * np.sin(q))
        d = V(-np.cos(q) * .75 + RNG.normal(0, .28), -RNG.uniform(.15, .7), -np.sin(q) + RNG.normal(0, .25))
        d /= np.linalg.norm(d)
        r = long * RNG.uniform(.12, .19)
        pipe([c - d * .3, c + d * long * .72, c + d * long], [r, r * .96, r * .04], inks[RNG.choice(4, p=[.4, .3, .2, .1])], 6)
    for o in bpy.context.scene.objects:  # грани кристаллов острые
        if o.type == 'MESH' and len(o.data.vertices) == 18:
            for p in o.data.polygons:
                p.use_smooth = False


ITEMS = {
    'dino': (dino, (288, 88, 96), 10),
    'ichthyo': (ichthyo, (280, 44, 56), 10),
    'fern': (fern, (200, 70, 66), 10),
    'shells': (shells, (240, 36, 38), 10),
    'druse': (druse, (176, 46, 46), 10),
}
if __name__ == '__main__':
    for name, (make, frame, scale) in ITEMS.items():
        if not sys.argv[1:] or name in sys.argv[1:]:
            shoot(name, make, frame, scale, pitch=0, shadow=False, px=4, key=5.2, sky=.75, folder='fossil')
