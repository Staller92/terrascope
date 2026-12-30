"""Кадр стиля: срез земли по настоящей карте из игры.
npm run world -- copper 12        сначала карта
python3 art/blender/slice.py day  art/out/style-day.png 1280 48
Работает и внутри Blender: blender -b -P art/blender/slice.py -- day art/out/style-day.png"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from kit import *

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
STYLE, OUT = args[0] if args else 'day', os.path.abspath(args[1] if len(args) > 1 else 'art/out/style.png')
WIDTH, SAMPLES = int(args[2]) if len(args) > 2 else 1280, int(args[3]) if len(args) > 3 else 48
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W = json.load(open(os.path.join(ROOT, 'art/out/world.json')))
U = 100.0  # метров в единице сцены

STYLES = {
    # ясный день, природные цвета, мелкая фактура
    'day': dict(flat=False, rocks=['#5b4331', '#9a4a35', '#d1a264', '#6f6a70', '#c4b08c', '#3d3c46'], grass=('#5f7a2e', '#93a04a'), rock=('#6d6a68', '#9a948c'), snow='#f1f5fa', pine=('#1f3d24', '#38562c'), sky=('#4f86bd', '#cfe0ea'), haze='#b9cfdd', sun=('#fff0d8', 4.2, 38, -42), amb=0.75, detail=1.0),
    # вечер, крупные грани, мало оттенков
    'dusk': dict(flat=True, rocks=['#4b3a48', '#a5505a', '#dba36a', '#5f638c', '#c3b2b4', '#2b2f52'], grass=('#4f6f56', '#9aa062'), rock=('#5c5470', '#8f7f92'), snow='#ffe3d2', pine=('#223a3c', '#3d5a45'), sky=('#34406f', '#ffb98a'), haze='#c98f92', sun=('#ffc79a', 3.6, 30, -52), amb=0.95, detail=0.3),
}
S = STYLES[STYLE]
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(W['seed'])

xs = np.array(W['xs'], float)
target = next(b for b in W['bodies'] if b['target'])
SPAN = 1900.0  # сколько метров в кадре
X0 = float(np.clip(target['x'] - SPAN * 0.42, 0, W['W'] - SPAN))
pad = 500
layer = lambda k, x: np.interp(x, xs, W['layers'][k])

# ─── срез: одна плотная сетка, цвет и рельеф породы считаем сами ───
NX, NZ = (2100, 1000) if not S['flat'] else (420, 230)
x = np.linspace(X0 - pad, X0 + SPAN + pad, NX)
g = layer(0, x)
t = np.linspace(0, 1, NZ) ** 1.05
Z = g[None] + t[:, None] * (1150 - g[None])  # глубина, метры
X = np.broadcast_to(x, Z.shape)
if S['flat']:
    X = X + (rng.random(Z.shape) - 0.5) * 7
    Z = Z + (rng.random(Z.shape) - 0.5) * 4.5 * (t[:, None] > 0.005)
wob = (fbm(X / 26, Z / 26, 3) - 0.5) * 9 * S['detail']
edge = [np.broadcast_to(layer(k, x), Z.shape) for k in range(6)]
K = sum((Z + wob >= edge[k]).astype(int) for k in range(1, 6))
D = Z - np.choose(K, edge)  # от кровли своего слоя
col = np.array([hexrgb(c) for c in S['rocks']])[K]
rel = np.zeros(Z.shape)
fine = fbm(X / 9, Z / 9, 11)
big = fbm(X / 120, Z / 70, 23)

def on(k, shade, relief):
    global col, rel
    m = K == k
    col = np.where(m[..., None], col * np.clip(shade, 0.25, 1.9)[..., None], col)
    rel = np.where(m, relief, rel)

d = S['detail']
f1, f2, who = cells(X / 15, Z / 12, 31)
on(0, 0.75 + 0.5 * fine + 0.35 * d * (f1 < 0.2), 2 + 5 * fine + 3 * d * smooth(0.34, 0.1, f1))
c1 = np.abs(noise(X / 13 + 0.7 * noise(X / 40, Z / 40, 7), Z / 95, 41) - 0.5)
on(1, 0.8 + 0.35 * big + 0.2 * fine - 0.35 * d * (c1 < 0.05), 5 + 5 * big - 5 * d * smooth(0.09, 0, c1))
bed = noise(X / 260, (Z + 0.10 * X + 14 * noise(X / 90, Z / 60, 51)) / 5.5, 52)
on(2, 0.72 + 0.42 * bed + 0.22 * fine, 6 + 6 * bed * d + 5 * big)
lam = noise(X / 170, (D + 7 * noise(X / 130, Z / 90, 61)) / 3.6, 62)
on(3, 0.62 + 0.62 * lam + 0.15 * fine, 5 + 8 * lam * d + 6 * big)
l1, l2, lw = cells(X / 58 + 0.5 * noise(X / 50, Z / 34, 70), D / 21 + 0.35 * noise(X / 44, Z / 30, 71), 72)
joint = smooth(0.13, 0.02, l2 - l1)
bed4 = noise(X / 200, D / 9, 75)
on(4, 0.8 + 0.22 * lw + 0.16 * fine + 0.14 * bed4 - 0.42 * joint * d, 8 + 9 * lw + 3 * bed4 - 7 * joint * d)
g1, g2, gw = cells(X / 52 + 0.4 * noise(X / 30, Z / 30, 81), Z / 44, 82)
on(5, 0.7 + 0.55 * gw + 0.35 * fine + 0.5 * d * (noise(X / 3, Z / 3, 84) > 0.86), 10 + 15 * gw + 10 * smooth(0, 0.3, g2 - g1))
rel += 3 * K  # нижние слои чуть выступают: на кромке ложится свет
rel -= 5 * smooth(5, 0, np.abs(D)) * (K > 0)
col *= (1 - 0.42 * smooth(7, 0, D) * (K > 0))[..., None]
for f in W['faults']:
    e = np.abs(X - f['x'] - f['k'] * (Z - layer(0, f['x'])))
    col *= (1 - 0.7 * smooth(6, 1, e))[..., None]
    rel -= 14 * smooth(7, 0, e)

# ─── тела ───
glow = {'copper': ('#2f9d7a', '#d07a3c'), 'iron': ('#7a2a1c', '#d2553a'), 'gold': ('#b8862a', '#ffd257'), 'water': ('#1c5f92', '#4aa7dd'), 'void': ('#050507', '#0b0b0f'), 'hard': ('#2b2440', '#56477a'), 'graphite': ('#15181c', '#474f58'), 'oil': ('#0b080a', '#2a2026'), 'diamond': ('#6f8791', '#dff8ff'), 'uranium': ('#4a5220', '#d9e84a'), 'thor': ('#8a5a52', '#d79a90')}
for b in W['bodies']:
    dx, dz = X - b['x'], Z - b['y']
    r = np.hypot((dx * np.cos(b['t']) + dz * np.sin(b['t'])) / b['a'], (-dx * np.sin(b['t']) + dz * np.cos(b['t'])) / b['b'])
    r = r + 0.22 * (fbm(X / 22, Z / 22, 91) - 0.5)
    m = r < 1
    if not m.any() or b['type'] not in glow:
        continue
    lo, hi = (hexrgb(c) for c in glow[b['type']])
    q1, q2, qw = cells(X / 11, Z / 11, 97)
    body = mix(lo, hi, np.clip(qw * 1.2 * smooth(0.02, 0.2, q2 - q1) if b['type'] not in ('water', 'void', 'oil') else 0.6 * noise(X / 40, Z / 7, 98), 0, 1))
    col = np.where(m[..., None], body, col)
    rel = np.where(m, {'void': -55, 'water': -14, 'oil': -14}.get(b['type'], 14 + 13 * qw), rel)

P = np.stack([(X - X0) / U, -rel / U, -Z / U], -1)
grid_mesh('срез', P, col, paint('порода', 0.88), S['flat'])

# ─── земля сверху: луг, холмы, горы вдали ───
GX, GY = (900, 620) if not S['flat'] else (210, 150)
gx = np.linspace(X0 - 2600, X0 + SPAN + 2600, GX)
gy = 5200 * np.linspace(0, 1, GY) ** 1.9
Xg, Yg = np.meshgrid(gx, gy)
side = 1 - Xg / W['W'] if W['flip'] else Xg / W['W']
side = np.clip(1 - side, 0, 1)  # 1 у гор, 0 у озера
if S['flat']:
    Xg = Xg + (rng.random(Xg.shape) - 0.5) * 22
hill = fbm(Xg / 420, Yg / 420, 101) - 0.42
ridge = ridged(Xg / 1500 + 0.3 * hill, Yg / 1300, 121, 4 if S['flat'] else 8)
H = -layer(0, Xg) + smooth(0, 500, Yg) * (hill * 150 + 25) + smooth(1900, 4300, Yg) * (0.4 + 0.75 * side) * (ridge**1.3) * 1080 + 4 * fbm(Xg / 9, Yg / 9, 127) * smooth(900, 0, Yg)
river = np.abs(Yg - (330 + 130 * np.sin(Xg / 380 + 1) + 60 * np.sin(Xg / 150)))
bank = smooth(95, 30, river)
H = H * (1 - bank) + (-layer(0, Xg) - 16) * bank
gyH, gxH = np.gradient(H, axis=0) / np.gradient(Yg, axis=0), np.gradient(H, axis=1) / np.gradient(Xg, axis=1)
slope = np.hypot(gxH, gyH)
n = fbm(Xg / 60, Yg / 60, 131)
C = mix(hexrgb(S['grass'][0]), hexrgb(S['grass'][1]), np.clip(n * 1.6 - 0.3, 0, 1))
C = mix(C, mix(hexrgb(S['rock'][0]), hexrgb(S['rock'][1]), n), smooth(0.36, 0.62, slope + 0.25 * (n - 0.5)))
C = mix(C, hexrgb(S['snow']), smooth(300, 420, H + 230 * (n - 0.5)) * smooth(1.9, 0.9, slope))
C = mix(C, hexrgb('#a08a62'), smooth(0.35, 0.95, bank) * (bank < 0.97))
C = mix(C, hexrgb(S['haze']), 0.62 * smooth(700, 5200, Yg) ** 1.3)
grid_mesh('земля', np.stack([(Xg - X0) / U, Yg / U, H / U], -1), C, paint('трава', 0.95), S['flat'])
water = paint('вода', 0.08, 0, '#3f7f9c' if STYLE == 'day' else '#6a6f9a')
wx = np.linspace(X0 - 2600, X0 + SPAN + 2600, 60)
wv = [((q - X0) / U, y / U, (-layer(0, q) - 9) / U) for y in (90, 640) for q in wx]
solid('река', wv, [(i, i + 1, 61 + i, 60 + i) for i in range(59)], water)

# ─── ели ───
def pine(name, seed):
    r = np.random.default_rng(seed)
    m = paint(name, 0.95, 0, S['pine'][seed % 2])
    v, f = [], []
    for j in range(4 if S['flat'] else 7):
        lev = 4 if S['flat'] else 7
        z0, w = 0.12 + 0.8 * j / lev, 0.27 * (1 - j / (lev + 0.6))
        k, b0 = (6 if S['flat'] else 11), len(v)
        for i in range(k):
            a = 2 * np.pi * i / k + j
            q = w * (0.75 + 0.5 * r.random())
            v.append((q * np.cos(a), q * np.sin(a), z0 - 0.03 * r.random()))
        v.append((0, 0, z0 + 1.25 / lev + 0.05))
        f += [(b0 + i, b0 + (i + 1) % k, b0 + k) for i in range(k)]
    o = solid(name, v, f, m)
    o.location = (0, 0, -100)
    return o

pines = [pine(f'ель {i}', i) for i in range(4)]
def height(px, py):
    i = np.clip(np.searchsorted(gx, px), 1, GX - 1)
    j = np.clip(np.searchsorted(gy, py), 1, GY - 1)
    return H[j, i], slope[j, i], bank[j, i]
RIG = W['route'][0][0]
placed = 0
while placed < (1500 if not S['flat'] else 700):
    px, py = X0 - 1200 + rng.random() * (SPAN + 2400), 25 + 2300 * rng.random() ** 1.7
    dens = fbm(np.array([px / 260]), np.array([py / 260]), 141)[0]
    h, sl, bk = height(px, py)
    if dens < 0.47 or sl > 0.55 or bk > 0.03 or (abs(px - RIG) < 190 and py < 260):
        continue
    o = bpy.data.objects.new('ель', pines[int(rng.random() * 4)].data)
    s = 0.46 * (0.7 + 0.7 * rng.random())
    o.location, o.scale, o.rotation_euler = ((px - X0) / U, py / U, h / U - 0.02), (s, s, s * 1.25), (0, 0, rng.random() * 6)
    bpy.context.collection.objects.link(o)
    placed += 1

# ─── вышка и труба к руде ───
steel, yellow, dark = paint('сталь', 0.35, 0.9, '#aeb6bd'), paint('жёлтый', 0.45, 0, '#e2a020'), paint('тёмный', 0.6, 0.3, '#22272d')
rx, rz = (RIG - X0) / U, -layer(0, RIG) / U
parts, ry, top = [], 0.55, 1.55
for sx in (-1, 1):
    for sy in (-1, 1):
        parts.append(beam((rx + sx * 0.24, ry + sy * 0.22, rz), (rx + sx * 0.07, ry + sy * 0.07, rz + top), 0.022, yellow))
for i in range(6):
    a, b = i / 6, (i + 1) / 6
    wa, wb, za, zb = 0.24 - 0.17 * a, 0.24 - 0.17 * b, rz + top * a, rz + top * b
    for sy in (-1, 1):
        parts.append(beam((rx - wa, ry + sy * wa * 0.92, za), (rx + wb, ry + sy * wb * 0.92, zb), 0.011, yellow))
        parts.append(beam((rx + wa, ry + sy * wa * 0.92, za), (rx - wb, ry + sy * wb * 0.92, zb), 0.011, yellow))
parts += [beam((rx, ry, rz + top), (rx, ry, rz + top + 0.16), 0.06, dark, 8), beam((rx - 0.62, ry, rz + 0.13), (rx - 0.28, ry, rz + 0.13), 0.16, dark), beam((rx + 0.3, ry, rz + 0.1), (rx + 0.75, ry, rz + 0.1), 0.12, yellow)]
parts.append(beam((rx - 0.9, ry, rz + 0.0), (rx + 0.95, ry, rz + 0.0), 0.05, dark))
way = np.array(W['route'])  # дорогу трубы посчитали правила игры
q = np.linspace(0, 1, 60)
px, pz = np.interp(q, np.linspace(0, 1, len(way)), (way[:, 0] - X0) / U), np.interp(q, np.linspace(0, 1, len(way)), -way[:, 1] / U)
pz[0] = rz + 0.1
yy = -0.42
for i in range(59):
    parts.append(beam((px[i], yy, pz[i]), (px[i + 1], yy, pz[i + 1]), 0.045, steel, 12))
    if i % 5 == 0:
        dx, dz = px[i + 1] - px[i], pz[i + 1] - pz[i]
        L = np.hypot(dx, dz)
        parts.append(beam((px[i], yy, pz[i]), (px[i] + dx / L * 0.07, yy, pz[i] + dz / L * 0.07), 0.066, dark, 12))
parts.append(beam((px[-1], yy, pz[-1] + 0.1), (px[-1], yy, pz[-1] - 0.06), 0.1, yellow, 8))
lamp = bpy.data.lights.new('искра', 'POINT')
lamp.energy, lamp.color, lamp.shadow_soft_size = 26, (1, 0.72, 0.35), 0.08
lo = bpy.data.objects.new('искра', lamp)
lo.location = (px[-1], -0.75, pz[-1] - 0.05)
bpy.context.collection.objects.link(lo)

# ─── свет, небо, камера ───
sun = bpy.data.lights.new('солнце', 'SUN')
sun.color, sun.energy, sun.angle = hexrgb(S['sun'][0]), S['sun'][1], 0.03
so = bpy.data.objects.new('солнце', sun)
so.rotation_euler = (np.radians(90 - S['sun'][2]), 0, np.radians(S['sun'][3]))
bpy.context.collection.objects.link(so)
w = bpy.data.worlds.new('небо')
bpy.context.scene.world = w
w.use_nodes = True
nt = w.node_tree
bg = nt.nodes['Background']
tc, sep, ramp, mr = (nt.nodes.new(k) for k in ('ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeValToRGB', 'ShaderNodeMapRange'))
nt.links.new(tc.outputs['Generated'], sep.inputs[0])
nt.links.new(sep.outputs['Z'], mr.inputs[0])
mr.inputs[1].default_value, mr.inputs[2].default_value = 0.0, 0.1
nt.links.new(mr.outputs[0], ramp.inputs[0])
ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*hexrgb(S['sky'][1]), 1), (*hexrgb(S['sky'][0]), 1)
# лёгкие облака: шум, сильно вытянутый вдоль горизонта
mp, nz, cr, mx = (nt.nodes.new(k) for k in ('ShaderNodeMapping', 'ShaderNodeTexNoise', 'ShaderNodeValToRGB', 'ShaderNodeMix'))
mp.inputs['Scale'].default_value = (5, 5, 34)
nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value = 1.6, 7
cr.color_ramp.elements[0].position, cr.color_ramp.elements[1].position = 0.5, 0.72
mx.data_type = 'RGBA'
nt.links.new(tc.outputs['Generated'], mp.inputs[0])
nt.links.new(mp.outputs[0], nz.inputs[0])
nt.links.new(nz.outputs[0], cr.inputs[0])
nt.links.new(cr.outputs[0], mx.inputs[0])
nt.links.new(ramp.outputs[0], mx.inputs[6])
mx.inputs[7].default_value = (*hexrgb('#ffffff' if STYLE == 'day' else '#ffd9c0'), 1)
nt.links.new(mx.outputs[2], bg.inputs[0])
bg.inputs[1].default_value = S['amb']

HEIGHT = WIDTH * 9 // 16
cam = bpy.data.cameras.new('камера')
cam.sensor_width, cam.lens = 36, 70
co = bpy.data.objects.new('камера', cam)
dist = SPAN / U * cam.lens / 36
mid = -layer(0, X0 + SPAN / 2) / U
co.location = (SPAN / U / 2, -dist, mid + 1.4)
cam.shift_y = -(1.4 + SPAN / U * 9 / 16 / 2 - 3.6) / (SPAN / U)  # взгляд прямо, без наклона: срез не заваливается
co.rotation_euler = (np.pi / 2, 0, 0)
cam.clip_end = 500
bpy.context.collection.objects.link(co)
bpy.context.scene.camera = co
os.makedirs(os.path.dirname(OUT), exist_ok=True)
render(OUT, WIDTH, HEIGHT, SAMPLES)
print('Готово', OUT)
