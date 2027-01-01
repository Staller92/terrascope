"""Лес и луг: ели из отдельных лап, посадка тысячами через узлы геометрии. У каждого дерева свой рост, поворот и оттенок."""
from valley.air import *


def needles(name='хвоя', rough=0.85, spread=1.0):
    """цвет из вершин, поверх него оттенок экземпляра: роща темнее, одиночка светлее, сухостой рыжий"""
    m = paint(name, rough)
    b = m.node_tree.nodes['Principled BSDF']
    src, tone, hsv = b.inputs['Base Color'].links[0].from_socket, node(m, 'Attribute'), node(m, 'HueSaturation')
    tone.attribute_type, tone.attribute_name = 'INSTANCER', 'tone'
    t = tone.outputs['Fac']
    wire(m, (src, hsv.inputs['Color']), (curve(m, t, 0, 1, 0.5 - 0.035 * spread, 0.5 + 0.035 * spread), hsv.inputs['Hue']), (curve(m, t, 0, 1, 1.0 - 0.42 * spread, 1.0 + 0.5 * spread), hsv.inputs['Value']), (curve(m, t, 0, 1, 1.15, 0.85), hsv.inputs['Saturation']), (hsv.outputs[0], b.inputs['Base Color']))
    geo, flip = node(m, 'NewGeometry'), node(m, 'VectorMath')
    flip.operation = 'SCALE'
    wire(m, (geo.outputs['Normal'], flip.inputs[0]), (calc(m, 'SUBTRACT', 1, calc(m, 'MULTIPLY', geo.outputs['Backfacing'], 2)), flip.inputs['Scale']), (flip.outputs[0], b.inputs['Normal']))
    return air(m)


