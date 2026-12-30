"""Деревья, кусты, камни, трава. Формы разные, цвет у каждого экземпляра свой. fog вешает на материал дымку."""
import bmesh

from cine import *


def plant(fog, name, verts, faces, shade, tint=0.03, smooth_shade=False):
    m = fog(paint(name, 0.9), tint)
    o = solid(name, verts, faces, m, smooth_shade)
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.concatenate([np.array(shade), np.ones((len(verts), 1))], 1).reshape(-1).astype(np.float32))
    o.hide_render = True
    return o.data


def spruce(i, fog):
    """ель из отдельных лап: ствол виден, ярусы рваные, макушка тонкая"""
    r = np.random.default_rng(100 + i)
    v, f, c = [(0.012, 0, -0.05), (-0.008, 0.011, -0.05), (-0.008, -0.011, -0.05), (0, 0, 0.97)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], [hx('#4a3626')] * 4
    dark, tip, rows, fat, lean = hx(['#16281a', '#1d3020', '#22341b'][i % 3]), hx(['#4d6b35', '#5d7440', '#6f7d3d'][i % 3]), 13 + i % 5, 0.19 + 0.026 * (i % 4), r.normal(0, 0.03, 2)
    for j in range(rows):
        z = 0.07 + 0.05 * (i % 3) + (0.9 - 0.05 * (i % 3)) * (j / rows) ** 0.92
        w = fat * (1 - z) ** 0.75 * (0.7 + 0.55 * r.random()) + 0.012
        for a in np.arange(8 if j < rows * 0.7 else 5) * (2 * np.pi / (8 if j < rows * 0.7 else 5)) + r.random() * 6:
            if r.random() < 0.1:
                continue
            q, a, d = w * (0.6 + 0.65 * r.random()), a + r.normal(0, 0.2), 0.35 + 0.3 * r.random()
            ax, ay, k = np.cos(a), np.sin(a), len(v)
            ox, oy = lean * z
            v += [(ox, oy, z + 0.03), (ox + ax * q * 0.55 - ay * q * 0.34, oy + ay * q * 0.55 + ax * q * 0.34, z - q * d * 0.75), (ox + ax * q, oy + ay * q, z - q * d * 0.8), (ox + ax * q * 0.55 + ay * q * 0.34, oy + ay * q * 0.55 - ax * q * 0.34, z - q * d * 0.75)]
            f += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
            c += [dark, mix(dark, tip, 0.5), tip * (0.8 + 0.5 * r.random()), mix(dark, tip, 0.5)]
    return plant(fog, f'ель {i}', v, f, c)


def ball(r, n=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=n, radius=1)
    v, f = np.array([q.co for q in bm.verts]), [[q.index for q in p.verts] for p in bm.faces]
    bm.free()
    return v * (0.72 + 0.56 * r.random(len(v)))[:, None], f


def leafy(i, fog):
    """берёза или осина: крона из комков листвы"""
    r = np.random.default_rng(200 + i)
    v, f, c = [(0.018, 0, -0.05), (-0.01, 0.014, -0.05), (-0.01, -0.014, -0.05), (0, 0, 0.8)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], [hx('#b5a996')] * 4
    lo, hi = hx(['#323f1a', '#474418'][i % 2]), hx(['#7a8a3a', '#978f3c'][i % 2])
    for _ in range(9):
        z = 0.32 + 0.6 * r.random()
        w, a, s = 0.2 * np.sin(np.pi * np.clip(z - 0.12, 0, 1)) * r.random() ** 0.5, 6.3 * r.random(), 0.075 + 0.05 * r.random()
        b, bf = ball(r)
        b = b * s * [1, 1, 1.15] + [w * np.cos(a), w * np.sin(a), z]
        f += [[q + len(v) for q in p] for p in bf]
        c += list(mix(lo, hi, np.clip((b[:, 2] - z) / s * 0.5 + 0.5, 0, 1)))
        v += list(map(tuple, b))
    return plant(fog, f'листва {i}', v, f, c, 0.02)


def bush(i, fog):
    r = np.random.default_rng(500 + i)
    v, f, c = [], [], []
    for _ in range(4):
        b, bf = ball(r)
        b = b * r.uniform(0.35, 0.6) * [1, 1, 0.75] + [r.normal(0, 0.4), r.normal(0, 0.4), 0.3]
        f += [[q + len(v) for q in p] for p in bf]
        c += list(mix(hx('#28341a'), hx(['#56682f', '#6c6c34', '#4a5c30'][i % 3]), np.clip(b[:, 2] * 1.2, 0, 1)))
        v += list(map(tuple, b))
    return plant(fog, f'куст {i}', v, f, c, 0.03)


def boulder(i, fog):
    r = np.random.default_rng(300 + i)
    v, f = ball(r)
    v = np.sign(v) * np.abs(v) ** 0.8 * [1, 0.75, 0.6]
    return plant(fog, f'камень {i}', v, f, mix(hx('#5b534b'), hx('#a59784'), np.clip(v[:, 2] + 0.4 + 0.3 * r.random(len(v)), 0, 1)), 0.01)


def tuft(i, fog):
    r = np.random.default_rng(400 + i)
    v, f, c = [], [], []
    for _ in range(16):
        a, h, k, x, y = 6.3 * r.random(), 0.5 + 0.5 * r.random(), len(v), *(r.normal(0, 0.3, 2))
        bx, by, w = np.cos(a) * 0.35 * h, np.sin(a) * 0.35 * h, 0.09
        v += [(x - w, y, -0.1), (x + w, y, -0.1), (x + bx, y + by, h)]
        f += [(k, k + 1, k + 2)]
        c += [hx('#39431c'), hx('#39431c'), hx(['#8f9446', '#a99a52', '#748a3e'][i % 3])]
    return plant(fog, f'трава {i}', v, f, c, 0.02)
