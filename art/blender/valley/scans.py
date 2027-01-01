"""Фотосканы природы с Poly Haven (CC0): ели, камни, трава, плитки земли и скал, небо для света.
Лежат в art/cache/polyhaven и в git не попадают: их скачивает art/blender/fetch_assets.py. Чего в кэше нет, то рисуется по-старому.
Скачанное читаем только как данные: glTF через импорт и картинки. Файлы .blend оттуда не открываем, ничего не запускаем."""
from valley.air import *

from valley.cache import CACHE, have, path


def tile(m, name, where, scale, box=0.0, turn=0.0):
    """плитка в материале. Ответ: цвет, делённый на свой средний (мелкий рисунок вокруг единицы), и высота для рельефа.
    box: плитка ложится с трёх сторон и на стене не тянется"""
    mean = np.asarray(Image.open(path(name, 'Diffuse')).convert('RGB').resize((64, 64)), np.float32).reshape(-1, 3).mean(0) / 255
    mean = np.where(mean <= 0.04045, mean / 12.92, ((mean + 0.055) / 1.055) ** 2.4)
    spot = node(m, 'Mapping')
    spot.inputs['Scale'].default_value, spot.inputs['Rotation'].default_value = (scale,) * 3, (0, 0, turn)
    out = []
    for kind in ('Diffuse', 'Displacement'):
        t = node(m, 'TexImage')
        t.image = bpy.data.images.load(path(name, kind), check_existing=True)
        if kind != 'Diffuse':
            t.image.colorspace_settings.name = 'Non-Color'
        if box:
            t.projection, t.projection_blend = 'BOX', box
        wire(m, (where, spot.inputs[0]), (spot.outputs[0], t.inputs[0]))
        out.append(t.outputs[0])
    norm = node(m, 'VectorMath')
    norm.operation = 'DIVIDE'
    norm.inputs[1].default_value = tuple(np.maximum(mean, 0.01))
    grey = node(m, 'RGBToBW')  # оттенок плитки берём вполсилы: цвет места задан в вершинах
    wire(m, (out[0], norm.inputs[0]), (norm.outputs[0], grey.inputs[0]))
    return blend(m, norm.outputs[0], grey.outputs[0], 0.55), out[1]


def dress(m, spread=0.5, leaf=0.0, gain=1.0, sat=1.0):
    """материал скана: оттенок от экземпляра, дымка, и прозрачность после дымки, иначе дымка закрасит пустоты листа.
    leaf: сколько света проходит сквозь лист. Без этого густая трава и хвоя на закате чернеют.
    gain: скан хранит настоящую, тёмную окраску, а свет сцены подобран под яркие рисованные цвета: поднимаем до них"""
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    link = b.inputs['Base Color'].links
    if link:
        src, tone, hsv = link[0].from_socket, node(m, 'Attribute'), node(m, 'HueSaturation')
        tone.attribute_type, tone.attribute_name = 'INSTANCER', 'tone'
        wire(m, (src, hsv.inputs['Color']), (curve(m, tone.outputs['Fac'], 0, 1, gain * (1.0 - 0.4 * spread), gain * (1.0 + 0.45 * spread)), hsv.inputs['Value']), (curve(m, tone.outputs['Fac'], 0, 1, 0.5 - 0.03 * spread, 0.5 + 0.03 * spread), hsv.inputs['Hue']), (hsv.outputs[0], b.inputs['Base Color']))
        hsv.inputs['Saturation'].default_value = sat
    cut = b.inputs['Alpha'].links[0].from_socket if b.inputs['Alpha'].links else None
    if cut:
        m.node_tree.links.remove(b.inputs['Alpha'].links[0])
        b.inputs['Alpha'].default_value = 1
    if leaf:
        out, thin, mx = next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL'), node(m, 'BsdfTranslucent'), node(m, 'MixShader')
        mx.inputs[0].default_value = leaf
        wire(m, (b.inputs['Base Color'].links[0].from_socket, thin.inputs[0]), (b.outputs[0], mx.inputs[1]), (thin.outputs[0], mx.inputs[2]), (mx.outputs[0], out.inputs[0]))
    air(m)
    if cut:
        out, clear, mx = next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL'), node(m, 'BsdfTransparent'), node(m, 'MixShader')
        wire(m, (cut, mx.inputs[0]), (clear.outputs[0], mx.inputs[1]), (out.inputs[0].links[0].from_socket, mx.inputs[2]), (mx.outputs[0], out.inputs[0]))
    return m


