"""Общее для вида «кино-реализм»: сколы, узлы материалов, дымка, свет, плёнка. Числа взяты из look_cine.py."""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from kit import *

hx = hexrgb
U = 100.0  # метров в единице сцены
PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public')
TMP = os.path.join(PUBLIC, '..', 'art/out')
COOL, WARM = '#93a9c4', '#ffc98c'


def chips(x, y, seed, tilt=0.8):
    """сколы: у каждого куска своя плоскость и свой наклон, как у битого камня"""
    ix, iy = np.floor(x), np.floor(y)
    f1, f2, who, h = np.full(x.shape, 9.0), np.full(x.shape, 9.0), np.zeros(x.shape), np.zeros(x.shape)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            cx, cy = ix + i, iy + j
            qx, qy = x - cx - hash2(cx, cy, seed), y - cy - hash2(cx, cy, seed + 5)
            d, w = np.hypot(qx, qy), hash2(cx, cy, seed + 9)
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            h = np.where(near, w - 0.5 + 2 * tilt * ((hash2(cx, cy, seed + 2) - 0.5) * qx + (hash2(cx, cy, seed + 3) - 0.5) * qy), h)
            who, f1 = np.where(near, w, who), np.where(near, d, f1)
    return h, f2 - f1, who


def attrs(ob, name, values):
    a = ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.stack([*values, np.ones(values[0].shape)], -1).reshape(-1).astype(np.float32))


def wire(m, *pairs):
    for a, b in pairs:
        m.node_tree.links.new(a, b)


def node(m, kind, **inputs):
    n = m.node_tree.nodes.new('ShaderNode' + kind)
    for k, v in inputs.items():
        n.inputs[int(k[1:]) if k[0] == '_' else k].default_value = v
    return n


def curve(m, src, a, b, lo=0.0, hi=1.0):
    n = node(m, 'MapRange', _1=a, _2=b, _3=lo, _4=hi)
    n.interpolation_type = 'SMOOTHSTEP'
    wire(m, (src, n.inputs[0]))
    return n.outputs[0]


def calc(m, op, a, b):
    n = node(m, 'Math')
    n.operation = op
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            wire(m, (v, n.inputs[i]))
    return n.outputs[0]


def tinted(m, tint):
    """каждый экземпляр чуть своего цвета"""
    b, info, hsv = m.node_tree.nodes['Principled BSDF'], node(m, 'ObjectInfo'), node(m, 'HueSaturation')
    src, r = b.inputs['Base Color'].links[0].from_socket, info.outputs['Random']
    wire(m, (src, hsv.inputs['Color']), (curve(m, r, 0, 1, 0.5 - tint * 0.3, 0.5 + tint), hsv.inputs['Hue']), (calc(m, 'ADD', calc(m, 'FRACT', calc(m, 'MULTIPLY', r, 7.3), 0), 0.55), hsv.inputs['Value']), (hsv.outputs[0], b.inputs['Base Color']))
    return m


