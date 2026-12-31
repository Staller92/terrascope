"""Образцы руд для задания: кусок в руке геолога, как на музейной полке. python3 art/blender/samples.py [имя]
Каждый это два слоя: камень и то, что из него выступает. Пятна задаёт шум, поэтому стыка не видно."""
import os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fleet'))
NAMES, SIZE = sys.argv[1:], int(os.environ.get('PX', 420))
from studio import *

lin = np.linspace


def ball(n=360, m=560):
    p, q = np.meshgrid(lin(.001, np.pi - .001, n), lin(0, 2 * np.pi, m, endpoint=False), indexing='ij')
    return np.stack([np.sin(p) * np.cos(q), np.sin(p) * np.sin(q), np.cos(p)], -1)


def tri(N, f, seed, s):
    """шум по трём плоскостям: на шаре нет шва"""
    x, y, z = (N[..., i] * s for i in range(3))
    w = np.abs(N) ** 3
    w = w / w.sum(-1, keepdims=True)
    return f(x + 20, y + 20, seed) * w[..., 2] + f(y + 40, z + 40, seed + 1) * w[..., 0] + f(x + 60, z + 60, seed + 2) * w[..., 1]


def chunk(N, seed, n=26, soft=.0, stretch=(1.18, .9, .92)):
    """отколотый кусок: сходятся плоскости скола, грани чуть неровные"""
    r = np.random.default_rng(seed)
    q = r.normal(size=(n, 3))
    q /= np.linalg.norm(q, axis=1)[:, None]
    d = r.uniform(.78, 1.05, n)
    far = np.min(np.where(N @ q.T > .05, d / np.maximum(N @ q.T, .05), 9), -1)
    far = np.minimum(far, 1.25)
    far = far * (1 - soft) + soft
    far += .10 * (tri(N, fbm, seed + 3, 2.4) - .5) + .030 * (tri(N, fbm, seed + 9, 9) - .5) + .010 * (tri(N, noise, seed + 14, 34) - .5)
    return N * far[..., None] * np.array(stretch)


def skin(name, P, col, m):
    P, col = np.concatenate([P, P[:, :1]], 1), np.concatenate([col, col[:, :1]], 1)
    return grid_mesh(name, P, col, m)


def poke(N, P, mask, deep=.055, high=.05):
    """второй слой: где пятно, он выступает из камня, где нет, спрятан внутри"""
    return P + N * (-deep + (deep + high) * mask)[..., None]


def tone(a, b, t):
    return mix(hx(a), hx(b), np.clip(t, 0, 1))


def copper():
    N = ball()
    P = chunk(N, 5)
    ring = tri(N, fbm, 7, 1.7) * 13
    ring = np.abs(ring - np.floor(ring) - .5) * 2
    skin('малахит', P, tone('#063b2d', '#3cbf8b', ring * .75 + .5 * (tri(N, noise, 9, 20) - .3)), paint('малахит', .38))
    m = smooth(.53, .60, tri(N, fbm, 31, 2.3))
    skin('медь', poke(N, P, m) + N * (.03 * tri(N, noise, 2, 16) * m)[..., None], tone('#b3542a', '#ffab78', tri(N, fbm, 12, 9)), paint('медь', .24, 1))


def iron():
    N = ball()
    P = chunk(N, 11, 18)
    skin('гематит', P, tone('#33373d', '#9aa1ab', tri(N, fbm, 4, 7)), paint('гематит', .28, .9))
    m = smooth(.50, .60, tri(N, fbm, 18, 2.6))
    skin('ржавчина', poke(N, P, m, .05, .03) + N * (.03 * tri(N, noise, 6, 22) * m)[..., None], tone('#3d1408', '#a04a20', tri(N, fbm, 21, 8)), paint('ржавчина', .9))


def quartz_points(rng, n, spots, m):
    for _ in range(n):
        d = rng.normal(size=3) * [1, .6, 1] + spots
        d /= np.linalg.norm(d)
        a, L, w = d * rng.uniform(.55, .8), rng.uniform(.45, .8), rng.uniform(.07, .13)
        o = pipe([a, a + d * L * .74, a + d * L], [w, w * .95, .004], m, 6)
        for f in o.data.polygons:
            f.use_smooth = False


def gold():
    N = ball()
    P = chunk(N, 23)
    skin('кварц', P, tone('#b9ada0', '#fffaf0', tri(N, fbm, 3, 5) * 1.3 - .1), paint('кварц', .30))
    v = np.abs(tri(N, fbm, 40, 2.0) - .5)
    m = np.maximum(smooth(.035, .012, v), smooth(.60, .66, tri(N, fbm, 44, 3.2)))
    skin('золото', poke(N, P, m, .05, .055) + N * (.035 * tri(N, noise, 5, 18) * m)[..., None], tone('#d98a12', '#ffe07a', tri(N, fbm, 15, 10)), paint('золото', .20, 1))
    quartz_points(np.random.default_rng(3), 7, np.array([-.6, -.4, 1.0]), paint('кристалл', .08, 0, '#f6f1ea'))


