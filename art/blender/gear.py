"""Техника для съёмок: каждая вещь отдельной картинкой. python3 art/blender/gear.py [имя]
Вид сбоку, начало координат внизу посередине, числа в метрах карты: техника крупнее жизни, иначе её не видно."""
from cine import *

NAMES, PX = sys.argv[1:], float(os.environ.get('PX', 4))


def shades():
    P = lambda *a: paint(*a)
    return {
        'steel': P('сталь', 0.3, 0.95, '#cbc5ba'), 'dark': P('тёмный', 0.5, 0.4, '#25282d'), 'tyre': P('шина', 0.9, 0, '#17181a'),
        'orange': P('оранжевый', 0.4, 0.1, '#e8731c'), 'yellow': P('жёлтый', 0.4, 0.1, '#f2b93a'), 'white': P('белый', 0.4, 0.05, '#e9e4d8'),
        'red': P('красный', 0.4, 0.1, '#c23a22'), 'glass': P('стекло', 0.08, 0.3, '#1d3440'), 'green': P('зелёный', 0.45, 0.1, '#4f7a3a'),
        'lamp': P('огонь', 0.5, 0, '#ffcf87', '#ffb45a', 6), 'cyan': P('экран', 0.4, 0, '#7ff0ff', '#5fe6ff', 4), 'rope': P('трос', 0.7, 0.2, '#6f6a60'),
    }


def m3(*p):
    return np.array(p, float) / U


def B(x, y, z, w, d, h, m):
    return box(m3(x, y, z), m3(w, d, h), m)


def T(pts, r, m, sides=20):
    return tube([m3(*p) for p in pts], np.asarray(r, float) / U, m, sides)


def orb(x, y, z, w, d, h, m):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=20, radius=1)
    v, f = [np.array(q.co) * m3(w, d, h) / 2 + m3(x, y, z) for q in bm.verts], [[q.index for q in p.verts] for p in bm.faces]
    bm.free()
    return solid('шар', v, f, m, True)


def blur(x, y, z, r, tone='#d8dde2', a=0.32):
    """крутящийся винт: полупрозрачный диск"""
    m = paint('винт', 0.5, 0, tone)
    m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = a
    q = np.arange(48) / 48 * 2 * np.pi
    return solid('винт', [m3(x + r * np.cos(t), y + r * 0.9 * np.sin(t), z) for t in q], [tuple(range(48))], m)


def wheel(x, y, r, c):
    T([(x, y - 7, r), (x, y - 6, r), (x, y + 6, r), (x, y + 7, r)], [r * 0.9, r, r, r * 0.9], c['tyre'], 28)
    T([(x, y - 8, r), (x, y - 6, r)], [r * 0.5, r * 0.55], c['steel'], 16)


def drone(c):  # магнитометр висит на тросе подальше от моторов
    orb(0, 0, 74, 34, 26, 15, c['dark'])
    orb(-3, -2, 79, 24, 18, 11, c['orange'])
    B(0, -8, 66, 14, 8, 6, c['white'])
    for x, y in ((-44, -10), (-30, 16), (0, -20), (0, 20), (44, -10), (30, 16)):
        T([(0, 0, 74), (x, y, 78)], 1.7, c['dark'], 8)
        T([(x, y, 76), (x, y, 85)], 3.2, c['steel'], 12)
        blur(x, y, 86, 19)
    for s in (-1, 1):
        T([(s * 8, -4, 68), (s * 15, -6, 56), (s * 17, -6, 54)], 1.2, c['steel'], 8)
    T([(-17, -6, 54), (17, -6, 54)], 1.2, c['steel'], 8)
    T([(0, 0, 66), (0, 0, 24)], 0.7, c['rope'], 6)
    T([(-26, 0, 16), (-19, 0, 16), (-8, 0, 16), (12, 0, 16), (22, 0, 16), (27, 0, 16)], [0.6, 4.4, 6.2, 6.2, 4.4, 1.5], c['yellow'], 20)
    for y, z in ((0, 25), (8, 13), (-8, 13)):
        B(24, y * 0.7, 16 + (z - 16) * 0.6, 9, 1.5, 9, c['red'])


