"""Где лежат скачанные сканы Poly Haven (CC0) и как прочитать из них число. Только картинки: ничего оттуда не запускается."""
import os

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cache', 'polyhaven')
have = lambda *names: all(os.path.isdir(os.path.join(CACHE, n)) for n in names)
path = lambda name, kind: os.path.join(CACHE, name, f'{name}_{kind}.jpg')
SEEN = {}


def relief(name, u, v, blur=5):
    """крупный рельеф плитки в точках (u, v), плитка повторяется. Им лепится стена прямо в сетке. Нет плитки: ноль"""
    if name not in SEEN:
        p = np.asarray(Image.open(path(name, 'Displacement')).convert('L').resize((512, 512)), np.float32) / 255 if have(name) else None
        SEEN[name] = None if p is None else gaussian_filter(p, blur, mode='wrap') - p.mean()
    if SEEN[name] is None:
        return np.zeros(np.broadcast(u, v).shape)
    return map_coordinates(SEEN[name], [(-v % 1) * 512, (u % 1) * 512], order=1, mode='wrap')
