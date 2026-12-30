"""Бесшовные плитки пород со светом из утверждённого кадра.
python3 art/blender/rocks.py              все породы
python3 art/blender/rocks.py clay sand    только эти
Каждая порода это одна функция: переделать песчаник значит поправить sand и запустить её одну."""
from cine import *

NAMES = sys.argv[1:]
WIDE, STEP, PX = 1024, float(os.environ.get('STEP', 0.7)), float(os.environ.get('PX', 2))  # метров в плитке, шаг сетки, точек на метр


def soil(x, z, f, b):  # чёрный дёрн, ниже суглинок с камнями
    p, _, pw = cells(x / 19 + 0.5 * f, z / 13, 31)
    p2, _, pq = cells(x / 9, z / 7 + 0.5 * f, 32)
    stone = np.maximum((pw > 0.84) * smooth(0.42, 0.3, p), 0.7 * (pq > 0.86) * smooth(0.36, 0.24, p2))
    c = mix(hx('#22160e'), hx('#5a3f2c'), np.clip(smooth(3, 26, z) + 0.9 * (f - 0.5), 0, 1))
    return mix(c, hx('#8a7a66') * (0.3 + 0.7 * pw)[..., None], 0.8 * stone), 7 * f + 5 * stone + 3 * noise(x / 4, z / 4, 33), 0.3 + 0 * x


def clay(x, z, f, b):  # сырая, комьями, с усадочными трещинами
    h, e, w = chips((x + 14 * f) / 19, z / 17, 41)
    cr = smooth(0.07, 0, np.abs(noise(x / 19 + 1.6 * noise(x / 30, z / 30, 7), z / 34, 42) - 0.5)) * (f > 0.47)
    c = mix(hx('#43221c'), hx('#8c5443'), np.clip(0.1 + 0.5 * b + 0.35 * w + 0.5 * (f - 0.5), 0, 1))
    return c * (1 - 0.5 * cr)[..., None], 10 * b + 4.5 * h + 6 * f + 3 * noise((x + 20 * f) / 14, z / 70, 44) - 6 * cr, 0.75 * smooth(0.42, 0.6, fbm(x / 60, z / 60, 43))


def sand(x, z, f, b):  # косые пачки, ржавые полосы, промоины
    n = np.floor((z + 12 * noise(x / 150, z / 70, 50)) / 34)
    q = z + (hash2(n, n * 0, 54) - 0.35) * 0.55 * x + 9 * noise(x / 80, z / 50, 51)
    bed, thin, iron = noise(x / 300, q / 5.2, 52), noise(x / 90, q / 2.1, 55), smooth(0.62, 0.8, noise(x / 260, q / 15, 56))
    h, e, w = chips((x + 12 * f) / 44, (q + 8 * f) / 19, 57)
    c = mix(hx('#83603a'), hx('#ccab78'), np.clip(0.05 + 0.5 * bed + 0.3 * thin + 0.25 * w, 0, 1))
    return mix(c, hx('#8a4a22'), 0.5 * iron), 5 * bed + 2 * thin + 7 * h + 10 * b + 2 * noise((x + 26 * f) / 13, z / 90, 58), 0 * x


def shale(x, z, f, b):  # тонкие листы с рваной кромкой
    q = z + 9 * noise(x / 150, z / 90, 61)
    l1, l2 = noise(x / 170, q / 6.5, 62), noise(x / 50, q / 2.4, 63)
    h, e, w = chips((x + 16 * f) / 52, q / 8.5, 64, 0.5)
    c = mix(hx('#272d39'), hx('#8b93a3'), np.clip(0.02 + 0.45 * l1 + 0.25 * l2 + 0.25 * w, 0, 1))
    return mix(c, hx('#7d4a26'), 0.35 * smooth(0.7, 0.84, noise(x / 210, q / 9, 65))), 9 * l1 + 4 * l2 + 8 * h + 8 * b, 0.7 * smooth(0.46, 0.6, fbm(x / 80, z / 40, 66))