def heli(c):  # под брюхом кристалл, который считает гамма-лучи
    orb(-10, 0, 45, 84, 34, 38, c['white'])
    orb(-30, -2, 48, 46, 32, 30, c['glass'])
    orb(6, 0, 55, 46, 26, 22, c['red'])
    T([(20, 0, 50), (60, 0, 53), (92, 0, 57)], [11, 5.5, 3], c['white'], 20)
    B(90, 0, 66, 9, 2, 24, c['red'])
    B(80, 0, 55, 14, 24, 1.6, c['red'])
    blur(94, -4, 64, 1, a=0.0)
    m = blur(0, 0, 0, 11)
    for v in m.data.vertices:
        x, y = v.co.x, v.co.y
        v.co = m3(94, -5, 64) + np.array([x, 0, y / 0.9])
    T([(-4, 0, 62), (-4, 0, 76)], 3, c['dark'], 12)
    blur(-4, 0, 77, 92, a=0.26)
    for y in (-13, 13):
        T([(-46, y, 15), (-40, y, 12), (24, y, 12)], 1.6, c['dark'], 10)
        for x in (-28, 10):
            T([(x, y * 0.6, 32), (x, y, 12)], 1.4, c['dark'], 8)
    B(-8, -4, 22, 40, 16, 9, c['yellow'])
    B(-8, -12.5, 22, 30, 1, 4, c['dark'])
    B(-50, -3, 36, 3, 3, 3, c['lamp'])


def truck(c):  # виброисточник: посередине плита, которой он бьёт в землю
    for x in (-68, -44, 44, 68):
        wheel(x, -20, 14, c)
        wheel(x, 20, 14, c)
    B(0, 0, 27, 172, 30, 8, c['dark'])
    B(-70, 0, 47, 34, 40, 34, c['orange'])
    B(-74, 0, 66, 26, 38, 8, c['orange'])
    B(-78, -20.4, 54, 16, 1.4, 14, c['glass'])
    B(-87.4, 0, 54, 1.4, 32, 14, c['glass'])
    B(-88, -14, 38, 2, 7, 5, c['lamp'])
    B(-88, 14, 38, 2, 7, 5, c['lamp'])
    B(-40, 0, 46, 22, 36, 30, c['white'])
    for x in (-47, -42, -37, -32):
        B(x, -18.4, 48, 2.4, 1, 18, c['dark'])
    T([(-24, -10, 31), (-24, -10, 68), (-24, -10, 74)], [2.6, 2.6, 3.4], c['steel'], 12)
    B(58, 0, 43, 52, 36, 24, c['orange'])
    for x in (40, 52, 64, 76):
        B(x, -18.6, 43, 2, 1.4, 22, c['dark'])
    B(58, 0, 57, 54, 38, 3, c['dark'])
    for s in (-1, 1):  # гидравлика плиты
        T([(4 + s * 13, -8, 78), (4 + s * 13, -8, 34)], 4, c['steel'], 16)
        T([(4 + s * 13, -8, 40), (4 + s * 13, -8, 8)], 2.6, c['white'], 14)
    B(4, -8, 80, 40, 22, 6, c['yellow'])
    B(4, -8, 22, 26, 20, 18, c['red'])
    B(4, -8, 5, 46, 34, 7, c['steel'])
    B(-70, 0, 72, 8, 10, 4, c['lamp'])


def gravimeter(c):  # чувствительный грузик в термосе на треноге
    for a in (-2.4, -0.7, 1.2):
        T([(5 * np.cos(a), 5 * np.sin(a), 34), (24 * np.cos(a), 18 * np.sin(a), 1)], 1.8, c['yellow'], 10)
    T([(0, 0, 32), (0, 0, 36), (0, 0, 37), (0, 0, 62), (0, 0, 63), (0, 0, 68)], [15, 15, 13, 13, 14, 9], c['white'], 32)
    T([(0, 0, 44), (0, 0, 50)], 13.4, c['orange'], 32)
    B(0, -13, 57, 12, 2, 7, c['cyan'])
    T([(-9, 0, 67), (-9, 0, 75), (9, 0, 75), (9, 0, 67)], 1.5, c['dark'], 8)