def gem(at, r, turn, m, tall=1.12):
    """октаэдр с мелкими ступеньками роста"""
    c, s = np.cos(turn), np.sin(turn)
    ring = [(np.cos(a), np.sin(a)) for a in np.arange(4) * np.pi / 2 + turn]
    v = [(0, 0, tall), *[(x, y, .05) for x, y in ring], *[(x, y, -.05) for x, y in ring], (0, 0, -tall)]
    lean = Matrix.Rotation(.32, 3, 'Y') @ Matrix.Rotation(-.22, 3, 'X')
    v = [np.array(lean @ __import__('mathutils').Vector(p)) * r + at for p in v]
    f = [(0, 1 + i, 1 + (i + 1) % 4) for i in range(4)] + [(1 + i, 5 + i, 5 + (i + 1) % 4, 1 + (i + 1) % 4) for i in range(4)] + [(9, 5 + (i + 1) % 4, 5 + i) for i in range(4)]
    return soft(solid('алмаз', v, f, m), r * .035, 2)


def diamond():
    N = ball()
    P = chunk(N, 31, 22, .15)
    clast = smooth(.52, .62, tri(N, fbm, 8, 4.5))
    skin('кимберлит', P, mix(tone('#1f3036', '#54727a', tri(N, fbm, 4, 9)), tone('#7d8f8c', '#b8c4bd', tri(N, fbm, 5, 11)), clast * .30), paint('кимберлит', .78))
    glass = paint('алмаз', .03, 0, '#a9dcf5', '#8fd4ff', .07)
    b = glass.node_tree.nodes['Principled BSDF']
    b.inputs['Transmission Weight'].default_value, b.inputs['IOR'].default_value = .35, 2.1
    gem(np.array([-.06, -.86, .12]), .50, .5, glass)
    gem(np.array([.62, -.66, -.36]), .19, 1.1, glass)
    gem(np.array([-.66, -.60, -.42]), .15, .2, glass)
    red = paint('пироп', .08, 0, '#a00d1e')
    for x, z, r in ((.52, .44, .09), (-.62, .36, .075), (.25, -.62, .085), (.86, .10, .06), (-.20, .72, .06)):
        spun((x, -.72 + .25 * abs(x), z), [(-r, .01), (-r * .7, r * .7), (0, r), (r * .7, r * .7), (r, .01)], red, 'y', 20)


def oil():
    N = ball()
    P = chunk(N, 43, 20, .25)
    pore = smooth(.44, .30, tri(N, noise, 6, 15))
    skin('песчаник', P - N * (.035 * pore)[..., None], mix(tone('#6d4a2a', '#c99a5e', tri(N, fbm, 4, 8)), hx('#120c08'), pore * .9), paint('песчаник', .85))
    low = smooth(.25, -.55, N[..., 2] + .9 * (tri(N, fbm, 17, 1.6) - .5))
    m = np.maximum(low, smooth(.56, .62, tri(N, fbm, 19, 2.6)))
    tar = paint('нефть', .03, 0, '#040303')
    tar.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 1
    skin('нефть', poke(N, P, m, .06, .035), tone('#050403', '#0d0a08', N[..., 2]), tar)
    for x, y, L, r in ((-.42, -.36, .46, .10), (.18, -.52, .72, .13), (.62, -.20, .34, .085)):  # капли
        z = -.62
        t = lin(0, 1, 24)
        pipe([(x, y, z - L * k) for k in t], r * np.interp(t, [0, .25, .62, .85, .97, 1], [1.5, .75, .55, 1.15, .7, .02]), tar, 20)


def uranium():
    N = ball()
    bud = tri(N, lambda x, y, s: np.minimum(cells(x, y, s)[0], .8), 4, 4.2)
    P = chunk(N, 52, 24, .3) - N * (.16 * bud)[..., None]
    skin('смолка', P, tone('#0e1011', '#4b5250', .9 - bud), paint('смолка', .22, .35))
    m = smooth(.50, .57, tri(N, fbm, 23, 2.7))
    crust = paint('охра', .75)
    skin('охра', poke(N, P, m, .05, .035) + N * (.05 * tri(N, noise, 6, 20) * m)[..., None], tone('#9c8a08', '#f7ea3a', tri(N, fbm, 21, 9) * 1.3 - .1), crust)


for make in (copper, iron, gold, diamond, oil, uranium):
    if NAMES and make.__name__ not in NAMES:
        continue
    s = scene(clear=True)
    w = s.world
    w.use_nodes = True
    env = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(LIGHT)
    w.node_tree.links.new(env.outputs[0], w.node_tree.nodes['Background'].inputs[0])
    w.node_tree.nodes['Background'].inputs[1].default_value = .7
    make()
    sun((-.7, -.62, .62), '#ffd6a8', 5.0)
    sun((.9, -.1, .2), '#8fb6ff', 2.4)
    camera((0, -12, 0), 2.85)
    s.cycles.transparent_max_bounces = 12
    tmp = os.path.join(TMP, f'sample-{make.__name__}.png')
    render(tmp, SIZE, SIZE, int(os.environ.get('SAMPLES', 64)))
    save(f'sample/{make.__name__}.webp', film(tmp), 90)