def model(name, v, f, c, m, normals=None):
    """дерево лежит в запасе и в кадр само не попадает: его размножит посадка"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, q)) for q in v], [], f)
    me.materials.append(m)
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.concatenate([np.array(c), np.ones((len(v), 1))], 1).reshape(-1).astype(np.float32))
    if normals is not None:  # крона светится как объём, а не как набор плоских листов
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        n = np.array(normals, float)
        me.normals_split_custom_set_from_vertices((n / np.linalg.norm(n, axis=1)[:, None]).tolist())
    return bpy.data.objects.new(name, me)


def spruce(i, m):
    """ель: ствол и мутовки веток, на ветке три пучка хвои с бахромой. Низ свисает, макушка тянется вверх"""
    r = np.random.default_rng(100 + i)
    kind = i % 4  # пышная, обычная, узкая, с голым низом
    z0, fat = [0.04, 0.08, 0.12, 0.28][kind] + 0.05 * r.random(), [0.2, 0.165, 0.12, 0.15][kind] * (0.9 + 0.25 * r.random())
    dark, tip = hx(['#16291c', '#1b2f20', '#20311a'][i % 3]), hx(['#55703a', '#627a44', '#74803f'][i % 3])
    bark, up, lean = hx('#4a382a'), np.array([0, 0, 1.0]), r.normal(0, 0.025, 2)
    axis = lambda z: np.array([lean[0] * z * z, lean[1] * z * z, z])
    v, f, c, n = [], [], [], []
    for k in range(5):  # ствол
        a = k * 2 * np.pi / 5
        v += [(0.016 * np.cos(a), 0.016 * np.sin(a), -0.06), tuple(axis(0.6) + [0.007 * np.cos(a), 0.007 * np.sin(a), 0])]
        f += [(2 * k, 2 * ((k + 1) % 5), 2 * ((k + 1) % 5) + 1, 2 * k + 1), (2 * k + 1, 2 * ((k + 1) % 5) + 1, 10)]
        c, n = c + [bark * 0.7, bark], n + [(np.cos(a), np.sin(a), 0.1)] * 2
    v, c, n, rows = v + [tuple(axis(1.0))], c + [tip], n + [(0, 0, 1)], 30 + 4 * (i % 3)
    for k in range(7):  # тёмная сердцевина: сквозь крону не видно неба
        a, k0, k1 = k * 2 * np.pi / 7, len(v), len(v) + 2 if k < 6 else 11
        v += [tuple(axis(z0 + 0.02) + [fat * 0.5 * np.cos(a), fat * 0.5 * np.sin(a), 0]), tuple(axis(0.93))]
        f += [(k0, k1, k0 + 1)]
        c, n = c + [dark * 0.55, dark * 0.8], n + [(np.cos(a), np.sin(a), 0.3)] * 2
    for j in range(rows):
        t = (j + r.random()) / rows
        z, reach = z0 + (0.985 - z0) * t ** 0.95, fat * (1 - t) ** 0.8 * (0.7 + 0.5 * r.random()) + 0.008
        droop, count = 0.5 - 0.9 * t + 0.12 * r.normal(), 11 if t < 0.6 else 8 if t < 0.85 else 5
        for a in np.arange(count) * 2 * np.pi / count + 6.3 * r.random():
            if r.random() < (0.45 if kind == 3 and t < 0.4 else 0.12):
                continue
            a, L = a + r.normal(0, 0.25), reach * (0.55 + 0.6 * r.random())
            out, side, o = np.array([np.cos(a), np.sin(a), 0]), np.array([-np.sin(a), np.cos(a), 0]), axis(z)
            for q in (0.38, 0.68, 0.98):  # пучки хвои вдоль ветки
                q = q + 0.08 * r.normal()
                p, e, w, k = o + out * q * L + up * L * (0.25 * q - (0.25 + 0.6 * droop) * q * q), L * (0.2 + 0.08 * r.random()), L * (0.22 + 0.12 * r.random()), len(v)
                v += [p - out * e + up * e * 0.3, p - side * w, p + side * w, p + out * e * 1.05 - up * e * (0.3 + 0.5 * max(droop, 0)), p + out * e * 0.2 - up * e * (0.5 + 0.5 * r.random())]
                f += [(k, k + 1, k + 3, k + 2), (k + 1, k + 4, k + 2)]
                lit = (0.7 + 0.6 * r.random()) * (0.75 + 0.35 * t)
                own = mix(dark, tip, np.clip(0.2 + 0.75 * q + 0.2 * r.normal(), 0, 1)) * lit
                own = mix(own, hx('#6b5a35'), 0.8) if r.random() < 0.03 * (1 - t) else own  # сухая ветка
                c += [own * 0.75, own, own, own * 1.15, own * 0.55]
                n += [out * 0.9 + up * 0.55 + r.normal(0, 0.18, 3)] * 4 + [out * 0.9 + up * 0.1]
    return model(f'ель {i:02d}', v, f, c, m, n)


def blob(r, n=2):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=n, radius=1)
    v, f = np.array([q.co for q in bm.verts]), [[q.index for q in p.verts] for p in bm.faces]
    bm.free()
    return v * (0.7 + 0.6 * r.random(len(v)))[:, None], f


def rock(i, m):
    """валун: сплюснутый ком с гранями, верх светлее, низ во мху"""
    r = np.random.default_rng(300 + i)
    v, f = blob(r, 3)
    v = np.sign(v) * np.abs(v) ** 0.75 * [1, 0.8, 0.55 + 0.25 * r.random()]
    v += 0.12 * (noise(v[:, :1] * 3 + i, v[:, 1:2] * 3 + v[:, 2:] * 2, 310 + i) - 0.5)
    c = mix(hx('#4d463f'), hx('#b0a391'), np.clip(v[:, 2] + 0.45 + 0.35 * r.random(len(v)), 0, 1))
    c = mix(c, hx('#4f5a2a'), 0.7 * smooth(-0.1, -0.5, v[:, 2] + 0.3 * r.random(len(v))))
    return model(f'камень {i:02d}', v, f, c, m)


def tuft(i, m):
    """кочка травы: два десятка согнутых стеблей. Бывает с колосьями, с люпином и с жёлтыми цветами"""
    r = np.random.default_rng(400 + i)
    kind, v, f, c, n = i % 6, [], [], [], []
    low, tip = hx('#33501f'), hx(['#8fb450', '#a8b658', '#74a848', '#c2b765', '#82ac4c', '#98b250'][kind])
    for _ in range(22):
        a, h, k, x, y = 6.3 * r.random(), 0.45 + 0.55 * r.random(), len(v), *(r.normal(0, 0.27, 2))
        bx, by, w = np.cos(a) * 0.4 * h, np.sin(a) * 0.4 * h, 0.055
        v += [(x - w, y, -0.1), (x + w, y, -0.1), (x + bx * 0.35 - w * 0.7, y + by * 0.35, h * 0.6), (x + bx * 0.35 + w * 0.7, y + by * 0.35, h * 0.6), (x + bx, y + by, h)]
        f += [(k, k + 1, k + 3, k + 2), (k + 2, k + 3, k + 4)]
        own = tip * (0.75 + 0.5 * r.random())
        c += [low, low, mix(low, own, 0.6), mix(low, own, 0.6), own]
        n += [(bx * 0.8 - 0.35, by * 0.8 - 0.08, 1)] * 5  # нормаль чуть к солнцу: луг на закате светится
    for _ in range([0, 0, 0, 7, 5, 9][kind]):  # колос, свеча люпина или цветок над травой
        x, y, h, k = *r.normal(0, 0.25, 2), 0.75 + 0.45 * r.random(), len(v)
        w, t = [0, 0, 0, 0.035, 0.075, 0.07][kind], [0, 0, 0, 0.3, 0.42, 0.1][kind]
        v += [(x, y, h - t), (x - w, y, h - t * 0.5), (x + w, y, h - t * 0.5), (x, y, h), (x, y - w, h - t * 0.5), (x, y + w, h - t * 0.5)]
        f += [(k, k + 1, k + 3, k + 2), (k, k + 4, k + 3, k + 5)]
        hue = hx(['#d2bb7c', '#8570d6', '#efcf45'][kind - 3]) * (0.8 + 0.4 * r.random())
        c += [hue * 0.7, hue, hue, mix(hue, hx('#d9cdf2' if kind == 4 else '#fff2b0'), 0.5), hue, hue]
        n += [(0, 0, 1)] * 6
    return model(f'трава {i:02d}', v, f, c, m, n)


def shrub(i, m):
    """куст: несколько комков листвы, верх светлее. Стланик тёмный, ива серая, брусничник рыжеет"""
    r = np.random.default_rng(500 + i)
    v, f, c, n = [], [], [], []
    lo, hi = hx(['#1f2c18', '#2f3a22', '#3a2f1c'][i % 3]), hx(['#4f6a30', '#7f8a58', '#8a5f34'][i % 3])
    for _ in range(8):
        b, bf = blob(r)
        o = np.array([r.normal(0, 0.55), r.normal(0, 0.55), 0.2 + 0.2 * r.random()])
        b = b * r.uniform(0.22, 0.5) * [1, 1, 0.66] + o
        f += [[q + len(v) for q in p] for p in bf]
        c += list(mix(lo, hi, np.clip(b[:, 2] * 1.3 + 0.25 * r.normal(size=len(b)), 0, 1)))
        n += list(b - o * [1, 1, 0] + [0, 0, 0.35])
        v += list(map(tuple, b))
    return model(f'куст {i:02d}', v, f, c, m, n)


def sprout(name, kinds, x, y, z, size, tone, squash=None, pick=None):
    """посадка: точки с ростом, поворотом и оттенком, на каждую узлы ставят одно из деревьев запаса"""
    n, rng = len(x), np.random.default_rng(len(x) + len(name))
    me = bpy.data.meshes.new(name)
    me.vertices.add(n)
    me.vertices.foreach_set('co', np.stack([x, y, z], 1).reshape(-1).astype(np.float32))
    k = np.asarray(size, float)
    for key, kind, val in (('size', 'FLOAT_VECTOR', np.stack([k, k, k * (rng.uniform(0.85, 1.2, n) if squash is None else squash)], 1)), ('turn', 'FLOAT', rng.uniform(0, 6.28, n)), ('pick', 'INT', rng.integers(0, len(kinds), n) if pick is None else pick), ('tone', 'FLOAT', np.clip(tone, 0, 1))):
        me.attributes.new(key, kind, 'POINT').data.foreach_set('vector' if kind == 'FLOAT_VECTOR' else 'value', np.asarray(val).reshape(-1).astype(np.int32 if kind == 'INT' else np.float32))
    ob, stock = bpy.data.objects.new(name, me), bpy.data.collections.new(name)
    bpy.context.collection.objects.link(ob)
    for q in kinds:
        stock.objects.link(q)
    g = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    new = lambda kind: g.nodes.new(kind)
    gin, gout, put, info, rot, xyz = new('NodeGroupInput'), new('NodeGroupOutput'), new('GeometryNodeInstanceOnPoints'), new('GeometryNodeCollectionInfo'), new('FunctionNodeEulerToRotation'), new('ShaderNodeCombineXYZ')
    info.inputs['Collection'].default_value, info.inputs['Separate Children'].default_value, info.inputs['Reset Children'].default_value = stock, True, True
    put.inputs['Pick Instance'].default_value = True

    def named(key, kind):
        a = new('GeometryNodeInputNamedAttribute')
        a.data_type, a.inputs['Name'].default_value = kind, key
        return a.outputs['Attribute']

    for a, b in ((gin.outputs[0], put.inputs['Points']), (info.outputs[0], put.inputs['Instance']), (named('pick', 'INT'), put.inputs['Instance Index']), (named('turn', 'FLOAT'), xyz.inputs['Z']), (xyz.outputs[0], rot.inputs[0]), (rot.outputs[0], put.inputs['Rotation']), (named('size', 'FLOAT_VECTOR'), put.inputs['Scale']), (put.outputs[0], gout.inputs[0])):
        g.links.new(a, b)
    ob.modifiers.new('посадка', 'NODES').node_group = g
    return ob


def sow(g, rng, cell, y0, y1, rule, u0=-2.2, u1=2.2):
    """точки по неровной решётке с шагом cell: густо там, где rule(поля земли) близко к единице"""
    xs = np.arange(to_x(u0, y1 if u0 < 0 else y0), to_x(u1, y1 if u1 > 0 else y0), cell)
    x, y = np.meshgrid(xs, np.arange(y0, y1, cell))
    x, y = (x + rng.uniform(-0.5, 0.5, x.shape) * cell).ravel(), (y + rng.uniform(-0.5, 0.5, y.shape) * cell).ravel()
    u = to_u(x, y)
    ok = (u > max(u0, g.uu[0])) & (u < min(u1, g.uu[-1])) & (y > g.yy[0]) & (y < g.yy[-1])
    x, y, u = x[ok], y[ok], u[ok]
    ok = rng.random(len(x)) < rule(u, y)
    return x[ok], y[ok], u[ok]
