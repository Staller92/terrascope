"""Небо и облака в том же свете: солнце низко слева. Размеры как у sky.py: небо 4000x520 м, облака 5000x520 м по кругу."""
from valley.world import *

SCALE = 0.6  # точек на метр


def sheet(name, wide, c, keep, alpha=None):
    """картинка на щите перед камерой: так цвет проходит ту же плёнку, что и горы"""
    scene(clear=alpha is not None)
    h, w = c.shape[:2]
    img = bpy.data.images.new(name, w, h, float_buffer=True, alpha=True)
    img.colorspace_settings.name = 'Linear Rec.709'
    img.pixels.foreach_set(np.concatenate([c, np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    m = paint(name, 1, 0, '#000000')
    o = solid(name, [(0, 0, 0), (wide / U, 0, 0), (wide / U, 0, 5.2), (0, 0, 5.2)], [(0, 1, 2, 3)], m)
    o.data.uv_layers.new(name='uv').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
    tex, em = node(m, 'TexImage'), node(m, 'Emission', Strength=1.0)
    tex.image = img
    wire(m, (tex.outputs[0], em.inputs[0]), (em.outputs[0], m.node_tree.nodes['Material Output'].inputs[0]))
    camera((wide / 2 / U, -5, 2.6), wide / U)
    tmp = os.path.join(TMP, f'valley-{name}.png')
    render(tmp, w, h, 1)
    p = film(tmp)
    if alpha is None:
        return keep(name, p[..., :3], 97)
    p[..., 3] = alpha[::-1]
    keep(name, p, 90)


def field(wide, fine=1):
    w, h = round(wide * SCALE) * fine, round(520 * SCALE) * fine
    x, z = np.meshgrid((np.arange(w) + 0.5) / w * wide / U, (np.arange(h) + 0.5) / h * 5.2)
    return x, z - HORIZON


def sky(keep):
    x, v = field(4000)
    u = (x - CX) / HALF
    glow = np.exp(-np.hypot(u + 1.25, (v - 0.45) * 0.42) * 1.7)
    c = mix(hx('#f2c595'), hx('#9dbdd0'), smooth(0.05, 1.15, v + 0.25 * glow))
    c = mix(c, hx('#3d6ea6'), smooth(0.8, 3.0, v))
    c = mix(c, hx('#ffb65c'), np.clip(1.25 * glow, 0, 0.95))
    c = mix(c, hx('#fff1c4'), np.clip(np.exp(-np.hypot(u + 1.32, (v - 0.5)) * 7.5), 0, 0.9))  # само солнце за дымкой
    # перистые: тонкие вытянутые пряди высоко, у солнца розовые
    wisp = fbm(u * 1.1 + 3 + 0.35 * fbm(u * 2, v * 3, 176, 3), v * 6.5 - 0.55 * u, 175, 6)
    wisp = smooth(0.58, 0.82, wisp + 0.12 * fbm(u * 9, v * 30 - 2 * u, 177, 3)) * smooth(0.8, 1.5, v) * smooth(3.0, 2.2, v)
    c = mix(c, mix(hx('#e6e3ea'), hx('#ffc98a'), np.clip(2.4 * glow, 0, 1)), 0.42 * wisp)
    sheet('sky', 4000, c, keep)


def heap(u, v):
    """кучевые: клубы пяти размеров на общей гряде, низ ровный, верх кудрявый. Ответ: толща облака, внутри тоже рельефная"""
    a, b = u * 5.2 + 0.3 * fbm(u * 8, v * 5, 171), v * 2.7 + 0.3 * fbm(u * 8, v * 5, 172)
    lump = sum(w * np.clip(1 - cells(a * k, b * k * 1.1, 173 + i)[0], 0, 1) ** 1.5 for i, (k, w) in enumerate(((1, 0.55), (2.3, 0.34), (5.1, 0.2), (11.3, 0.11), (23, 0.06))))
    mass = fbm(u * 1.7 + 5, v * 0.45 + 2, 174, 3)
    base = 0.78 + 0.5 * fbm(u * 0.9, 0 * u, 178, 2)  # на какой высоте у гряды дно
    return lump + 1.25 * (mass - 0.5) - 0.3 * np.abs(v - base - 0.32) ** 1.3 - 1.4 * smooth(base + 0.1, base - 0.08, v) - 0.5 * smooth(2.0, 2.7, v) - 0.44


def clouds(keep):
    fine = 2
    x, v = field(5800, fine)
    d = heap(x / HALF, v)
    n, over = round(5000 * SCALE) * fine, d.shape[1] - round(5000 * SCALE) * fine
    f = smooth(0, 1, np.arange(over) / over)[None]
    d[:, :over] = d[:, n:] * (1 - f) + d[:, :over] * f  # края сходятся: облака плывут по кругу
    d = d[:, :n]
    t = np.clip(d / 0.16, 0, 3.5)
    # солнце слева и невысоко: у каждого клуба левый бок светлый, правый в тени, и клубы затеняют друг друга
    side = np.clip(0.5 + 3.4 * (d - np.roll(np.roll(d, 10 * fine, axis=1), -3 * fine, axis=0)), 0, 1)
    shade = sum(np.roll(np.roll(t, k * 3 * fine, axis=1), -k * fine, axis=0) * 0.93 ** k for k in range(1, 40))
    lit = side * (0.25 + 0.75 * np.exp(-0.14 * shade))
    deep = 1 - np.exp(-0.5 * t)  # в толще темнее
    c = mix(mix(hx('#b7c0d6'), hx('#69708f'), deep), hx('#fff3e0'), np.clip(1.25 * lit, 0, 1))
    a = 0.95 * (1 - np.exp(-2.6 * t))
    h, w = a.shape[0] // fine, a.shape[1] // fine
    small = lambda q: q.reshape(h, fine, w, fine, *q.shape[2:]).mean((1, 3))
    a2 = small(a)
    sheet('clouds', 5000, small(c * a[..., None]) / np.maximum(a2, 1e-4)[..., None], keep, a2)
