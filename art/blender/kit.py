"""Общие инструменты для сцен Blender. Всё считается из зерна, поэтому картинка повторяется один в один."""
import fcntl, os, tempfile, time

import bpy, numpy as np
from mathutils import Vector


def take_slot(count=2):
    """очередь: сколько бы художников ни работало, сцены собирают не больше двух сразу, иначе кончится память"""
    files = [open(os.path.join(tempfile.gettempdir(), f'terrascope-render-{i}'), 'w') for i in range(count)]
    while True:
        for f in files:
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return f
            except OSError:
                pass
        time.sleep(1)


SLOT = take_slot(int(os.environ.get('RENDER_SLOTS', 2)))


def hash2(ix, iy, seed):
    n = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFFFF) / 4294967295.0


def noise(x, y, seed=0):
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = hash2(ix, iy, seed), hash2(ix + 1, iy, seed)
    c, d = hash2(ix, iy + 1, seed), hash2(ix + 1, iy + 1, seed)
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy


def fbm(x, y, seed=0, octaves=5, gain=0.5):
    s, amp, total = 0.0, 1.0, 0.0
    for i in range(octaves):
        s = s + amp * noise(x * 2**i, y * 2**i, seed + i * 17)
        total += amp
        amp *= gain
    return s / total


def cells(x, y, seed=0):
    """расстояние до ближайшей и второй точки: трещины и глыбы. Третьим идёт номер глыбы"""
    ix, iy = np.floor(x), np.floor(y)
    f1, f2, who = np.full(x.shape, 9.0), np.full(x.shape, 9.0), np.zeros(x.shape)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            cx, cy = ix + dx, iy + dy
            d = np.hypot(cx + hash2(cx, cy, seed) - x, cy + hash2(cx, cy, seed + 5) - y)
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            who = np.where(near, hash2(cx, cy, seed + 9), who)
            f1 = np.where(near, d, f1)
    return f1, f2, who


def ridged(x, y, seed=0, octaves=6):
    """острые гребни гор"""
    s, amp, total, w = 0.0, 1.0, 0.0, 1.0
    for i in range(octaves):
        n = (1 - np.abs(2 * noise(x * 2.07**i, y * 2.07**i, seed + i * 13) - 1)) ** 2 * w
        s, total, w, amp = s + amp * n, total + amp, np.clip(n * 1.6, 0, 1), amp * 0.5
    return s / total


def hexrgb(h):
    h = h.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, t):
    t = np.asarray(t)[..., None]
    return a * (1 - t) + b * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grid_mesh(name, P, color, material, flat=False):
    """сетка точек P[строка, столбец, xyz] с цветом в вершинах"""
    r, c = P.shape[:2]
    me = bpy.data.meshes.new(name)
    i = np.arange(r * c).reshape(r, c)
    quads = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me.vertices.add(r * c)
    me.vertices.foreach_set('co', P.reshape(-1).astype(np.float32))
    me.loops.add(quads.size)
    me.loops.foreach_set('vertex_index', quads.reshape(-1).astype(np.int32))
    me.polygons.add(len(quads))
    me.polygons.foreach_set('loop_start', (np.arange(len(quads)) * 4).astype(np.int32))
    me.polygons.foreach_set('use_smooth', np.full(len(quads), not flat))
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    rgba = np.concatenate([color.reshape(-1, 3), np.ones((r * c, 1))], 1)
    a.data.foreach_set('color', rgba.reshape(-1).astype(np.float32))
    me.update(calc_edges=True)
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def paint(name, rough=0.9, metal=0.0, color=None, emit=None, strength=0):
    """материал: цвет из вершин или один на всё"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if color is None:
        n = m.node_tree.nodes.new('ShaderNodeVertexColor')
        n.layer_name = 'Col'
        m.node_tree.links.new(n.outputs['Color'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*hexrgb(color), 1)
    if emit:
        b.inputs['Emission Color'].default_value = (*hexrgb(emit), 1)
        b.inputs['Emission Strength'].default_value = strength
    return m


def solid(name, verts, faces, material, smooth_shade=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = smooth_shade
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def beam(a, b, w, material, sides=4):
    """балка между двумя точками"""
    a, b = Vector(a), Vector(b)
    z = (b - a).normalized()
    x = z.cross(Vector((0.3, 1, 0.2))).normalized()
    y = z.cross(x)
    ring = [x * np.cos(t) * w + y * np.sin(t) * w for t in np.arange(sides) / sides * 2 * np.pi + np.pi / 4]
    v = [a + q for q in ring] + [b + q for q in ring]
    f = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
    f += [tuple(range(sides))[::-1], tuple(range(sides, 2 * sides))]
    return solid('beam', v, f, material, sides > 6)


def join(objects, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name
    return objects[0]


def render(path, width, height, samples):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 5
    s.render.resolution_x, s.render.resolution_y = width, height
    s.render.resolution_percentage = 100
    s.view_settings.view_transform = 'AgX'
    s.render.image_settings.file_format = 'PNG'
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
