"""Rebuild Atlas's seamless walnut veneer. Requires Pillow, not a runtime dependency."""
import math
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent / "dist" / "assets"
WIDTH, HEIGHT = 256, 512
randomizer = random.Random(1837)
tones = [(randomizer.uniform(-8, 8), randomizer.uniform(0, math.tau)) for _ in range(10)]
image = Image.new("RGB", (WIDTH, HEIGHT))
for y in range(HEIGHT):
    v = math.tau * y / HEIGHT
    for x in range(WIDTH):
        u = math.tau * x / WIDTH
        bow = .05 * math.sin(v + u) + .027 * math.sin(2 * v - 3 * u)
        vein = sum(amplitude * math.sin((u + bow) * (i + 1) + phase)
                   for i, (amplitude, phase) in enumerate(tones))
        feather = 5 * math.sin((u + bow) * 32) + 2.5 * math.sin((u + bow) * 75)
        shade = 11 * math.sin(u * 3 + .3 * math.cos(v)) + vein + feather + randomizer.uniform(-4, 4)
        image.putpixel((x, y), tuple(round(base + shade * scale)
                                    for base, scale in ((159, 1), (113, .84), (78, .68))))
image.save(ROOT / "walnut-grain.webp", quality=88, method=6)
