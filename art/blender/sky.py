"""Небо и отдельно облака: в игре облака медленно плывут. python3 art/blender/sky.py
Небо 4000x520 м, облака 5000x520 м и повторяются по кругу."""
from cine import *

SCALE = float(os.environ.get('SCALE', 0.6))  # точек на метр
HALF, HORIZON = 10.0, 2.1


def sheet(name, wide, c, alpha=None):
    """картинка на щите перед камерой: так цвет проходит ту же плёнку, что и горы"""
    s = scene(clear=alpha is not None)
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
    tmp = os.path.join(TMP, f'land-{name}.png')
    render(tmp, w, h, 1)
    p = film(tmp)
    if alpha is None:
        return save(f'land/{name}.webp', p[..., :3], 97)
    p[..., 3] = alpha[::-1]
    save(f'land/{name}.webp', p, 90)


def field(wide):
    w, h = round(wide * SCALE), round(520 * SCALE)
    x, z = np.meshgrid((np.arange(w) + 0.5) / w * wide / U, (np.arange(h) + 0.5) / h * 5.2)
    return x, z - HORIZON


x, v = field(4000)
u = (x - 20) / HALF
glow = np.exp(-np.hypot(u + 1.15, (v - 0.5) * 0.36) * 1.9)
c = mix(hx('#f0bd84'), hx('#8fb0c6'), smooth(0.1, 1.2, v))
c = mix(c, hx('#2d5c8c'), smooth(0.7, 2.9, v))
c = mix(c, hx('#ffb04f'), np.clip(1.2 * glow, 0, 0.95))
bars = smooth(0.56, 0.74, fbm(u * 1.7 + 2, v * 7 + 0.5 * u, 175, 6)) * smooth(0.55, 0.9, v) * smooth(2.7, 1.6, v)
c = mix(c, mix(hx('#f3cdb4'), hx('#ffd08a'), np.clip(2 * glow, 0, 1)), 0.4 * bars)
sheet('sky', 4000, c)


def puffs(u, v):
    """кучевые облака: круглые клубы трёх размеров поверх общей гряды"""
    a, b = u * 5.6 + 0.25 * fbm(u * 9, v * 5, 171), v * 2.6 + 0.25 * fbm(u * 9, v * 5, 172)
    lump = sum(w * np.clip(1 - cells(a * k, b * k * 1.15, 173 + i)[0], 0, 1) for i, (k, w) in enumerate(((1, 0.5), (2.3, 0.3), (5.1, 0.17), (10.7, 0.09))))
    mass = fbm(u * 2.1 + 5, v * 0.5 + 2, 174, 3)
    return lump + 1.6 * (mass - 0.5) - 0.30 * np.abs(v - 0.95) ** 1.4 - 0.5 * smooth(0.55, 0.2, v) - 0.5 * smooth(2.0, 2.7, v)


x, v = field(5800)
u = x / HALF
d, d2 = puffs(u, v), puffs(u - 0.035, v + 0.07)
a, lit = 0.92 * smooth(0.52, 0.66, d), np.clip(0.55 + (d - d2) * 2.6, 0, 1) * (0.6 + 0.4 * smooth(0.2, 1.3, v))
c = mix(hx('#8a90ab'), hx('#fff0dc'), lit)
n, over = round(5000 * SCALE), a.shape[1] - round(5000 * SCALE)
t = smooth(0, 1, np.arange(over) / over)[None]
a[:, :over] = a[:, n:] * (1 - t) + a[:, :over] * t
c[:, :over] = c[:, n:] * (1 - t[..., None]) + c[:, :over] * t[..., None]
sheet('clouds', 5000, c[:, :n], a[:, :n])
