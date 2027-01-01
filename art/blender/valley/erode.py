"""Горы из поднятия и воды: земля растёт, ручьи её режут, крутой склон осыпается. Считается один раз и ложится в art/out."""
import hashlib, os

import numpy as np
from scipy.ndimage import gaussian_filter, zoom


def carve(h, up, cap, dx, steps, rain=0.13):
    """шаги размыва: у каждой клетки один сток, воды в ручье тем больше, чем больше клеток выше по течению"""
    ny, nx = h.shape
    size, own = nx * ny, np.arange(nx * ny)
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny))
    rim = ((gx == 0) | (gy == 0) | (gx == nx - 1) | (gy == ny - 1)).ravel()
    h, up, cap = h.ravel().copy(), up.ravel(), cap.ravel()
    sides = [(j * nx + i, np.hypot(i, j) * dx) for j in (-1, 0, 1) for i in (-1, 0, 1) if i or j]
    for _ in range(steps):
        pit = np.min([h[np.clip(own + shift, 0, size - 1)] for shift, _ in sides], 0)
        h = np.where((h <= pit) & ~rim, pit + 0.02 * dx, h)  # яма без стока наполняется и переливается
        best, to, far = np.zeros(size), own.copy(), np.full(size, dx)
        for shift, L in sides:
            k = np.clip(own + shift, 0, size - 1)
            s = (h - h[k]) / L
            m = (s > best) & ~rim
            best, to, far = np.where(m, s, best), np.where(m, k, to), np.where(m, L, far)
        lev, r = (to != own).astype(np.int32), to
        for _ in range(12):
            lev, r = lev + lev[r], r[r]
        order = np.argsort(lev, kind='stable')
        cut = np.searchsorted(lev[order], np.arange(lev.max() + 2))
        rows = [order[cut[q]:cut[q + 1]] for q in range(1, lev.max() + 1)]
        A = np.full(size, dx * dx)
        for n in rows[::-1]:
            np.add.at(A, to[n], A[n])
        h = np.where(rim, 0, h + up)
        for n in rows:
            f, low = rain * np.sqrt(A[n]) / far[n], h[to[n]]
            h[n] = np.minimum((h[n] + f * low) / (1 + f), low + cap[n] * far[n])
    return h.reshape(ny, nx), A.reshape(ny, nx)


def massif(up, cap, dx, seed, tmp, steps=((4, 420, 14.0), (2, 90, 2.5), (1, 50, 0.8))):
    """сначала грубо: складываются хребты и долины. Потом дважды мельче: появляются отроги и лощины.
    Ответ: высота и сколько воды стекает через клетку"""
    key = hashlib.md5(np.ascontiguousarray(up).tobytes() + np.ascontiguousarray(cap).tobytes() + repr((dx, seed, steps)).encode()).hexdigest()[:12]
    path = os.path.join(tmp, f'valley-peaks-{key}.npz')
    if os.path.exists(path):
        z = np.load(path)
        return z['h'], z['a']
    rng, h = np.random.default_rng(seed), None
    for k, n, dt in steps:  # шаг сетки, сколько шагов, сколько лет в шаге
        u, c = up[::k, ::k], cap[::k, ::k]
        if h is None:
            h = u * 22  # сразу купол: вода с первого шага знает, куда течь
        else:
            h = zoom(h, 2, order=3)[:u.shape[0], :u.shape[1]]
            h = np.pad(h, ((0, u.shape[0] - h.shape[0]), (0, u.shape[1] - h.shape[1])), mode='edge')
        h, a = carve(h + gaussian_filter(rng.random(u.shape), 1.5) * 60 * k, u * dt, c, dx * k, n, 0.13 * dt)
    np.savez(path, h=h.astype(np.float32), a=a.astype(np.float32))
    return h, a
