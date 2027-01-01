"""Дрон с магнитометром: датчик висит на тросе подальше от моторов. python3 art/blender/fleet/drone.py
Одна единица модели это 25 см: мелочь снята крупнее, чтобы фаски и грязь остались видны."""
from studio import *

ARMS = [(-1, -1), (1, -1), (-1, 1), (1, 1)]
PROPS = []


def shell(m):
    """корпус: сплюснутая капля с ребром по поясу"""
    u, v = np.meshgrid(np.linspace(0, np.pi, 160), np.linspace(0, 2 * np.pi, 260), indexing='ij')
    c, s = np.cos(v), np.sin(v)
    e = lambda q, p: np.sign(q) * np.abs(q) ** p
    r = np.sin(u) ** .75
    x = 1.02 * r * e(c, .72)
    y = .62 * r * e(s, .72)
    z = np.where(np.cos(u) > 0, .42, .26) * e(np.cos(u), .85)
    z = z + .05 * np.exp(-((x + .15) / .5) ** 2) * (np.cos(u) > 0)
    P = np.stack([x, y, 4.1 + z], -1)
    return grid_mesh('корпус', P, np.ones(P.shape), m)


def build(phase=0):
    PROPS.clear()
    art = Side(-1.1, 3.6, 1.1, 4.7, '#c3c0b8', 700)
    art.fill('color', [(-1.1, 3.6), (-1.1, 4.02), (1.1, 4.02), (1.1, 3.6)], '#24272c')
    art.line([(-1.1, 4.05), (1.1, 4.05)], .035, '#d9701c', 'color')
    art.line([(-.9, 4.13), (.9, 4.13)], .012)
    art.line([(-.38, 4.13), (-.30, 4.5)], .012)
    art.line([(.42, 4.13), (.34, 4.5)], .012)
    art.text(-.26, 4.18, 'TERRASCOPE', .072, '#1b1e23', 800)
    body = pbr('корпус', '#c3c0b8', .34, .2, coat=.5, dirt=.45, bump=.02, edge=0, tex=art, grain=6)
    dark = pbr('углепластик', '#1d2024', .38, .25, coat=.3, dirt=.45, wear=.3, edge=.02)
    grey = pbr('серый', '#a8a59d', .35, .4, dirt=.45, wear=.25, edge=.02)
    steel = pbr('сталь', '#a7a49b', .25, 1, dirt=.4, edge=.01)
    orange = pbr('оранж', '#d4661a', .4, 0, coat=.3, dirt=.4, wear=.3, edge=.02)
    yellow = pbr('жёлт', '#dc9d1e', .42, 0, coat=.35, dirt=.6, wear=.35, edge=.02)
    blade = pbr('винт', '#24272c', .4, .1, dirt=.2, edge=0)
    rope = pbr('трос', '#2b2a28', .7, 0, dirt=.3, edge=0)
    shell(body)
    block(0, 0, 4.55, .70, .34, .05, dark, .02)
    spun((.42, 0, 4.48), [(0, .16), (.10, .16), (.14, .11), (.15, .0)], grey, 'z', 32)
    pipe([(-.55, .12, 4.4), (-.62, .12, 4.92)], [.025, .012], dark, 8)
    for i, (sx, sy) in enumerate(ARMS):
        a, b = V(sx * .70, sy * .34, 4.10), V(sx * 1.92, sy * 1.02, 4.16)
        pipe([a, a + (b - a) * .3, b], [.155, .125, .105], dark, 20)
        pipe([a + (b - a) * .30, a + (b - a) * .36], .135, orange, 20)
        pipe([a + (b - a) * .60, a + (b - a) * .88], .112, grey, 20)
        spun(b, [(-.20, .12), (-.17, .19), (.12, .20), (.20, .17), (.24, .10), (.36, .055)], dark, 'z', 36)
        spun(b, [(.02, .205), (.10, .208)], grey, 'z', 36)
        tone = ('#38ff7a', '#ff7a1c', '#ff7a1c', '#38ff7a')[i]
        spun(b, [(-.14, .196), (-.06, .206)], lamp(f'огонь{i}', tone, 7), 'z', 36)
        prop = []
        for q in (0, 1):
            t = .5 + i * 1.1 + (q + phase / 3) * np.pi
            d, e = V(np.cos(t), np.sin(t), 0), V(-np.sin(t), np.cos(t), 0)
            r = np.linspace(.05, 1.02, 14)
            w = .035 + .075 * np.sin(np.clip(r / 1.02, 0, 1) * np.pi * .9) ** .8
            v = [b + d * k + e * o * ww + V(0, 0, .30 + h * ww * 1.6) for k, ww in zip(r, w) for o, h in ((-1, .25), (1, -.25))]
            prop.append(solid('лопасть', v, [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(13)], blade, True))
        PROPS.append((prop, b))
        pipe_leg(V(sx * .60, sy * .40, 3.92), sx, sy, dark)
    for sy in (-1, 1):
        pipe([(-.98, sy * .70, 3.02), (.98, sy * .70, 3.02)], .045, dark, 12)
        for sx in (-.98, .98):
            spun((sx, sy * .70, 3.02), [(-.07, .07), (.07, .07)], orange, 'x', 16)
    # камера на подвесе
    block(.62, 0, 3.80, .22, .20, .14, dark, .04)
    pipe([(.66, -.17, 3.76), (.70, -.20, 3.56)], .04, grey, 12)
    spun((.70, 0, 3.52), [(-.17, .06), (-.14, .15), (.10, .16), (.14, .13), (.20, .13), (.21, .10)], dark, 'x', 36)
    spun((.70, 0, 3.52), [(.17, .10), (.215, .095)], pbr('линза', '#0c1420', .03, 0, coat=1, dirt=0, edge=0), 'x', 32)
    # трос и магнитометр
    bend([(-.05, 0, 3.86), (-.03, 0, 2.6), (0, 0, 1.18)], .020, rope, 8)
    block(-.05, 0, 3.86, .16, .16, .10, steel, .02)
    spun((0, 0, .84), [(-1.16, .02), (-1.15, .15), (-1.10, .19), (-.98, .20)], dark, 'x', 48, 1.0)
    spun((0, 0, .84), [(-.98, .185), (.98, .185)], yellow, 'x', 56, 1.0)
    spun((0, 0, .84), [(.98, .20), (1.10, .19), (1.15, .15), (1.16, .02)], dark, 'x', 48, 1.0)
    for q in (-.52, .42):
        spun((0, 0, .84), [(q, .20), (q + .10, .20)], steel, 'x', 48)
    block(0, 0, 1.06, .52, .26, .16, grey, .03)
    pipe([(0, 0, 1.1), (0, 0, 1.22)], .05, steel, 12)
    bend([(-.47, 0, 1.03), (-.40, 0, 1.28), (0, 0, 1.36)], .014, rope, 8)
    bend([(.47, 0, 1.03), (.40, 0, 1.28), (0, 0, 1.36)], .014, rope, 8)


def pipe_leg(p, sx, sy, m):
    bend([p, p + V(sx * .24, sy * .16, -.20), p + V(sx * .34, sy * .27, -.55), p + V(sx * .36, sy * .30, -.90)], .055, m, 14)


def moving(root):
    s = bpy.context.scene
    s.frame_start, s.frame_end = 0, 2
    for parts, at in PROPS:
        spin(root, parts, at, 2, 48)
    s.frame_set(1)
    s.render.use_motion_blur, s.render.motion_blur_shutter = True, 1.0


if __name__ == '__main__':
    shoot('drone', build, (140, 98, 4), 20.5, yaw=-20, pitch=9, shadow=False, moving=moving, px=8, frames=3)