def lime(x, z, f, b):  # толстые пласты, редкие швы, потёки
    q = z + 10 * noise(x / 170, z / 120, 71) + 5 * f
    t = q / 44 + 0.9 * noise(x / 420, 0 * x, 72)
    t = t + 0.3 * np.sin(2.3 * t)
    n, fr = np.floor(t), t - np.floor(t)
    hb = hash2(n, n * 0, 73)
    s = x / (150 + 90 * hb) + 7 * hb + 0.3 * noise(z / 14, x / 40, 74) + (hb - 0.5) * z / 90
    j, fj = np.floor(s), s - np.floor(s)
    w = hash2(j, n, 75)
    seam = smooth(0.10, 0.015, np.minimum(fr, 1 - fr)) * smooth(0.3, 0.6, noise(x / 75, n * 7.3, 79))
    joint = smooth(0.02, 0, np.minimum(fj, 1 - fj)) * (w > 0.4)
    h1, _, w1 = chips((x + 40 * f) / 105, (q + 24 * f) / 26, 76)
    h2, _, w2 = chips((x + 14 * f) / 30, (q + 9 * f) / 9, 77)
    c = mix(hx('#77664a'), hx('#dccca9'), np.clip(0.12 + 0.25 * w + 0.3 * hb + 0.2 * w1 + 0.12 * w2 + 0.3 * (f - 0.5), 0, 1))
    c = mix(c, hx('#6a4d2e'), 0.4 * smooth(0.55, 0.8, noise((x + 30 * f) / 16, z / 110, 78)) * smooth(0.4, 0.6, b) + 0.35 * seam)
    return c, 9 * hb + 5 * w + 9 * h1 + 3 * h2 + 5 * f - 6 * seam - 6 * joint + 8 * b, 0 * x


def basalt(x, z, f, b):  # крупные острые сколы и белый кварц
    h1, _, w1 = chips((x + 20 * f) / 82, (z + 16 * f) / 60, 81)
    h2, _, w2 = chips((x + 8 * f) / 29, z / 23, 82)
    h3, _, w3 = chips(x / 11, z / 9, 83)
    vein = 0 * x
    for i, (p, q, gap) in enumerate(((0.55, 0.83, 170), (-0.8, 0.6, 230))):
        t = (x * p + z * q) / gap + 0.05 * noise(x / 30, z / 30, 84 + i)
        vein = np.maximum(vein, smooth(2.4, 0.9, np.abs(t - np.floor(t) - 0.5) * gap + 2.5 * (f - 0.5)) * smooth(0.45, 0.6, noise(x / 90, z / 90, 86 + i)))
    c = mix(hx('#1b1c23'), hx('#6d707e'), np.clip(0.05 + 0.35 * w1 + 0.3 * w2 + 0.2 * w3 + 0.2 * (f - 0.5), 0, 1))
    return mix(c, hx('#b9b4aa'), 0.45 * vein), 24 * h1 + 12 * h2 + 4 * h3 + 12 * b, 0.55 + 0.35 * w2


ROCKS = {'soil': (soil, 128, False), 'clay': (clay, 256, True), 'sand': (sand, 256, True), 'shale': (shale, 512, True), 'lime': (lime, 512, True), 'basalt': (basalt, 512, True)}  # высота плитки, повтор вниз


def woven(fields, nx, nz, mx, mz, seed):
    """шов: край плитки переходит в начало по рваной линии, а не полосой"""
    H, W = nz + mz, nx + mx
    gx, gz = np.meshgrid(np.arange(W), np.arange(H))
    rag = 0.45 * (fbm(gx * STEP / 26, gz * STEP / 26, seed) - 0.5)
    out = []
    for a in fields:
        a = a if a.ndim == 3 else a[..., None]
        if mz:
            t = smooth(0.25, 0.75, gz[:mz] / mz + rag[:mz])[..., None]
            a = np.concatenate([a[nz:] * (1 - t) + a[:mz] * t, a[mz:nz]])
        t = smooth(0.25, 0.75, gx[:nz, :mx] / mx + rag[:nz, :mx])[..., None]
        out.append(np.concatenate([a[:nz, nx:] * (1 - t) + a[:nz, :mx] * t, a[:nz, mx:nx]], 1).squeeze())
    return out


