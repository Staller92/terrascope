"""Где на картинке долины вода. Читает готовый слой public/land/mid.webp и ничего в нём не меняет.
Красный канал водопад, зелёный река, синий озеро. Игра кладёт по этой маске блики и струи: src/view/water.ts
Запуск: python3 art/blender/water.py"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2] / "public"
img = Image.open(ROOT / "land/mid.webp").convert("RGBA")
W, H = img.size
a = np.asarray(img).astype(float)
r, g, b, alpha = (a[..., i] for i in range(4))
light = (r + g + b) / 3


def area(points):
    """многоугольник, внутри которого ищем воду: в пикселях слоя"""
    m = Image.new("L", (W, H))
    ImageDraw.Draw(m).polygon(points, fill=255)
    return np.asarray(m) > 0


fall = area([(1090, 84), (1106, 84), (1094, 140), (1086, 178), (1058, 178), (1066, 130), (1074, 100)])
river = area([(1908, 166), (1960, 112), (2050, 92), (2112, 92), (2150, 120), (2192, 138), (2160, 158), (2110, 176), (2232, 182), (2232, 204), (2010, 196), (1908, 182)])
lake = area([(2664, 168), (2700, 164), (3000, 161), (3190, 164), (3420, 166), (3420, 196), (2740, 196), (2664, 176)])
out = np.zeros((H, W, 3))
out[..., 0] = fall & (light > 150) & (abs(r - b) < 46)
# кусты рябые, вода гладкая: одиночные светлые точки на кустах отбрасываем
blue = Image.fromarray(((river & (b > r - 6) & (b > g - 16) & (light > 84)) * 255).astype("uint8"))
blue = blue.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
out[..., 1] = np.asarray(blue) > 0
out[..., 2] = lake & (b > r + 26) & (light > 88)
out *= (alpha > 120)[..., None]
m = Image.fromarray((out * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.7))
(ROOT / "water").mkdir(exist_ok=True)
m.save(ROOT / "water/mask.webp", quality=82, method=6)
print("маска", (ROOT / "water/mask.webp").stat().st_size // 1024, "КБ", [int(out[..., i].sum()) for i in range(3)])
