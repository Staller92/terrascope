"""Земля одного слоя: сетка высот, русло и озеро, цвет по склону и высоте, материал с мелкой фактурой."""
from valley.air import *
from valley.cache import have


class Land:
    """сетка слоя: u по кадру, y вдаль. Поля лежат массивами, at() читает их в любой точке"""

    def __init__(s, uu, yy):
        s.uu, s.yy = uu, yy
        GU, s.Y = np.meshgrid(uu, yy)
        s.X = X = to_x(GU, s.Y)
        Y = s.Y
        H, parts = rough(X, Y)
        wall, s.parts = parts['wall'], parts
        pts = np.stack([X, Y], -1).reshape(-1, 2)
        # ─── вода: ближайшее русло, его уровень и полуширина ───
        s.near, lev = np.full(X.shape, 99.0), np.zeros(X.shape)
        for tree, xy, width, level in STREAMS:
            d, who = tree.query(pts, workers=2)
            d = d.reshape(X.shape) - width[who].reshape(X.shape) / 2
            lev, s.near = np.where(d < s.near, level[who].reshape(X.shape), lev), np.minimum(d, s.near)
        s.lake = lake(X, Y)
        bars = fbm(X / 1.3, Y / 1.3, 51, 4)
        s.bank = bank = smooth(0.7, -0.1, s.near) * smooth(41, 37, Y)
        flat = 0.85 * smooth(4.2, 0.2, s.near) ** 1.5 * smooth(40, 26, Y)
        H = H * (1 - flat) + (gaussian_filter(lev, 6) + 0.06 + 0.05 * bars) * flat  # уровень сглажен: в излучинах не будет ступеней
        H = H * (1 - bank) + (lev - 0.03 + 0.3 * (bars - 0.5)) * bank  # где дно выше воды, там галечная коса
        s.level = np.where(s.lake < 0.4, LAKE, lev)
        H = np.where(s.lake < 0, LAKE - 0.03 - 0.3 * smooth(0, -2.5, s.lake), H + (LAKE + 0.01 + 0.05 * s.lake - H) * smooth(2.5, 0, s.lake))
        dry = smooth(-0.05, 0.5, np.minimum(s.near, s.lake))
        # ─── мелкий рельеф: кочки на лугу, гребешки и промоины на скале ───
        pk = np.maximum(pick(E, X, Y), 0) * smooth(21.5, 27, Y)
        s.n1, s.n2 = n1, n2 = fbm(X / 1.3, Y / 1.3, 131), fbm(X / 0.28, Y / 0.28, 132, 3)
        H += dry * (0.16 * (fbm(X / 1.6, Y / 1.6, 103) - 0.5) + 0.05 * (noise(X / 0.2, Y / 0.2, 104) - 0.5)) * smooth(0, 0.7, Y) * (1 - wall)
        rise = smooth(0.8, 2.6, pk)
        s.gully = gully = smooth(1.3, 3.3, np.log10(np.maximum(pick(WATER, X, Y, 1), 1) / (MSTEP * U) ** 2)) * rise  # куда стекает вода, там лощина
        H += rise * (0.42 * (ridged(X / 2.3, Y / 2.3, 121, 5) - 0.45) + 0.12 * (ridged(X / 0.6, Y / 0.6, 122, 3) - 0.45) - 0.22 * gully)
        q = (H + 0.35 * fbm(X / 4, Y / 4, 125, 3) + 0.03 * X) / 0.3  # пласты в горах: стенки и полки, на полках держится снег
        H += smooth(1.5, 3.5, pk) * 0.55 * (0.3 * (np.floor(q) + smooth(0.45, 0.95, q - np.floor(q)) - q + 0.2))
        ice, s.across, s.along = glacier(X, Y)
        s.ice = smooth(1.0, 0.82, s.across + 0.25 * (n1 - 0.5)) * smooth(-0.12, 0.05, ice - H) * (Y > 30)
        H = H + np.maximum(ice - H, 0) * s.ice
        s.H = H = np.where(Y <= 0, 0, H)
        hx_ = np.gradient(H, axis=1) / np.gradient(X, axis=1)
        hy = np.gradient(H, axis=0) / np.gradient(Y, axis=0) - hx_ * GU * HALF / DIST
        s.slope = slope = np.hypot(hx_, hy)
        s.sunny = np.clip((-hx_ * SUN[0] - hy * SUN[1] + SUN[2]) / np.sqrt(1 + slope ** 2) / np.linalg.norm(SUN), 0, 1)
        s.pk, s.wall = pk, wall
        s.color(X, Y, H, slope, n1, n2, pk, wall, parts['shade'])

    def color(s, X, Y, H, slope, n1, n2, pk, wall, shade):
        u, water = to_u(X, Y), np.minimum(s.near, s.lake)
        # лес: пятнами, не выше границы леса, не на круче и не в воде. За бровкой луга только редкие макушки
        patch = fbm(X / 3.4, Y / 3.4, 141) + 0.35 * (fbm(X / 11, Y / 11, 142, 3) - 0.5)
        line = 3.3 + 0.5 * (n1 - 0.5) - 0.25 * smooth(40, 60, Y)  # граница леса
        glade = np.maximum(smooth(0.36, 0.18, gap(u, Y)) * smooth(11.5, 13, Y) * smooth(26, 21.5, Y), smooth(14.2, 13.2, Y) * smooth(9.0, 10.0, Y) * smooth(0.62, 0.45, u))  # поляны: конус посередине и низина перед скалами
        s.wood = smooth(0.52, 0.60, patch + 0.24 * smooth(0.3, 1.6, pk) + 0.2 * smooth(0.08, 0.5, pk) + 0.3 * s.parts['bench'] + 0.3 * smooth(0.1, 0.5, s.parts['hill']) - 0.13 * smooth(10.5, 9.0, Y) + 0.1 * (fbm(X / 1.1, Y / 1.1, 143, 3) - 0.5) - 0.2 * glade) * smooth(0.5, 1.9, s.near) * smooth(0.2, 0.9, s.lake) * smooth(1.25, 0.8, slope) * smooth(line + 0.25, line - 0.35, H) * smooth(3.5, 4.5, Y) * (1 - 0.7 * s.gully) * (1 - s.ice)
        lush = smooth(2.5, 0.6, water) * 0.5 + 0.5 * smooth(0.55, 0.35, n1)  # у воды и в ложбинах трава сочнее
        grass = mix(mix(hx('#8f8f40'), hx('#3f6a22'), lush), hx('#b3a24e'), np.clip(1.6 * n2 - 0.75, 0, 1) * 0.7)
        grass = mix(grass, hx('#7d6243'), np.clip(1.3 * smooth(0.62, 0.72, n1) * n2, 0, 0.9))
        alp = mix(hx('#6e6a32'), hx('#8a7648'), np.clip(n1 + n2 - 0.5, 0, 1))  # выше леса трава жёлтая и бурая
        C = mix(grass, alp, smooth(line - 0.5, line + 0.4, H))
        C = mix(C, hx('#1c2a17'), 0.88 * s.wood)
        # камень: стена серая, слоистая, с рыжими потёками; горы тёмные; осыпь светлее
        band = fbm(X * 0.15 + 7, H * 9 + 0.6 * n1, 161, 4)
        crag = mix(mix(hx('#54565a'), hx('#b6b4ae'), band), hx('#94795a'), smooth(0.5, 0.72, fbm(X * 0.2, H * 4 + 3, 162, 3)) * 0.35)
        crag = crag * ((1 - 0.35 * smooth(0.55, 0.8, fbm(X / 0.22, H / 2.2, 163, 3))) * shade)[..., None]
        dark = mix(hx('#2b2d33'), hx('#74726f'), np.clip(0.4 * n1 + 0.9 * n2 - 0.15 + 0.5 * (band - 0.5), 0, 1))
        stone = mix(crag, dark, smooth(0.2, 1.2, pk))
        s.rock = rock = np.clip(smooth(0.72, 1.05, slope + 0.5 * (n2 - 0.5)) + smooth(line + 0.5, line + 1.6, H + 1.2 * (n1 - 0.5)) * (pk > 0.2), 0, 1)
        rock = s.rock = rock * np.maximum(smooth(1.5, 3.5, s.near), smooth(0.05, 0.3, pk + s.parts['wall']))  # берег реки не скала, а галька и земля
        C = mix(C, stone, rock)
        scree = np.maximum(smooth(0.42, 0.62, slope + 0.25 * (n2 - 0.5)) * smooth(line, line + 0.8, H), smooth(0.15, 0.5, s.parts['talus'] + 0.5 * (n1 - 0.5))) * (1 - rock)
        C = mix(C, mix(hx('#5f5a53'), hx('#aaa091'), np.clip(1.6 * n2 - 0.3, 0, 1)), 0.9 * scree)
        s.scree = scree
        s.wood *= 1 - 0.8 * smooth(0.3, 0.7, s.parts['talus'])
        # снег лежит в лощинах и на пологом, рёбра и стены голые. Край снега рваный
        soft = gaussian_filter(H, 2.5)
        dent, lean = H - gaussian_filter(H, 6), np.hypot(np.gradient(soft, axis=1) / np.gradient(X, axis=1), np.gradient(soft, axis=0) / np.gradient(Y, axis=0))
        hold = 0.55 * lean + 0.45 * slope + 2.5 * dent - 0.5 * s.gully + 0.5 * (n2 - 0.5)
        s.snow = snow = smooth(3.3, 4.0, H + 1.5 * (n1 - 0.5) + 0.5 * (n2 - 0.5) - 0.5 * (s.sunny - 0.4) + 0.5 * s.gully) * smooth(1.5, 1.1, hold) * (pk > 0.5)
        C = mix(C, hx('#f1f4fa'), snow)
        # лёд: голубые трещины поперёк языка, по краям и посередине полосы камней
        crack = smooth(0.1, 0.8, np.sin(s.along * 95 - 6 * s.across ** 2 + 7 * fbm(s.across * 2, s.along * 9, 171, 3))) * smooth(0.1, 0.3, s.along) * (0.5 + 0.5 * smooth(0.35, 0.6, fbm(s.along * 7, s.across, 172, 3)))
        dirt = np.maximum(smooth(0.66, 0.9, s.across + 0.3 * (n2 - 0.5)), 0.8 * smooth(0.09, 0.0, np.abs(s.across - 0.32 - 0.12 * (n1 - 0.5)))) * smooth(0.2, 0.6, s.along)
        frost = mix(mix(hx('#d3e7f3'), hx('#3e88b8'), 0.9 * crack), hx('#67635e'), 0.85 * dirt)
        C = mix(C, frost, s.ice * smooth(0.02, 0.3, s.along))
        # ручьи в горах, галька у воды и мокрый край
        C = mix(C, hx('#9fbcc4'), 0.8 * smooth(0.93, 1.0, s.gully) * (1 - snow) * (1 - s.ice) * (slope < 0.9))
        C = mix(C, hx('#a69c8a') * (0.55 + 0.9 * n2)[..., None], smooth(0.75, 0.25, water) * smooth(40, 26, Y))
        s.gravel = smooth(0.75, 0.25, water) * smooth(40, 26, Y) * (H > s.level)
        s.moss = rock * smooth(0.5, 0.15, s.sunny) * (pk < 0.5) * smooth(0.4, 0.6, n1)  # на стене в тени мох
        C = mix(C, hx('#4f4a40'), 0.6 * smooth(0.12, -0.05, H - s.level) * smooth(0.8, 0.3, water))
        s.white = np.maximum(snow, s.ice)
        s.C = C

    def at(s, A, u, y):
        return map_coordinates(A, [np.interp(y, s.yy, np.arange(len(s.yy))), np.interp(u, s.uu, np.arange(len(s.uu)))], order=1, mode='nearest')