def auger(c):  # маленький бурок на гусеницах берёт пробу почвы
    for y in (-15, 15):
        T([(8, y, 10), (56, y, 10)], 9.5, c['tyre'], 20)
        for x in (10, 22, 33, 44, 55):
            T([(x, y - 9, 10), (x, y - 6, 10)], 6, c['steel'], 14)
        B(32, y, 10, 48, 12, 17, c['tyre'])
    B(36, 0, 30, 46, 32, 20, c['green'])
    B(46, 0, 44, 24, 28, 10, c['green'])
    for x in (38, 44, 50, 56):
        B(x, -16.4, 31, 2.2, 1, 12, c['dark'])
    B(14, -6, 40, 6, 6, 22, c['dark'])
    B(2, 0, 58, 7, 9, 108, c['yellow'])
    for z in range(12, 108, 12):
        B(-1.8, 0, z, 1.4, 6, 2.4, c['dark'])
    T([(20, 0, 38), (5, 0, 74)], 2.2, c['steel'], 10)
    B(-9, 0, 92, 15, 15, 15, c['red'])
    T([(-9, 0, 86), (-9, 0, 2)], 1.8, c['steel'], 10)
    for i in range(24):  # винт бурка
        a = i * 0.9
        T([(-9, 0, 8 + i * 2.9), (-9 + 6.5 * np.cos(a), 6.5 * np.sin(a), 9 + i * 2.9)], [2.6, 1.6], c['steel'], 6)
    B(52, -10, 51, 6, 6, 4, c['lamp'])


def station(c):  # прибор, который подаёт ток, и катушка кабеля
    B(-8, 0, 18, 46, 30, 28, c['orange'])
    B(-8, 0, 33, 48, 32, 3, c['dark'])
    B(-15, -15.6, 20, 20, 1.4, 14, c['cyan'])
    for x in (2, 8):
        T([(x, -17.5, 24), (x, -15, 24)], 2.4, c['yellow'], 12)
        T([(x, -17.5, 14), (x, -15, 14)], 2.4, c['red'], 12)
    T([(-22, 0, 34), (-22, 0, 41), (6, 0, 41), (6, 0, 34)], 1.6, c['dark'], 8)
    T([(34, -9, 18), (34, 9, 18)], 12, c['yellow'], 28)
    for y in (-10, 10):  # щёки катушки плоские: от центра к краю
        T([(34, y - 0.9, 18), (34, y - 0.8, 18), (34, y - 0.7, 18), (34, y + 0.8, 18)], [0.2, 9, 17, 17], c['steel'], 32)
    T([(34, -11.6, 18), (34, -11.4, 18), (34, -11, 18)], [0.2, 5, 5], c['red'], 20)


def peg(c):  # электрод: стальной штырь с зажимом
    T([(0, 0, -16), (0, 0, -8), (0, 0, 22)], [0.4, 1.7, 1.7], c['steel'], 12)
    T([(0, 0, 21), (0, 0, 27)], 3.6, c['red'], 14)
    B(0, -2, 15, 7, 5, 4, c['yellow'])


def geophone(c):  # слушает землю
    T([(0, 0, -10), (0, 0, 2)], [0.4, 1.8], c['steel'], 10)
    T([(0, 0, 2), (0, 0, 4), (0, 0, 13), (0, 0, 16)], [6, 7, 7, 4], c['orange'], 20)
    T([(0, 0, 15), (0, 0, 18)], 3, c['dark'], 12)


# кадр в метрах: ширина, сколько выше и ниже земли
GEAR = {drone: (140, 96, 4), heli: (204, 84, 4), truck: (190, 88, 6), gravimeter: (64, 82, 6), auger: (84, 116, 6), station: (104, 48, 6), peg: (14, 32, 20), geophone: (18, 22, 12)}
SHIFT = {auger: 24, station: 8}
FLYING = (drone, heli)  # нарисованы носом влево, а летят вправо
for make, (wide, high, low) in GEAR.items():
    name = make.__name__
    if NAMES and name not in NAMES:
        continue
    scene(clear=True)
    make(shades())
    if make in FLYING:
        for o in bpy.context.scene.objects:
            o.scale.x = -1
    sun((-0.74, -0.52, 0.42), '#ffc78e', 6.4)
    tall, dist, eye = high + low, 17.78, 0.75
    # матрица и линза в десять раз крупнее: меньше миллиметра Blender не принимает
    cam = camera((SHIFT.get(make, 0) / U, -dist, eye), 10 * wide / U, 10 * dist, ((high - low) / 2 / U - eye) / (wide / U), (0.1, 60))
    cam.sensor_fit = 'HORIZONTAL'
    tmp = os.path.join(TMP, f'gear-{name}.png')
    render(tmp, round(wide * PX), round(tall * PX), int(os.environ.get('SAMPLES', 48)))
    save(f'gear/{name}.webp', film(tmp), 92)