def bake(name, recipe, wide, tall, down, folder, power=5.6, macro=16):
    """recipe отдаёт цвет, рельеф в метрах, сырость и, если есть, металл и свечение"""
    nx, nz = round(wide / STEP), round(tall / STEP)
    mx, mz = nx // 4, nz // 4 if down else 0
    x, z = np.meshgrid(np.arange(nx + mx) * STEP, np.arange(nz + mz) * STEP)
    col, rel, wet, *more = recipe(x, z, fbm(x / 10, z / 10, 11), fbm(x / 130, z / 80, 23))
    rel = rel + macro * (fbm(x / 210 + 0.25 * z / 210, z / 520, 21, 3) - 0.5)
    metal, glow = more if more else (0 * x, 0 * x)
    col, rel, wet, metal, glow = woven([col, rel, wet, metal, glow], nx, nz, mx, mz, 7)
    pad = round(45 / STEP)  # поля, чтобы тени у края были настоящими
    P = lambda a: np.pad(np.pad(a, ((0, 0), (pad, pad)) + ((0, 0),) * (a.ndim - 2), 'wrap'), ((pad, pad),) + ((0, 0),) * (a.ndim - 1), 'wrap' if down else 'edge')
    col, rel, wet, metal, glow = map(P, (col, rel, wet, metal, glow))
    cav = np.clip(rel - gaussian_filter(rel, 5.6 / STEP), -12, 12) * 0.045 + np.clip(rel - gaussian_filter(rel, 21 / STEP), -20, 20) * 0.013
    ledge = smooth(0.5, 1.8, gaussian_filter(np.gradient(rel, axis=0) / STEP, 0.8))
    col = mix(col, col * 0.55 + hx('#d9c3a0') * 0.33, 0.45 * ledge * (1 - np.clip(wet, 0, 1)) * (metal < 0.05))
    grain = np.random.default_rng(3).normal(size=rel.shape)
    col = col * (np.clip(1 + cav, 0.3, 1.45) * np.clip(1 + 0.13 * grain, 0.6, 1.5))[..., None]

    s = scene()
    m = paint(name)
    b = m.node_tree.nodes['Principled BSDF']
    mat, sp, rough = node(m, 'VertexColor'), node(m, 'SeparateColor'), node(m, 'MapRange', _1=0, _2=1.25, _3=0.93, _4=0.12)
    mat.layer_name, base = 'Mat', next(n for n in m.node_tree.nodes if getattr(n, 'layer_name', '') == 'Col')
    wire(m, (mat.outputs[0], sp.inputs[0]), (sp.outputs[0], rough.inputs[0]), (rough.outputs[0], b.inputs['Roughness']), (sp.outputs[1], b.inputs['Metallic']), (sp.outputs[2], b.inputs['Emission Strength']), (base.outputs[0], b.inputs['Emission Color']))
    X, Z = np.meshgrid(np.arange(-pad, nx + pad) * STEP, np.arange(-pad, nz + pad) * STEP)
    ob = grid_mesh(name, np.stack([X, -rel, -Z], -1) / U, col, m)
    attrs(ob, 'Mat', (wet, metal, glow))
    sun((-0.66, -0.52, 0.54), '#ffd2a0', power)
    camera(((wide - STEP) / 2 / U, -5, -(tall - STEP) / 2 / U), max(wide, tall) / U)
    tmp = os.path.join(TMP, f'tile-{name}.png')
    render(tmp, round(wide * PX), round(tall * PX), 24)
    save(f'{folder}/{name}.webp', film(tmp)[..., :3])
    if folder == 'ore':  # на руду лампа бура не светит: рельеф не нужен
        return
    # рельеф для живого света бура: наклон в красном и зелёном, высота в синем
    g = gaussian_filter(rel, 0.8 / STEP)
    core = (slice(pad, pad + nz), slice(pad, pad + nx))
    dx, dz, h = (np.gradient(g, axis=1) / STEP)[core], (np.gradient(g, axis=0) / STEP)[core], (rel - gaussian_filter(rel, 30 / STEP))[core]
    n = np.sqrt(1 + dx**2 + dz**2)
    r = np.stack([0.5 - 0.5 * dx / n, 0.5 - 0.5 * dz / n, np.clip(0.5 + h / 40, 0, 1)], -1)
    save(f'{folder}/{name}-relief.webp', np.asarray(Image.fromarray((r * 255).astype(np.uint8)).resize((round(wide * PX / 2), round(tall * PX / 2)), Image.LANCZOS)) / 255, 82)


if __name__ == '__main__':
    for name, (recipe, tall, down) in ROCKS.items():
        if not NAMES or name in NAMES:
            bake(name, recipe, WIDE, tall, down, 'rock')