def soil(grain=14.0, look=None):
    """цвет лежит в вершинах. Поверх него рисунок и рельеф: со сканов, если они есть (look), иначе шумом.
    look: что лежит на траве, скале, осыпи, гальке, снегу и во мху: (плитка, её размер в единицах сцены) или ничего"""
    m = paint('земля', 0.93)
    b = m.node_tree.nodes['Principled BSDF']
    col, mask, kind, pos = b.inputs['Base Color'].links[0].from_socket, node(m, 'Attribute'), node(m, 'Attribute'), node(m, 'NewGeometry')
    mask.attribute_name, kind.attribute_name = 'Mask', 'Kind'
    rgb, rgb2 = node(m, 'SeparateColor'), node(m, 'SeparateColor')
    wire(m, (mask.outputs['Color'], rgb.inputs[0]), (kind.outputs['Color'], rgb2.inputs[0]))
    (rock, snow, _), (scree, gravel, moss) = rgb.outputs, rgb2.outputs
    fine, mid, lay = node(m, 'TexNoise', Scale=grain * 4, Detail=3.0), node(m, 'TexNoise', Scale=grain, Detail=4.0), node(m, 'TexNoise', Scale=grain * 0.5, Detail=3.0)
    squash = node(m, 'VectorMath')  # пласты: шум растянут вдоль земли и сжат по высоте
    squash.operation = 'MULTIPLY'
    squash.inputs[1].default_value = (0.12, 0.12, 2.4)
    for n in (fine, mid, squash):
        wire(m, (pos.outputs['Position'], n.inputs[0]))
    wire(m, (squash.outputs[0], lay.inputs['Vector']))
    grit = calc(m, 'ADD', calc(m, 'MULTIPLY', fine.outputs[0], 0.5), calc(m, 'MULTIPLY', mid.outputs[0], 0.5))
    stone = calc(m, 'ADD', calc(m, 'MULTIPLY', lay.outputs[0], 0.6), calc(m, 'MULTIPLY', grit, 0.4))
    tex = calc(m, 'ADD', calc(m, 'MULTIPLY', rock, calc(m, 'SUBTRACT', stone, grit)), grit)
    gain = calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', 1, calc(m, 'MULTIPLY', snow, 0.9)), calc(m, 'ADD', 0.5, calc(m, 'MULTIPLY', rock, 0.45)))
    val = calc(m, 'ADD', 1, calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', tex, 0.5), calc(m, 'MULTIPLY', gain, 2)))
    high, power = tex, calc(m, 'MULTIPLY', gain, 0.9)
    if look and have(*[v[0] for v in look.values() if v]):
        from valley.scans import tile
        wall = node(m, 'CombineXYZ')  # стена стоит лицом к зрителю: плитку кладём на неё спереди, как в сетке
        xyz = node(m, 'SeparateXYZ')
        wire(m, (pos.outputs['Position'], xyz.inputs[0]), (xyz.outputs[0], wall.inputs[0]), (xyz.outputs[2], wall.inputs[1]))
        val, high = None, None
        for key, weight, amount in (('grass', None, 0.8), ('scree', scree, 0.9), ('gravel', gravel, 0.9), ('rock', rock, 0.95), ('moss', moss, 0.9), ('snow', snow, 0.45)):
            if not look.get(key):
                continue
            name, size = look[key][:2]
            front = key == 'rock' and look[key][2:] == ('front',)
            c, h = tile(m, name, wall.outputs[0] if front else pos.outputs['Position'], 1 / size, 0 if front or key in ('grass', 'gravel', 'snow') else 0.3)
            if key == 'rock':  # вторая, мелкая и повёрнутая плитка прячет повтор первой
                c2, h2 = tile(m, name, wall.outputs[0] if front else pos.outputs['Position'], 2.7 / size, 0 if front else 0.3, 0.6)
                c, h = blend(m, c, c2, 0.4), calc(m, 'ADD', calc(m, 'MULTIPLY', h, 0.65), calc(m, 'MULTIPLY', h2, 0.35))
            c = blend(m, (1, 1, 1), c, amount)
            val, high = (c, h) if val is None else (blend(m, val, c, weight), calc(m, 'ADD', high, calc(m, 'MULTIPLY', weight, calc(m, 'SUBTRACT', h, high))))
        power = calc(m, 'ADD', 0.45, calc(m, 'MULTIPLY', rock, 0.55))
    shade = node(m, 'Mix', _0=1.0)
    shade.data_type, shade.blend_type = 'RGBA', 'MULTIPLY'
    bump = node(m, 'Bump', Distance=0.25 / grain)
    wire(m, (col, shade.inputs[6]), (val, shade.inputs[7]), (shade.outputs[2], b.inputs['Base Color']), (high, bump.inputs['Height']), (power, bump.inputs['Strength']), (bump.outputs[0], b.inputs['Normal']))
    wire(m, (calc(m, 'SUBTRACT', 0.95, calc(m, 'MULTIPLY', snow, 0.35)), b.inputs['Roughness']))
    return air(m)


def terrain(name, uu, yy, grain, hole=None, skirt=0, look=None):
    """hole: (u0, u1, y0, y1) место, где поверх ляжет более мелкая сетка: там эта опускается и не мешает.
    skirt: на сколько ближний край слоя уходит отвесно вниз. Когда слои разъезжаются при прокрутке, под дальним не окажется дыры в небо"""
    g = Land(uu, yy)
    H = g.H
    if skirt:
        H, g.C = H.copy(), g.C.copy()
        H[0] = -skirt
        if skirt < 0.5:
            g.C[:2] = hx('#1d1812')  # у среза это тёмная земля
        else:
            g.C[0] = g.C[1] * 0.6
    if hole:
        GU = np.broadcast_to(uu[None], g.Y.shape)
        H = H - 0.4 * smooth(hole[0], hole[0] + 0.02, GU) * smooth(hole[1], hole[1] - 0.02, GU) * smooth(hole[2], hole[2] + 0.15, g.Y) * smooth(hole[3], hole[3] - 0.15, g.Y)
    ob = grid_mesh(name, np.stack([g.X, g.Y, H], -1), g.C, soil(grain, look))
    attrs(ob, 'Mask', [g.rock.ravel(), g.white.ravel(), g.wood.ravel()])
    attrs(ob, 'Kind', [g.scree.ravel(), g.gravel.ravel(), g.moss.ravel()])
    return g
