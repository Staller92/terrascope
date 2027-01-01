"""Альпийская долина: новый пейзаж теми же слоями и в том же кадре, что land.py и sky.py. Облик valley, прежний пейзаж не тронут.
Сцена читает скачанные сканы (valley/scans.py), поэтому запускаем с ключом -I: python3 -I art/blender/valley.py
python3 art/blender/valley.py                 все слои в public/mods/valley
python3 art/blender/valley.py far mid         только эти
WIDTH=2048 SS=1 SAMPLES=12 OUT=/tmp/valley/draft python3 art/blender/valley.py mid      черновик: PNG в свою папку
SS: во сколько раз крупнее считать кадр перед уменьшением, от этого хвоя и трава чёткие
BOX=-1.2,-0.6 ...                             только кусок кадра: от и до в долях полукадра"""
import os, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # запуск с ключом -I: свои модули ищем только рядом с собой
from valley.flora import *
from valley.ground import *
from valley.props import bridge, hut
from valley.scans import dome, firs, scan
from valley.skies import clouds, sky
from valley.water import *

NAMES = sys.argv[1:] or ['sky', 'clouds', 'far', 'mid', 'near', 'edge']
WIDTH, SAMPLES, OUT, SS = int(os.environ.get('WIDTH', 4096)), int(os.environ.get('SAMPLES', 20)), os.environ.get('OUT'), int(os.environ.get('SS', 2))
BOX = [float(v) for v in os.environ['BOX'].split(',')] if 'BOX' in os.environ else None
FINE = float(np.clip(WIDTH / 4096, 0.4, 1.0))
GX = int(2400 * FINE)
UU = np.linspace(-1.08, 1.08, GX) * WIDEST
deep = lambda a, b, n: (DIST + a) * ((DIST + b) / (DIST + a)) ** np.linspace(0, 1, int(n * FINE)) - DIST  # ряды сетки: чем дальше, тем реже


# какие сканы лежат на земле слоя: плитка и сколько единиц сцены она занимает. Снимки с воздуха и скал растянуты до размеров пейзажа
LOOK = {
    'near': {'grass': ('aerial_grass_rock', 2.5)},
    'mid': {'grass': ('aerial_grass_rock', 3.0), 'scree': ('rocky_terrain_02', 1.4), 'gravel': ('river_small_rocks', 0.9), 'rock': ('cliff_side', ROCK, 'front'), 'moss': ('mossy_rock', 1.6)},
    'far': {'grass': ('aerial_grass_rock', 5.0), 'scree': ('rocky_terrain_02', 2.5), 'gravel': ('river_small_rocks', 1.5), 'rock': ('rock_face_03', 7.0), 'snow': ('snow_02', 5.0)},
}


# небо-снимок как заполняющий свет: только дальним слоям. У среза он гасит тёплый контраст, там свет прежний: солнце и синее небо
FILL = {'far': 0.3, 'mid': 0.3}


