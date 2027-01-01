"""Воздух: дымка по дали и высоте, туман в низинах, солнце и свет неба. Объёма нет: дымка считается в материале."""
from valley.world import *

SUN = (-0.92, -0.20, 0.27)  # то же солнце, что у прежнего пейзажа: низко слева


class Tree:
    """узлы cine.node, calc, curve умеют работать с материалом: группе узлов даём тот же вид"""

    def __init__(self, tree):
        self.node_tree = tree


def blend(m, a, b, t):
    n = node(m, 'Mix')
    n.data_type = 'RGBA'
    for i, v in ((0, t), (6, a), (7, b)):
        if hasattr(v, 'links'):
            wire(m, (v, n.inputs[i]))
        else:
            n.inputs[i].default_value = v if i == 0 else (*v, 1)
    return n.outputs[2]


def haze():
    """группа узлов «поверхность → поверхность в дымке». Одна на все материалы сцены"""
    if 'дымка' in bpy.data.node_groups:
        return bpy.data.node_groups['дымка']
    g = bpy.data.node_groups.new('дымка', 'ShaderNodeTree')
    g.interface.new_socket('Shader', in_out='INPUT', socket_type='NodeSocketShader')
    g.interface.new_socket('Shader', in_out='OUTPUT', socket_type='NodeSocketShader')
    m, gin, gout = Tree(g), g.nodes.new('NodeGroupInput'), g.nodes.new('NodeGroupOutput')
    pos, xyz = node(m, 'NewGeometry'), node(m, 'SeparateXYZ')
    wire(m, (pos.outputs['Position'], xyz.inputs[0]))
    x, y, z = xyz.outputs
    # даль: воздух гуще внизу, поэтому подножия тонут, а вершины чистые
    thick = calc(m, 'MULTIPLY', calc(m, 'MAXIMUM', calc(m, 'SUBTRACT', y, 7), 0), calc(m, 'POWER', 2.718, calc(m, 'MULTIPLY', calc(m, 'MAXIMUM', z, 0), -1 / 9)))
    far = calc(m, 'SUBTRACT', 1, calc(m, 'POWER', 2.718, calc(m, 'MULTIPLY', thick, -1 / 80)))
    # туман лежит на дне долины: чем дальше сквозь него смотришь, тем он плотнее, кверху тает. Шум рвёт его на полосы
    big, fine = node(m, 'TexNoise', Scale=0.13, Detail=2.0), node(m, 'TexNoise', Scale=0.9, Detail=3.0)
    flat = node(m, 'VectorMath')
    flat.operation = 'MULTIPLY'
    flat.inputs[1].default_value = (1, 1, 0.3)
    wire(m, (pos.outputs['Position'], flat.inputs[0]), (flat.outputs[0], big.inputs['Vector']), (flat.outputs[0], fine.inputs['Vector']))
    bed = calc(m, 'ADD', -0.45, calc(m, 'MULTIPLY', calc(m, 'MAXIMUM', calc(m, 'SUBTRACT', y, 24), 0), 0.03))
    lift = calc(m, 'ADD', calc(m, 'MULTIPLY', curve(m, big.outputs[0], 0.3, 0.7), 0.55), calc(m, 'MULTIPLY', fine.outputs[0], 0.25))  # где туман поднялся выше
    over = calc(m, 'MAXIMUM', calc(m, 'SUBTRACT', calc(m, 'SUBTRACT', z, bed), lift), 0)
    mist = calc(m, 'MULTIPLY', calc(m, 'MULTIPLY', calc(m, 'MAXIMUM', calc(m, 'SUBTRACT', y, 18.5), 0), curve(m, big.outputs[0], 0.32, 0.62, 0.12, 1)), calc(m, 'POWER', 2.718, calc(m, 'MULTIPLY', over, -1 / 0.28)))
    low = calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', 1, calc(m, 'POWER', 2.718, calc(m, 'MULTIPLY', mist, -1 / 7))), 0.8)
    fac = calc(m, 'SUBTRACT', 1, calc(m, 'MULTIPLY', calc(m, 'SUBTRACT', 1, far), calc(m, 'SUBTRACT', 1, low)))
    # цвет: у солнца тёплый, справа холодный, наверху синее
    u = calc(m, 'DIVIDE', calc(m, 'SUBTRACT', x, CX), calc(m, 'MULTIPLY', calc(m, 'ADD', y, DIST), HALF / DIST))
    tone = blend(m, hx(COOL), hx(WARM), curve(m, u, 0.56, -1.2))
    tone = blend(m, tone, hx('#8fa9c9'), curve(m, z, 2.6, 9.0, 0, 0.55))
    em, mx = node(m, 'Emission', Strength=0.95), node(m, 'MixShader')
    wire(m, (tone, em.inputs[0]), (fac, mx.inputs[0]), (gin.outputs[0], mx.inputs[1]), (em.outputs[0], mx.inputs[2]), (mx.outputs[0], gout.inputs[0]))
    return g


def air(m, tint=0.0):
    """вешает дымку на материал. tint: насколько экземпляры расходятся в цвете"""
    if tint:
        tinted(m, tint)
    out, g = m.node_tree.nodes['Material Output'], node(m, 'Group')
    g.node_tree = haze()
    wire(m, (out.inputs[0].links[0].from_socket, g.inputs[0]), (g.outputs[0], out.inputs[0]))
    m.cycles.emission_sampling = 'NONE'  # дымка светится сама, но лампой её не считаем
    return m


def light():
    """солнце и небо: сверху синее, у горизонта слева тёплое, справа холодное. От неба холодные тени и отражения в воде"""
    sun(SUN, '#ffbd80', 7.6)
    w = bpy.context.scene.world
    m, bg = Tree(w.node_tree), w.node_tree.nodes['Background']
    co, xyz = node(m, 'TexCoord'), node(m, 'SeparateXYZ')
    wire(m, (co.outputs['Generated'], xyz.inputs[0]))
    x, y, z = xyz.outputs
    rim = blend(m, hx('#a9bcd8'), hx('#ffcf9a'), calc(m, 'MULTIPLY', curve(m, x, -0.35, -0.95), curve(m, z, 0.45, 0.05)))
    sky = blend(m, rim, hx('#5b86bd'), curve(m, z, 0.0, 0.55))
    sky = blend(m, sky, hx('#4a4336'), curve(m, z, 0.0, -0.12))
    wire(m, (sky, bg.inputs[0]))
    bg.inputs[1].default_value = 0.55