def misty(m, cx, half, dist, tint=0.0):
    """туман без объёма: чем дальше, тем больше цвета неба, в низине лежит полоса"""
    if tint:
        tinted(m, tint)
    out, b = m.node_tree.nodes['Material Output'], m.node_tree.nodes['Principled BSDF']
    pos, xyz, nz = node(m, 'NewGeometry'), node(m, 'SeparateXYZ'), node(m, 'TexNoise', Scale=0.16, Detail=3)
    wire(m, (pos.outputs['Position'], xyz.inputs[0]), (pos.outputs['Position'], nz.inputs['Vector']))
    x, y, z = xyz.outputs
    far = calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', 1, calc(m, 'POWER', 2.718, calc(m, 'MULTIPLY', calc(m, 'MAXIMUM', calc(m, 'SUBTRACT', y, 5), 0), -1 / 62))), curve(m, z, 2.5, 8, 1, 0.62))
    lid = calc(m, 'ADD', z, calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', nz.outputs[0], 0.5), -1.6))
    low = calc(m, 'MULTIPLY', curve(m, lid, 0.5, 1.9, 0.92, 0), curve(m, y, 7, 17))
    fac = calc(m, 'SUBTRACT', 1, calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', 1, far), calc(m, 'SUBTRACT', 1, low)))
    u = calc(m, 'DIVIDE', calc(m, 'SUBTRACT', x, cx), calc(m, 'MULTIPLY', calc(m, 'ADD', y, dist), half * 2 / dist))
    hue, em, mx = node(m, 'Mix', _6=(*hx(COOL), 1), _7=(*hx(WARM), 1)), node(m, 'Emission', Strength=0.95), node(m, 'MixShader')
    hue.data_type = 'RGBA'
    wire(m, (curve(m, u, 0.28, -0.6), hue.inputs[0]), (hue.outputs[2], em.inputs[0]), (fac, mx.inputs[0]), (b.outputs[0], mx.inputs[1]), (em.outputs[0], mx.inputs[2]), (mx.outputs[0], out.inputs[0]))
    return m


def tube(p, radius, m, sides=14):
    p, radius = np.asarray(p, float), np.broadcast_to(radius, len(p))
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.cross(t, [0.05, 1, 0.02])
    n /= np.linalg.norm(n, axis=1)[:, None]
    b, a = np.cross(t, n), np.arange(sides) / sides * 2 * np.pi
    v = (p[:, None] + (n[:, None] * np.cos(a)[None, :, None] + b[:, None] * np.sin(a)[None, :, None]) * radius[:, None, None]).reshape(-1, 3)
    f = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(len(p) - 1) for j in range(sides)]
    return solid('труба', v, f + [tuple(range(sides))[::-1], tuple(range(len(v) - sides, len(v)))], m, True)


def box(c, size, m):
    c, h = np.array(c), np.array(size) / 2
    v = [c + h * [i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    return solid('ящик', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)


def sun(frm, color, power):
    s = bpy.data.lights.new('солнце', 'SUN')
    s.color, s.energy, s.angle = hx(color), power, 0.02
    o = bpy.data.objects.new('солнце', s)
    o.rotation_euler = Vector(frm).to_track_quat('Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)


def scene(sky='#a9bcd8', power=0.6, clear=False):
    """пустая сцена с настройками света и плёнки из утверждённого кадра"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s, w = bpy.context.scene, bpy.data.worlds.new('мир')
    s.world, s.render.film_transparent = w, clear
    s.render.image_settings.color_mode = 'RGBA' if clear else 'RGB'
    w.node_tree.nodes['Background'].inputs[0].default_value = (*hx(sky), 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = power
    s.cycles.transparent_max_bounces, s.cycles.debug_use_compact_bvh = 4, True
    s.view_settings.view_transform = 'AgX'
    s.view_settings.exposure, s.view_settings.look = 0.3, 'AgX - Medium High Contrast'
    return s


def camera(loc, sensor, lens=None, shift_y=0.0, clip=(0.1, 500)):
    """без lens взгляд параллельный: так снимаются плитки"""
    cam = bpy.data.cameras.new('камера')
    if lens:
        cam.sensor_width, cam.lens = sensor, lens
    else:
        cam.type, cam.ortho_scale = 'ORTHO', sensor
    cam.clip_start, cam.clip_end, cam.shift_y = *clip, shift_y
    o = bpy.data.objects.new('камера', cam)
    o.location, o.rotation_euler = loc, (np.pi / 2, 0, 0)  # взгляд прямо, без наклона
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o
    return cam


def film(path):
    """плёнка из утверждённого кадра: насыщенность, контраст, тёплый свет и холодная тень"""
    p = np.asarray(Image.open(path).convert('RGBA'), np.float32) / 255
    rgb, a = p[..., :3], p[..., 3:]
    lum = rgb.mean(-1, keepdims=True)
    rgb = lum + (rgb - lum) * 1.07
    rgb = rgb - 0.04 * np.sin(np.clip(rgb, 0, 1) * 2 * np.pi) + (lum - 0.45) * [0.02, 0.0, -0.03]
    return np.clip(np.concatenate([rgb, a], -1), 0, 1)


def save(name, p, quality=88):
    path = os.path.join(PUBLIC, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray((np.clip(p, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, quality=quality, method=6)
    print('Записал', name, os.path.getsize(path) // 1024, 'КБ', flush=True)
