"""Вода: река с перекатами и пеной, ручей от водопада, озеро, сам водопад и водяная пыль над ним."""
from valley.air import *


def wet(name, rough=0.07, ripple=0.12):
    """вода: цвет из вершин, гладь отражает небо, пена шершавая. В Mask лежит пена"""
    m = paint(name, rough)
    b, mask, pos = m.node_tree.nodes['Principled BSDF'], node(m, 'Attribute'), node(m, 'NewGeometry')
    b.inputs['IOR'].default_value, mask.attribute_name = 1.33, 'Mask'
    foam = node(m, 'SeparateColor')
    wave, stretch, bump = node(m, 'TexNoise', Scale=26.0, Detail=3.0), node(m, 'VectorMath'), node(m, 'Bump', Distance=0.01)
    stretch.operation = 'MULTIPLY'
    stretch.inputs[1].default_value = (0.35, 1.0, 1.0)
    wire(m, (mask.outputs['Color'], foam.inputs[0]), (pos.outputs['Position'], stretch.inputs[0]), (stretch.outputs[0], wave.inputs['Vector']), (wave.outputs[0], bump.inputs['Height']))
    wire(m, (calc(m, 'ADD', ripple, calc(m, 'MULTIPLY', foam.outputs[0], 0.6)), bump.inputs['Strength']), (bump.outputs[0], b.inputs['Normal']), (calc(m, 'ADD', rough, calc(m, 'MULTIPLY', foam.outputs[0], 0.7)), b.inputs['Roughness']))
    return air(m)


def stream(xy, width, level, seed, m, y0=0, y1=99):
    """лента воды по руслу: шире русла, остальное закроет берег. Где уклон крут, там перекат и пена"""
    ok = (xy[:, 1] > y0) & (xy[:, 1] < y1)
    xy, width, level = xy[ok], width[ok], level[ok]
    t = np.gradient(xy, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    q, half = np.linspace(-1, 1, 30)[None], width[:, None] / 2 + 0.8
    wx, wy = xy[:, :1] + t[:, 1:] * q * half, xy[:, 1:] - t[:, :1] * q * half
    run = np.cumsum(np.r_[0, np.hypot(*np.diff(xy, axis=0).T)])[:, None]
    steep = smooth(0.03, 0.10, -np.gradient(level) / np.maximum(np.gradient(run[:, 0]), 1e-3))[:, None]
    rapid = np.clip(smooth(0.42, 0.62, noise(run / 2.1 + 0 * q, 0 * run + 0 * q, seed)) + steep, 0, 1)
    side = q * half / (width[:, None] / 2)  # ±1 на краю русла
    foam = smooth(0.62, 0.8, fbm(run / 0.45 + 0 * q, side * 4 + noise(run * 1.5, 0 * run, seed + 2), seed + 1, 4) + 0.2 * rapid - 0.12 + 0.1 * np.clip(np.abs(side), 0, 1) ** 4)
    wave = 0.02 * (fbm(run / 0.22 + 0 * q, side * 6, seed + 3, 3) - 0.5) * (0.4 + 1.6 * rapid)
    c = mix(mix(hx('#0e4450'), hx('#3d8f8f'), np.clip(np.abs(side), 0, 1) ** 2 + 0 * run), hx('#f3f6f2'), foam * 0.92)
    ob = grid_mesh('река', np.stack([wx, wy, level[:, None] + wave], -1), c, m)
    attrs(ob, 'Mask', [foam.ravel(), rapid.ravel(), 0 * foam.ravel()])


def pond(m):
    """озеро: ровная гладь, у берега светлее. Лист обрезан по урезу, чтобы не торчать из-под земли"""
    x, y = np.meshgrid(np.linspace(29, 57, 420), np.linspace(11.5, 26, 240))
    d = lake(x, y)
    ob = grid_mesh('озеро', np.stack([x, y, 0 * x + LAKE], -1), mix(hx('#0d3540'), hx('#3a8280'), smooth(-1.6, 0.1, d)), m)
    attrs(ob, 'Mask', [0 * x.ravel()] * 3)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[v for v, far in zip(bm.verts, (d > 0.5).ravel()) if far], context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()


def spray(name, strength=0.9):
    """водяная пыль и струи: белое, полупрозрачное, края тают. Прозрачность лежит в Mask"""
    m = paint(name, 0.7, 0, '#eef4f7', '#dfeaf2', strength * 0.5)
    b, mask, rgb = m.node_tree.nodes['Principled BSDF'], node(m, 'Attribute'), node(m, 'SeparateColor')
    mask.attribute_name = 'Mask'
    air(m)  # сначала дымка, потом прозрачность: иначе дымка закрасит и пустые места
    out, clear, mx = m.node_tree.nodes['Material Output'], node(m, 'BsdfTransparent'), node(m, 'MixShader')
    wire(m, (mask.outputs['Color'], rgb.inputs[0]), (rgb.outputs[0], mx.inputs[0]), (clear.outputs[0], mx.inputs[1]), (out.inputs[0].links[0].from_socket, mx.inputs[2]), (mx.outputs[0], out.inputs[0]))
    return m


def falls(g, m):
    """водопад: полоса по стене от русла на гребне до чаши. Струи тянутся вниз, края тают. Внизу водяная пыль"""
    y = np.linspace(17.6, 14.55, 260)
    h = g.at(g.H, to_u(XW, y), y)
    drop = np.maximum(h.max() - h, 0)
    q = np.linspace(-1, 1, 18)[None]
    half = (0.1 + 0.1 * smooth(0, 1.6, drop))[:, None]
    x = XW + q * half + 0.05 * (fbm(y[:, None] / 0.4 + 0 * q, 0 * q + 1.3, 71, 3) - 0.5)
    z = g.at(g.H, to_u(x, y[:, None] + 0 * q), y[:, None] + 0 * q) + 0.03 + 0.03 * (1 - q * q)
    a = smooth(1.0, 0.3, np.abs(q)) * (0.62 + 0.38 * fbm(q * 5 + 3, h[:, None] / 0.9 + 0 * q, 73, 3)) * (0.75 + 0.25 * smooth(0.02, 0.2, drop))[:, None]
    ob = grid_mesh('водопад', np.stack([x, y[:, None] - 0.03 + 0 * q, z], -1), np.ones((*x.shape, 3)), m)
    attrs(ob, 'Mask', [a.ravel()] * 3)
    rng, low, u0 = np.random.default_rng(7), h.min(), to_u(XW, 14.7)
    for i in range(26):  # пыль: мягкие облачка лицом к зрителю, у самой чаши гуще, выше реже
        yy, cz, r = 14.5 - 0.03 * i, low + 0.05 + abs(rng.normal(0, 0.32)), rng.uniform(0.25, 0.7)
        cx = to_x(u0, yy) + rng.normal(0, 0.3)
        u, v = np.meshgrid(np.linspace(-1, 1, 12), np.linspace(-1, 1, 12))
        puff = grid_mesh('пыль', np.stack([cx + u * r * 2.2, yy + 0 * u, cz + v * r * 0.8], -1), np.ones((12, 12, 3)), m)
        attrs(puff, 'Mask', [(np.clip(1 - u * u - v * v, 0, 1) ** 2 * 0.055).ravel()] * 3)
