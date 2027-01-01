"""Съёмочная для техники. Один свет, одна плёнка и одни материалы на всё, поэтому вещи похожи на один парк машин.
Модели строятся в настоящих метрах: x вдоль, y от зрителя, z вверх, земля на нуле."""
import os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from cine import *
from mathutils import Matrix
from PIL import ImageDraw, ImageFilter, ImageFont

LIGHT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'light', 'forest.exr')
FONT = '/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf'
SAMPLES, PX = int(os.environ.get('SAMPLES', 96)), float(os.environ.get('PX', 0))
V = lambda *p: np.array(p, float)


# ── материалы ──
def pbr(name, color, rough=0.45, metal=0.0, *, coat=0.0, wear=0.0, dirt=0.5, mud=0.0, mud_top=1.0, bump=0.0, edge=0.012, bare='#8d8a84', grain=9.0, soil='#6e5539', tex=None, glow=0.0):
    """краска по металлу: стёртые кромки, грязь в щелях, пыль снизу. edge скругляет острые углы на свету, метры"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b, t = m.node_tree.nodes['Principled BSDF'], m.node_tree
    geo = node(m, 'NewGeometry')
    pos = geo.outputs['Position']
    col = node(m, 'RGB')
    col.outputs[0].default_value = (*hx(color), 1)
    col = col.outputs[0]
    ro = node(m, 'Value')
    ro.outputs[0].default_value = rough
    ro = ro.outputs[0]
    me = node(m, 'Value')
    me.outputs[0].default_value = metal
    me = me.outputs[0]
    if tex:  # картинка сбоку: цвет, поверх маска стекла и швы
        col = blend(m, tex.color(m), '#15161a', calc(m, 'MULTIPLY', tex.gap(m), 0.62))
    n = lambda scale, detail=6.0: _noise(m, pos, scale, detail)
    if wear or edge:
        bev = node(m, 'Bevel', _0=max(edge, 0.004))
        bev.samples = 6
        soft = bev.outputs[0]
    if dirt or mud:
        ao = node(m, 'AmbientOcclusion', _1=0.35)
        ao.samples = 6
        crev = curve(m, ao.outputs['AO'], 0.9, 0.35)
        blot = curve(m, n(grain * 0.35), 0.42, 0.72)
        k = calc(m, 'MULTIPLY', crev, calc(m, 'ADD', 0.45, calc(m, 'MULTIPLY', blot, 0.9)))
        k = calc(m, 'MULTIPLY', k, dirt)
        k = calc(m, 'ADD', k, calc(m, 'MULTIPLY', curve(m, n(grain * 0.12, 10), 0.5, 0.8), 0.16 * dirt))
        st = node(m, 'VectorMath')
        st.operation = 'MULTIPLY'
        st.inputs[1].default_value = (grain * 1.5, grain * 1.5, grain * 0.09)
        wire(m, (pos, st.inputs[0]))
        run = curve(m, _noise(m, st.outputs[0], 1.0, 5.0), 0.52, 0.78)  # потёки сверху вниз
        k = calc(m, 'ADD', k, calc(m, 'MULTIPLY', run, 0.34 * dirt))
        if mud:
            z = node(m, 'SeparateXYZ')
            wire(m, (pos, z.inputs[0]))
            low = curve(m, calc(m, 'ADD', z.outputs[2], calc(m, 'MULTIPLY', n(grain * 0.5, 9), 0.7 * mud_top)), mud_top * 1.35, mud_top * 0.35)
            k = calc(m, 'ADD', k, calc(m, 'MULTIPLY', low, mud))
        k = calc(m, 'MINIMUM', k, 0.92)
        col = blend(m, col, soil, k)
        ro = calc(m, 'ADD', calc(m, 'MULTIPLY', ro, calc(m, 'SUBTRACT', 1.0, k)), calc(m, 'MULTIPLY', k, 0.92))
        me = calc(m, 'MULTIPLY', me, calc(m, 'SUBTRACT', 1.0, k))
    if wear:  # где кромка острая, краска стёрлась до металла
        dot = node(m, 'VectorMath')
        dot.operation = 'DOT_PRODUCT'
        wire(m, (soft, dot.inputs[0]), (geo.outputs['True Normal'], dot.inputs[1]))
        cut = curve(m, dot.outputs['Value'], 0.985, 0.80)
        cut = calc(m, 'MULTIPLY', cut, curve(m, n(grain * 1.6, 8), 0.62 - 0.4 * wear, 0.74 - 0.3 * wear))
        cut = calc(m, 'MINIMUM', cut, 0.95)
        col = blend(m, col, bare, cut)
        me = calc(m, 'MAXIMUM', me, calc(m, 'MULTIPLY', cut, 0.8))
        ro = blendv(m, ro, 0.42, cut)
    ro = calc(m, 'ADD', ro, calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', n(grain * 0.8, 8), 0.5), 0.22))
    if tex:
        g = tex.glass(m)
        col = blend(m, col, glare(m, pos), g)
        ro = blendv(m, ro, 0.035, g)
        me = blendv(m, me, 0.0, g)
    wire(m, (col, b.inputs['Base Color']), (ro, b.inputs['Roughness']), (me, b.inputs['Metallic']))
    if coat:
        b.inputs['Coat Weight'].default_value, b.inputs['Coat Roughness'].default_value = coat, 0.12
    h = None
    if bump:
        h = calc(m, 'MULTIPLY', n(grain * 5, 4), bump)
    if tex:
        g = calc(m, 'MULTIPLY', tex.gap(m), -1.0)
        h = calc(m, 'ADD', h, g) if h is not None else g
    if h is not None:
        bp = node(m, 'Bump', Strength=1.0 if tex else 0.6, Distance=0.012)
        wire(m, (h, bp.inputs['Height']), (bp.outputs[0], b.inputs['Normal']))
        if edge:
            wire(m, (soft, bp.inputs['Normal']))
    elif edge:
        wire(m, (soft, b.inputs['Normal']))
    if glow:
        wire(m, (col, b.inputs['Emission Color']))
        b.inputs['Emission Strength'].default_value = glow
    return m


def glare(m, pos):
    """плоское стекло отражает то, что за спиной у зрителя: небо сквозь стволы"""
    st = node(m, 'VectorMath')
    st.operation = 'MULTIPLY'
    st.inputs[1].default_value = (2.6, 2.6, 0.9)
    wire(m, (pos, st.inputs[0]))
    k = curve(m, _noise(m, st.outputs[0], 1.6, 6.0), 0.46, 0.74, 0.0, 0.8)
    a = node(m, 'RGB')
    a.outputs[0].default_value = (*hx('#0b0f14'), 1)
    return blend(m, a.outputs[0], '#6d808c', k)


def _noise(m, pos, scale, detail):
    q = node(m, 'TexNoise', Scale=scale, Detail=detail, Roughness=0.62)
    wire(m, (pos, q.inputs['Vector']))
    return q.outputs[0]


def blend(m, a, b, k):
    q = node(m, 'Mix')
    q.data_type = 'RGBA'
    if isinstance(b, str):
        q.inputs[7].default_value = (*hx(b), 1)
    else:
        wire(m, (b, q.inputs[7]))
    wire(m, (a, q.inputs[6]), (k, q.inputs[0]))
    return q.outputs[2]


def blendv(m, a, v, k):
    return calc(m, 'ADD', calc(m, 'MULTIPLY', a, calc(m, 'SUBTRACT', 1.0, k)), calc(m, 'MULTIPLY', k, v))


def lamp(name, color, power):
    return paint(name, 0.3, 0, color, color, power)


class Side:
    """рисунок борта: цвет, стёкла и швы. Рисуется в метрах, ложится на корпус взглядом сбоку"""

    def __init__(self, x0, z0, x1, z1, base, res=420):
        self.at, self.res = (x0, z0, x1, z1), res
        size = (round((x1 - x0) * res), round((z1 - z0) * res))
        self.img = {'color': Image.new('RGB', size, base), 'glass': Image.new('L', size, 0), 'gap': Image.new('L', size, 0)}
        self.draw = {k: ImageDraw.Draw(v) for k, v in self.img.items()}

    def p(self, pts):
        x0, _, _, z1 = self.at
        return [((x - x0) * self.res, (z1 - z) * self.res) for x, z in pts]

    def fill(self, layer, pts, v):
        self.draw[layer].polygon(self.p(pts), fill=v)

    def line(self, pts, wide=0.012, v=255, layer='gap', close=False):
        q = self.p(pts)
        if close:
            q.append(q[0])
        self.draw[layer].line(q, fill=v, width=max(1, round(wide * self.res)), joint='curve')

    def rivets(self, a, b, step=0.07, r=0.006):
        n = max(1, int(np.hypot(b[0] - a[0], b[1] - a[1]) / step))
        for i in range(n + 1):
            x, z = self.p([(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)])[0]
            q = r * self.res
            self.draw['gap'].ellipse([x - q, z - q, x + q, z + q], fill=110)

    def text(self, x, z, word, tall, tone, weight=700, layer='color', space=0.0):
        f = ImageFont.truetype(FONT, round(tall * self.res * 1.38))
        f.set_variation_by_axes([weight])
        for ch in word:
            q = self.p([(x, z)])[0]
            self.draw[layer].text(q, ch, font=f, fill=tone, anchor='ls')
            x += f.getlength(ch) / self.res + space
        return x

    def logo(self, x, z, wide, tone='#1c1f24', gold='#c98a2d'):
        """три вершины, как на картинке автора"""
        L = lambda pts, c: self.draw['color'].line(self.p([(x + u * wide, z + v * wide) for u, v in pts]), fill=c, width=max(2, round(wide * self.res * 0.07)), joint='curve')
        L([(0.0, 0), (0.30, 0.42), (0.42, 0.26)], tone)
        L([(1.0, 0), (0.70, 0.42), (0.58, 0.26)], tone)
        L([(0.24, 0), (0.5, 0.62), (0.76, 0)], tone)
        L([(0.5, 0.30), (0.5, 0.0)], gold)

    def _tex(self, m, key, colour):
        name = f'борт-{key}-{id(self)}'
        im = bpy.data.images.get(name)
        if not im:
            path = os.path.join(TMP, name + '.png')
            os.makedirs(TMP, exist_ok=True)
            q = self.img[key]
            if key != 'color':
                q = q.filter(ImageFilter.GaussianBlur(0.6))
            q.save(path)
            im = bpy.data.images.load(path)
            im.name = name
            if not colour:
                im.colorspace_settings.name = 'Non-Color'
        q = node(m, 'TexImage')
        q.image, q.extension = im, 'EXTEND'
        x0, z0, x1, z1 = self.at
        crd = node(m, 'TexCoord')
        s = node(m, 'SeparateXYZ')
        c = node(m, 'CombineXYZ')
        wire(m, (crd.outputs['Object'], s.inputs[0]))
        wire(m, (curve0(m, s.outputs[0], x0, x1), c.inputs[0]), (curve0(m, s.outputs[2], z0, z1), c.inputs[1]), (c.outputs[0], q.inputs[0]))
        return q.outputs[0]

    def color(self, m):
        return self._tex(m, 'color', True)

    def glass(self, m):
        return self._tex(m, 'glass', False)

    def gap(self, m):
        return self._tex(m, 'gap', False)


def curve0(m, src, a, b):
    n = node(m, 'MapRange', _1=a, _2=b, _3=0.0, _4=1.0)
    n.clamp = False
    wire(m, (src, n.inputs[0]))
    return n.outputs[0]


# ── формы ──
def arch(x, z, r0, r1, a0, a1, y0, y1, m, r=0.015, n=26):
    """кусок кольца: крыло над колесом"""
    a = np.radians(np.linspace(a0, a1, n))
    return prism([(x + r1 * np.cos(q), z + r1 * np.sin(q)) for q in a] + [(x + r0 * np.cos(q), z + r0 * np.sin(q)) for q in a[::-1]], y0, y1, m, r)


def block(x, y, z, w, d, h, m, r=0.02, turn=0.0, tilt=0.0):
    """ящик с фаской: центр, размеры, радиус"""
    o = box((0, 0, 0), (w, d, h), m)
    o.location, o.rotation_euler = (x, y, z), (0, tilt, turn)
    return soft(o, min(r, 0.45 * min(w, d, h)))


def soft(o, r, seg=3):
    if r > 0:
        q = o.modifiers.new('фаска', 'BEVEL')
        q.width, q.segments, q.limit_method, q.angle_limit = r, seg, 'ANGLE', 0.6
        for p in o.data.polygons:
            p.use_smooth = True
        o.data.set_sharp_from_angle(angle=0.6)
    return o


def prism(pts, y0, y1, m, r=0.02):
    """боковой контур (x, z), вытянутый поперёк"""
    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    if area < 0:
        pts = pts[::-1]
    v = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    o = solid('профиль', v, f, m)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return soft(o, r)


def pipe(pts, r, m, n=16):
    pts = np.array(pts, float)
    return tube(pts, np.full(len(pts), r, float) if np.isscalar(r) else np.array(r, float), m, n)


def bend(pts, r, m, n=12, k=24):
    """гладкая трубка через точки: шланг, трос, поручень"""
    p = np.array(pts, float)
    if len(p) > 2:
        q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
        out = []
        for i in range(1, len(q) - 2):
            for t in np.linspace(0, 1, k, endpoint=False):
                a, b, c, d = q[i - 1:i + 3]
                out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        p = np.array(out + [q[-2]])
    return pipe(p, r, m, n)


def spun(at, prof, m, axis='z', n=64, sharp=0.5, caps=True):
    """тело вращения: prof это (вдоль оси, радиус)"""
    a = np.arange(n) / n * 2 * np.pi
    v = []
    for s, r in prof:
        for q in a:
            c, d = r * np.cos(q), r * np.sin(q)
            v.append({'z': (c, d, s), 'y': (c, s, d), 'x': (s, c, d)}[axis])
    k = len(prof)
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(k - 1) for j in range(n)]
    if caps:
        f += [tuple(range(n)), tuple(range((k - 1) * n, k * n))]
    o = solid('точёное', np.array(v) + np.array(at), f, m, True)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    o.data.set_sharp_from_angle(angle=sharp)
    return o


def decal(img, c, w, h, face='-y', rough=0.5, glow=0.0, off=0.004):
    """наклейка: картинка с прозрачностью на плоской грани"""
    name = f'наклейка-{id(img)}'
    path = os.path.join(TMP, name + '.png')
    os.makedirs(TMP, exist_ok=True)
    img.save(path)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    q = node(m, 'TexImage')
    q.image = bpy.data.images.load(path)
    wire(m, (q.outputs[0], b.inputs['Base Color']), (q.outputs[1], b.inputs['Alpha']))
    b.inputs['Roughness'].default_value = rough
    if glow:
        wire(m, (q.outputs[0], b.inputs['Emission Color']))
        b.inputs['Emission Strength'].default_value = glow
    u, v, n = {'-y': ((1, 0, 0), (0, 0, 1), (0, -1, 0)), '-x': ((0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'x': ((0, 1, 0), (0, 0, 1), (1, 0, 0)), 'z': ((1, 0, 0), (0, 1, 0), (0, 0, 1))}[face]
    u, v, n, c = V(*u), V(*v), V(*n), V(*c)
    o = solid('наклейка', [c + n * off + u * w / 2 * i + v * h / 2 * j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], m)
    uv = o.data.uv_layers.new()
    for i, q in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = q
    o.visible_shadow = False  # иначе краска под наклейкой считает её щелью и темнеет
    return o


def spin(root, parts, at, axis, turn):
    """закрутить части вокруг точки at: на снимке они размажутся, как при настоящей выдержке"""
    e = bpy.data.objects.new('ось', None)
    bpy.context.collection.objects.link(e)
    e.parent, e.location = root, at
    for o in parts:
        o.parent = e
        o.matrix_parent_inverse = Matrix.Translation(-Vector([float(v) for v in at]))
    for f, a in ((0, -turn), (2, turn)):
        r = [0, 0, 0]
        r[axis] = np.radians(a)
        e.rotation_euler = r
        e.keyframe_insert('rotation_euler', frame=f)
    act = e.animation_data.action
    for l in act.layers:
        for st in l.strips:
            for b in st.channelbags:
                for c in b.fcurves:
                    for q in c.keyframe_points:
                        q.interpolation = 'LINEAR'


# ── съёмка ──
def shoot(name, build, frame, scale, yaw=0.0, pitch=7.0, shift=0.0, shadow=True, moving=None, quality=90, px=6.0, key=5.6, sky=0.62, frames=1, folder='gear'):
    """frame: ширина, сколько выше и ниже земли, в метрах карты. scale: метров карты в метре модели.
    yaw поворачивает вещь к зрителю, pitch показывает её немного сверху.
    frames: сколько поворотов винта снять в ряд, build получает номер"""
    strip = [take(name, (lambda k=k: build(k)) if frames > 1 else build, frame, scale, yaw, pitch, shift, shadow, moving, px, key, sky) for k in range(frames)]
    save(f'{folder}/{name}.webp', np.concatenate(strip, 1), quality)


def take(name, build, frame, scale, yaw, pitch, shift, shadow, moving, px, key, sky):
    wide, high, low = (v / scale for v in frame)
    tall = high + low
    s = scene(clear=True)
    w = s.world
    w.use_nodes = True
    t = w.node_tree
    env, mp, tc = t.nodes.new('ShaderNodeTexEnvironment'), t.nodes.new('ShaderNodeMapping'), t.nodes.new('ShaderNodeTexCoord')
    env.image = bpy.data.images.load(LIGHT)
    mp.inputs['Rotation'].default_value = (0, 0, np.radians(150))
    t.links.new(tc.outputs['Generated'], mp.inputs[0])
    t.links.new(mp.outputs[0], env.inputs[0])
    t.links.new(env.outputs[0], t.nodes['Background'].inputs[0])
    t.nodes['Background'].inputs[1].default_value = sky
    build()
    root = bpy.data.objects.new('стол', None)
    bpy.context.collection.objects.link(root)
    for o in list(bpy.context.scene.objects):
        if o is not root and o.parent is None:
            o.parent = root
    root.rotation_euler = (0, 0, np.radians(yaw))
    if moving:
        moving(root)
    if shadow:  # земля ловит только тень
        n = 40
        a = np.arange(n) / n * 2 * np.pi
        R = wide * 1.2
        g = solid('тень', [(R * np.cos(q), R * np.sin(q), 0) for q in a], [tuple(range(n))], paint('земля', 1, 0, '#4a4030'))
        g.is_shadow_catcher = True
    sun((-0.70, -0.62, 0.50), '#ffcf9a', key)
    sun((0.9, 0.35, 0.35), '#a9c4ff', key * 0.16)
    dist = 5.2 * max(wide, tall)
    eye = dist * np.tan(np.radians(pitch))
    cam = camera((shift / scale, -dist, eye), 36, 36 * dist / wide, ((high - low) / 2 - eye) / wide, (dist * 0.2, dist * 3))
    cam.sensor_fit = 'HORIZONTAL'
    tmp = os.path.join(TMP, f'fleet-{name}.png')
    k = PX or px
    s.cycles.transparent_max_bounces = 12
    s.cycles.use_preview_denoising = False
    render(tmp, round(frame[0] * k), round((frame[1] + frame[2]) * k), SAMPLES)
    p = film(tmp)
    # край кадра растворяется: тень не должна обрываться линией
    h, wd = p.shape[:2]
    fade = np.clip(np.minimum(np.arange(wd), np.arange(wd)[::-1]) / (wd * 0.05), 0, 1)
    if shadow:
        ground = np.arange(h)[:, None] > h * (1 - (frame[2] + 14) / (frame[1] + frame[2]))
        p[..., 3] *= np.where(ground, fade[None, :], 1)
        p[..., 3] *= np.clip((h - np.arange(h)) / (h * 0.03), 0, 1)[:, None]
    return p