def keep(name, p, quality=90):
    if not OUT:
        return save(f'mods/valley/{name}.webp', p, {'far': 86, 'mid': 86}.get(name, quality))  # картинка не тяжелее 300 КБ
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray((np.clip(p, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, f'{name}.png'))


def shoot(name):
    """кадр слоя: та же камера и те же границы, что в land.py"""
    a, b, low, high = LAYERS[name]
    s = bpy.context.scene
    s.cycles.transparent_max_bounces = 24
    for q in bpy.data.materials:
        q.cycles.emission_sampling = 'NONE'
    camera((CX, -DIST, HORIZON), FW, FW * 32 / 36 / WIDEST, ((high + low) / 2 / U - HORIZON) / FW, (DIST + a, DIST + b)).sensor_width = FW
    if BOX:
        s.render.use_border = s.render.use_crop_to_border = True
        s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = BOX[0] / 4 + 0.5, BOX[1] / 4 + 0.5, 0, 1
    tmp = os.path.join(TMP, f'valley-{name}.png')
    render(tmp, WIDTH * SS, round(WIDTH * (high - low) / U / FW) * SS, SAMPLES)
    p = film(tmp)
    if SS > 1:  # уменьшаем с учётом прозрачности, иначе по краю ёлок пойдёт тёмная кайма
        h, w = p.shape[0] // SS, p.shape[1] // SS
        small = lambda q: q[:h * SS, :w * SS].reshape(h, SS, w, SS, -1).mean((1, 3))
        a = small(p[..., 3:])
        p = np.concatenate([small(p[..., :3] * p[..., 3:]) / np.maximum(a, 1e-4), a], -1)
    keep(name, p)


def forest(g, rng, y0, y1, cell, grow=1.0):
    """ели: в роще тесно и высоко, на опушке редко и мелко, одиночки на лугу"""
    firs = [spruce(i, needles()) for i in range(12)] if 'ель 00' not in bpy.data.objects else [bpy.data.objects[f'ель {i:02d}'] for i in range(12)]
    x, y, u = sow(g, rng, cell, y0, y1, lambda u, y: g.at(g.wood, u, y) ** 0.8 + 0.012 * (g.at(g.slope, u, y) < 0.5) * (np.minimum(g.at(g.near, u, y), g.at(g.lake, u, y)) > 0.4) * (g.at(g.snow, u, y) < 0.1) * (g.at(g.H, u, y) < 3.0))
    w, stand = g.at(g.wood, u, y), 0.25 + 0.95 * fbm(x / 3.5, y / 3.5, 201, 3)
    size = grow * stand * rng.uniform(0.5, 1.15, len(x)) * (0.5 + 0.5 * w) * (1 - 0.55 * smooth(2.0, 2.9, g.at(g.H, u, y)))
    sprout(f'лес {y0}', firs, x, y, g.at(g.H, u, y) - 0.02, np.maximum(size, 0.16), 0.5 + 1.1 * (fbm(x / 4, y / 4, 202, 3) - 0.5) + rng.normal(0, 0.16, len(x)))
    return len(x)


def far():
    g, rng = terrain('горы', UU, np.r_[17.02, deep(17.06, 97, 820)], 12.0, skirt=1.2, look=LOOK['far']), np.random.default_rng(31)
    n = forest(g, rng, 17.2, 36, 0.17) + forest(g, rng, 36, 64, 0.26, 1.3)
    stream(*RIVER, 61, wet('река'), 16.9)
    pond(wet('озеро', 0.03, 0.05))
    meadow(g, rng, 17.0, 36, 0.14 / FINE ** 0.5, 2.0)
    print('елей', n)


CRAG = (-2.2, -0.42, 13.7, 18.3)  # где стоит скальная стена: там сетка мельче


def mid():
    g, rng = terrain('долина', UU, deep(2.5, 25.6, 620), 24.0, CRAG, look=LOOK['mid']), np.random.default_rng(32)
    terrain('стена', np.linspace(CRAG[0] - 0.02, CRAG[1] + 0.03, int(1500 * FINE)), np.linspace(CRAG[2] - 0.2, CRAG[3] + 0.2, int(700 * FINE)), 24.0, look=LOOK['mid'])
    back = terrain('горы', UU[::3], deep(25.5, 97, 270), 12.0)  # горы нужны долине для теней и отражений в озере
    n = forest(g, rng, 3.5, 25.5, 0.15) + forest(back, rng, 25.6, 34, 0.2)
    water = wet('река')
    stream(*RIVER, 61, water, 2.5, 34)
    stream(*BROOK, 65, water)
    pond(wet('озеро', 0.03, 0.05))
    falls(g, spray('водопад'))
    meadow(g, rng, 9.8, 25.5, 0.06 / FINE ** 0.5, 1.3)
    hut(g, 0.33, 15.6, 0.45)
    bridge(g, (-0.47, 12.55), (-0.44, 13.85))
    print('елей', n)


def meadow(g, rng, y0, y1, cell, big=1.0, blades=False, lit=1.0, stones=1.0):
    """луг: кочки травы сплошь, цветы полянами, кусты и валуны россыпью, у воды ивняк.
    Камни берём со сканов, lit делает их светлее и серее, stones крупнее и глубже в дёрн. blades: трава тоже со сканов. Она точнее, но тусклее рисованной:
    на узкой полосе телефона важнее закатный блик, поэтому по умолчанию трава рисованная"""
    green, stone = needles('трава', 0.9, 0.7), needles('камень', 0.92, 0.35)
    tufts, shrubs = [tuft(i, green) for i in range(12)], [shrub(i, green) for i in range(6)]
    rocks = scan('boulder_01', unit='wide', spread=0.3, gain=1.9 * lit, sat=0.35 / lit ** 2) + scan('rock_moss_set_01', unit='wide', spread=0.3, gain=1.9 * lit, sat=0.7 / lit ** 2) if have('boulder_01', 'rock_moss_set_01') else [rock(i, stone) for i in range(6)]
    blades = scan('grass_medium_01', unit='wide', spread=0.9, leaf=0.45, gain=3.6, sat=1.15) if blades and have('grass_medium_01') else None
    if y1 > 9:
        x, y, u = sow(g, rng, 0.11, max(y0, 9.8), y1, lambda u, y: smooth(0.05, 0.25, np.minimum(g.at(g.near, u, y), g.at(g.lake, u, y))) * smooth(1.1, 0.5, np.minimum(g.at(g.near, u, y), g.at(g.lake, u, y))) * smooth(0.52, 0.66, fbm(to_x(u, y) / 1.2, y / 1.2, 216, 3)) * 0.4)
        sprout('ивняк', shrubs, x, y, g.at(g.H, u, y), rng.uniform(0.07, 0.2, len(x)), 0.55 + 0.45 * rng.random(len(x)), squash=rng.uniform(0.9, 1.5, len(x)), pick=rng.choice([1, 4, 0], len(x), p=[0.45, 0.45, 0.1]))
        x, y, u = sow(g, rng, 0.11, max(y0, 9.8), y1, lambda u, y: (0.15 * smooth(0.3, -0.1, g.at(g.near, u, y)) + 0.6 * smooth(0.25, 0.7, g.at(g.parts['talus'], u, y))) * (g.at(g.H, u, y) > g.at(g.level, u, y) + 0.02))
        sprout('глыбы', rocks, x, y, g.at(g.H, u, y) - 0.02, 0.02 + 0.13 * rng.random(len(x)) ** 4, 0.6 * rng.random(len(x)), squash=rng.uniform(0.6, 1.0, len(x)))
    open_ = lambda u, y: (np.minimum(g.at(g.near, u, y) - 0.8 * (y > 5), g.at(g.lake, u, y)) > 0.15) * (g.at(g.slope, u, y) < 0.8) * (g.at(g.pk, u, y) < 0.35) * (g.at(g.parts['talus'], u, y) < 0.2)
    x, y, u = sow(g, rng, cell, y0, y1, lambda u, y: open_(u, y) * (1 - 0.5 * g.at(g.wood, u, y)) * np.where(y < 1.2, 1, 0.7))
    bloom, gold = fbm(x / 0.9, y / 0.9, 211, 3), fbm(x / 1.4 + 9, y / 1.4, 212, 3)
    kind = np.where((bloom > 0.67) & (rng.random(len(x)) < 0.4), 4, np.where((gold > 0.64) & (rng.random(len(x)) < 0.4), 5, np.where(rng.random(len(x)) < 0.16, 3, rng.integers(0, 3, len(x))))) + 6 * rng.integers(0, 2, len(x))
    tone, own = 0.5 + 0.6 * (fbm(x / 1.6, y / 1.6, 213, 3) - 0.5) + rng.normal(0, 0.1, len(x)), (kind % 6 >= 4) | (blades is None)  # цветы свои: в сканах их нет
    sprout('трава', tufts, x[own], y[own], g.at(g.H, u[own], y[own]), big * rng.uniform(0.04, 0.09, own.sum()) * (1 + 0.25 * y[own] / max(y1, 1)), tone[own], pick=kind[own])
    if blades:
        sprout('трава скан', blades, x[~own], y[~own], g.at(g.H, u[~own], y[~own]) - 0.004, rng.uniform(0.07, 0.13, (~own).sum()), tone[~own], squash=rng.uniform(0.8, 1.3, (~own).sum()))
    x, y, u = sow(g, rng, cell * 6, max(y0, 0.15), y1, lambda u, y: open_(u, y) * smooth(0.55, 0.7, fbm(to_x(u, y) / 1.7, y / 1.7, 214, 3)) * (0.8 if big == 1 else 0.35))
    sprout('кусты', shrubs, x, y, g.at(g.H, u, y), big ** 0.5 * rng.uniform(0.04, 0.13, len(x)), rng.random(len(x)))
    x, y, u = sow(g, rng, cell * 8, max(y0, 0.35), y1, lambda u, y: open_(u, y) * (0.1 + 0.8 * smooth(0.6, 0.75, fbm(to_x(u, y) / 2.3 + 5, y / 2.3, 215, 3))))
    size = stones * big * (0.025 + 0.2 * rng.random(len(x)) ** 5)
    sprout('валуны', rocks, x, y, g.at(g.H, u, y) - 0.01 - 0.12 * size * (stones > 1), size, rng.random(len(x)), squash=rng.uniform(0.7, 1.1, len(x)))


# прикидки ближнего плана: ели со скана или рисованные, насколько тёмная хвоя, насколько светлее камни
SCAN_FIRS, FIR_TONE, NEAR_LIT = bool(int(os.environ.get('SCAN_FIRS', 0))), float(os.environ.get('FIR_TONE', 0.25)), float(os.environ.get('NEAR_LIT', 1.7))


def near():
    yy = np.concatenate([[-0.019], np.linspace(0, 1, int(420 * FINE)) ** 1.5 * 3.8])
    g, rng = terrain('луг', UU, yy, 60.0, skirt=0.07, look=LOOK['near']), np.random.default_rng(33)  # у среза земля чуть уходит вниз: под луг игра подставит породу без щели
    meadow(g, rng, 0.02, 3.5, 0.034 / FINE ** 0.5, lit=NEAR_LIT, stones=2.0 if have('boulder_01', 'rock_moss_set_01') else 1.0)  # скан меряется по ширине, рисованный камень по радиусу
    trees = firs() if SCAN_FIRS and have('fir_sapling_medium') else [spruce(i, needles()) for i in range(12)]
    # ели стоят купами и оставляют окна: долину, водопад и озеро должно быть видно
    groups = ((-1.93, 0.08, 9), (-1.52, 0.06, 7), (-1.12, 0.05, 6), (-0.55, 0.05, 5), (0.42, 0.05, 6), (1.06, 0.04, 4), (1.5, 0.07, 8), (1.9, 0.08, 9))
    u = np.concatenate([rng.normal(c, w, n) for c, w, n in groups] + [rng.uniform(-2.1, 2.1, 34)])
    y = rng.uniform(0.4, 3.1, len(u))
    size = np.concatenate([np.r_[rng.uniform(0.78, 0.95, 2), rng.uniform(0.3, 0.8, n - 2)] for c, w, n in groups] + [rng.uniform(0.12, 0.45, 34)])  # в купе две высокие ели и подрост
    twice = 2 if len(trees) == 3 else 1  # молодая ель со скана редкая: две в одной точке с разным поворотом дают густую крону
    u, y, size = np.tile(u, twice), np.tile(y, twice), np.tile(size, twice) * rng.uniform(0.94, 1.04, len(u) * twice)
    sprout('ели', trees, to_x(u, y), y, g.at(g.H, u, y) - 0.01, size, (0.35 if twice == 2 else FIR_TONE) + 0.5 * rng.random(len(u)))
    if have('tree_stump_01', 'dead_tree_trunk'):  # пень и сухой ствол: редко
        su, sy = np.array([-1.32, -0.3, 0.72, 1.7]), np.array([1.1, 2.2, 0.8, 1.9])
        sprout('валежник', scan('tree_stump_01', unit='wide', spread=0.2, gain=1.8 * NEAR_LIT, sat=0.7) + scan('dead_tree_trunk', unit='wide', spread=0.2, gain=1.8 * NEAR_LIT, sat=0.7), to_x(su, sy), sy, g.at(g.H, su, sy) - 0.005, np.array([0.1, 0.42, 0.09, 0.38]), np.full(4, 0.5), squash=np.ones(4), pick=np.array([1, 0, 1, 0]))


def edge():
    """кромка дёрна: трава свисает на срез. Земли под ней нет, её рисует игра"""
    rng, green = np.random.default_rng(34), needles('трава', 0.9, 0.7)
    n = int(9000 * FINE)
    x, y = rng.uniform(-1.5, 41.5, n), rng.uniform(-0.12, 0.0, n)
    tone = 0.5 + 0.6 * (fbm(x / 1.6, y / 1.6, 213, 3) - 0.5) + rng.normal(0, 0.1, n)
    sprout('кромка', [tuft(i, green) for i in range(12)], x, y, np.full(n, -0.045), rng.uniform(0.05, 0.11, n), tone, pick=np.where(rng.random(n) < 0.12, 3, rng.integers(0, 3, n)) + 6 * rng.integers(0, 2, n))


BUILD = {'far': far, 'mid': mid, 'near': near, 'edge': edge}
for name in NAMES:
    t = time.time()
    if name in ('sky', 'clouds'):
        (sky if name == 'sky' else clouds)(keep)
    else:
        scene(clear=True)
        light()
        fill = float(os.environ.get('DOME', FILL.get(name, 0)))
        if fill and have('qwantani_sunset_puresky'):
            dome('qwantani_sunset_puresky', fill)
        BUILD[name]()
        print(name, 'сцена', round(time.time() - t), 'с', flush=True)
        shoot(name)
    print(name, 'готов', round(time.time() - t), 'с', flush=True)
