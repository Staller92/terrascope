"""Следы человека, редко и мелко: сруб у реки и мостик через ручей. Людей, надписей и знаков нет."""
from valley.air import *


def plain(name, color, rough=0.85):
    return air(paint(name, rough, 0, color))


def hut(g, u, y, turn=0.5, k=1.0):
    """сруб: стены из брёвен, двускатная крыша из дранки, труба"""
    x, z = to_x(u, y), float(g.at(g.H, np.array([u]), np.array([y]))[0]) - 0.02
    c, s_ = np.cos(turn), np.sin(turn)
    put = lambda p: (x + (p[0] * c - p[1] * s_) * k, y + (p[0] * s_ + p[1] * c) * k, z + p[2] * k)
    w, d, h, top = 0.2, 0.14, 0.15, 0.28
    wall, roof, stone = plain('сруб', '#5a3f2a'), plain('дранка', '#3a332e', 0.7), plain('труба', '#6d665f')
    v = [put(p) for p in [(-w, -d, 0), (w, -d, 0), (w, d, 0), (-w, d, 0), (-w, -d, h), (w, -d, h), (w, d, h), (-w, d, h), (-w, 0, top), (w, 0, top)]]
    solid('сруб', v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 7, 8), (5, 9, 6)], wall)
    e, o = 0.035, 0.03
    r = [put(p) for p in [(-w - e, -d - o, h - 0.02), (w + e, -d - o, h - 0.02), (w + e, 0, top + 0.012), (-w - e, 0, top + 0.012), (w + e, d + o, h - 0.02), (-w - e, d + o, h - 0.02)]]
    solid('крыша', r, [(0, 1, 2, 3), (3, 2, 4, 5)], roof)
    solid('труба', [put(p) for p in [(0.08, 0.02, h), (0.12, 0.02, h), (0.12, 0.06, h), (0.08, 0.06, h), (0.08, 0.02, top + 0.06), (0.12, 0.02, top + 0.06), (0.12, 0.06, top + 0.06), (0.08, 0.06, top + 0.06)]], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], stone)
    solid('окно', [put(p) for p in [(-0.05, -d - 0.002, 0.06), (0.03, -d - 0.002, 0.06), (0.03, -d - 0.002, 0.11), (-0.05, -d - 0.002, 0.11)]], [(0, 1, 2, 3)], air(paint('окно', 0.4, 0, '#20150c', '#ffb861', 2.2)))


def bridge(g, a, b, rise=0.09):
    """мостик: настил дугой, перила на столбиках. a и b: берега в долях кадра и дали"""
    wood = plain('мост', '#6b4d33')
    pa, pb = [np.array([to_x(u, y), y, float(g.at(g.H, np.array([u]), np.array([y]))[0])]) for u, y in (a, b)]
    along = (pb - pa) / np.linalg.norm((pb - pa)[:2])
    side, n = np.array([-along[1], along[0], 0]) * 0.045, 12
    deck = [pa + (pb - pa) * t + [0, 0, 0.03 + rise * np.sin(np.pi * t)] for t in np.linspace(0, 1, n)]
    for i in range(n - 1):
        solid('настил', [deck[i] - side, deck[i] + side, deck[i + 1] + side, deck[i + 1] - side], [(0, 1, 2, 3)], wood)
        for s_ in (-1, 1):
            beam(deck[i] + side * s_ + [0, 0, 0.07], deck[i + 1] + side * s_ + [0, 0, 0.07], 0.006, wood)
    for i in range(0, n, 2):
        for s_ in (-1, 1):
            beam(deck[i] + side * s_ - [0, 0, 0.1], deck[i] + side * s_ + [0, 0, 0.075], 0.007, wood)