def scan(name, whole=False, spread=0.5, unit='tall', leaf=0.0, gain=1.0, sat=1.0):
    """модели из кэша в запас для посадки: низ в нуле, высота (tall) или наибольший размер (wide) равны единице.
    whole: все части файла это одно дерево. Иначе каждая часть отдельный предмет"""
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(CACHE, name, name + '.gltf'))
    obs = sorted((o for o in bpy.data.objects if o not in old and o.type == 'MESH'), key=lambda o: o.name)
    for o in bpy.data.objects:
        if o not in old and o.type != 'MESH':
            bpy.data.objects.remove(o)
    obs = [join(obs, name)] if whole and len(obs) > 1 else obs
    for i, o in enumerate(obs):
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        co = np.empty(len(o.data.vertices) * 3, np.float32)
        o.data.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        low = co[co[:, 2] < co[:, 2].min() + 0.03 * np.ptp(co[:, 2])]
        co -= [low[:, 0].mean(), low[:, 1].mean(), co[:, 2].min()]
        co /= co[:, 2].max() if unit == 'tall' else np.ptp(co, axis=0).max()
        o.data.vertices.foreach_set('co', co.ravel())
        o.data.update()
        for c in list(o.users_collection):
            c.objects.unlink(o)
        o.name = f'{name} {i:02d}'
        for slot in o.material_slots:
            if slot.material and 'дымка' not in [n.name for n in slot.material.node_tree.nodes if n.type == 'GROUP' and n.node_tree] and not slot.material.get('одет'):
                dress(slot.material, spread, leaf, gain, sat)
                slot.material['одет'] = True
    return obs


def firs():
    """в скане три молодые ели рядом: делим по стволам, выходит три разных дерева"""
    tree = scan('fir_sapling_medium', True, 0.5, leaf=0.22, gain=2.2, sat=1.1)[0]
    bpy.context.collection.objects.link(tree)
    me = tree.data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    low = co[co[:, 2] < 0.03][:, :2]
    axis = np.linalg.svd(low - low.mean(0), full_matrices=False)[2][0]  # стволы стоят в ряд: вдоль него и ищем три кучки
    t = (low - low.mean(0)) @ axis
    trunk = np.array([low[np.abs(t - q) < 0.25 * np.ptp(t)].mean(0) for q in (t.min(), np.median(t), t.max())])
    own = np.argmin(np.linalg.norm(co[:, None, :2] - trunk[None], axis=2), axis=1)
    first = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_start', first)
    corner = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', corner)
    who = own[corner[first]]
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    for k in (0, 1):
        me.vertices.foreach_set('select', np.zeros(len(me.vertices), bool))
        me.edges.foreach_set('select', np.zeros(len(me.edges), bool))
        me.polygons.foreach_set('select', who[:len(me.polygons)] == k)
        bpy.ops.object.select_all(action='DESELECT')
        tree.select_set(True)
        bpy.context.view_layer.objects.active = tree
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.separate(type='SELECTED')
        bpy.ops.object.mode_set(mode='OBJECT')
        me.polygons.foreach_get('loop_start', first := np.empty(len(me.polygons), np.int32))
        me.loops.foreach_get('vertex_index', corner := np.empty(len(me.loops), np.int32))
        me.vertices.foreach_get('co', co := np.empty(len(me.vertices) * 3, np.float32))
        who = np.argmin(np.linalg.norm(co.reshape(-1, 3)[corner[first]][:, None, :2] - trunk[None], axis=2), axis=1)
    out = sorted((o for o in bpy.context.collection.objects if o.name.startswith('fir_sapling_medium')), key=lambda o: o.name)
    for i, o in enumerate(out):
        c = np.empty(len(o.data.vertices) * 3, np.float32)
        o.data.vertices.foreach_get('co', c)
        c = c.reshape(-1, 3)
        base = c[c[:, 2] < c[:, 2].min() + 0.02]
        c -= [base[:, 0].mean(), base[:, 1].mean(), c[:, 2].min()]
        o.data.vertices.foreach_set('co', (c / c[:, 2].max()).ravel())
        o.data.update()
        bpy.context.collection.objects.unlink(o)
        o.name = f'ель скан {i}'
    return out


def dome(name, power=0.5):
    """небо-снимок мягко подсвечивает тени. Поворачиваем так, чтобы его солнце стояло там же, где наше"""
    img = bpy.data.images.load(os.path.join(CACHE, name, name + '.hdr'), check_existing=True)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    lum = px.reshape(h, w, 4)[..., :3].sum(-1)
    col = int(np.argmax(gaussian_filter(lum, 3).max(0)))
    there, here = np.pi - 2 * np.pi * (col + 0.5) / w, np.arctan2(SUN[1], SUN[0])  # где солнце на снимке и где оно у нас
    world = bpy.context.scene.world
    m, bg = Tree(world.node_tree), world.node_tree.nodes['Background']
    co, spot, env, soft = node(m, 'TexCoord'), node(m, 'Mapping'), node(m, 'TexEnvironment'), node(m, 'Mix')
    env.image, soft.data_type, soft.blend_type = img, 'RGBA', 'DARKEN'
    spot.inputs['Rotation'].default_value = (0, 0, there - here)
    soft.inputs[0].default_value, soft.inputs[7].default_value = 1, (6, 6, 6, 1)  # диск солнца со снимка гасим: главным остаётся наше солнце
    wire(m, (co.outputs['Generated'], spot.inputs[0]), (spot.outputs[0], env.inputs[0]), (env.outputs[0], soft.inputs[6]), (soft.outputs[2], bg.inputs[0]))
    bg.inputs[1].default_value = power
