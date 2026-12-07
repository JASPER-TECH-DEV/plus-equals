"""Draws the launcher icons: a plain calculator keypad, so the app blends in.

Only the "+" and "=" keys are lit, a quiet nod to the app's name.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BG = (23, 23, 26, 255)
KEY = (58, 58, 64, 255)
DISPLAY = (90, 90, 97, 255)
AMBER = (242, 163, 58, 255)
SIZE = 1024
# PIL draws without anti-aliasing, so draw large and scale down.
SUPERSAMPLE = 4

# The keypad in design units: a display bar over a 4 x 3 grid of keys.
WIDTH, HEIGHT = 124, 126
KEY_SIZE, KEY_STEP, KEY_RADIUS = 24, 33, 7


def keypad(draw: ImageDraw.ImageDraw, box: tuple[float, float, float, float], mono: tuple | None = None):
    x0, y0, x1, y1 = box
    s = min((x1 - x0) / WIDTH, (y1 - y0) / HEIGHT)
    ox = x0 + ((x1 - x0) - WIDTH * s) / 2
    oy = y0 + ((y1 - y0) - HEIGHT * s) / 2

    def rect(x, y, w, h, r, fill):
        draw.rounded_rectangle((ox + x * s, oy + y * s, ox + (x + w) * s, oy + (y + h) * s), radius=r * s, fill=fill)

    # A mono icon shows the symbols as holes, so the lit keys still read.
    mark = (0, 0, 0, 0) if mono else BG

    rect(0, 0, WIDTH, 28, 8, mono or DISPLAY)
    for row in range(3):
        for col in range(4):
            lit = col == 3 and row > 0
            rect(col * KEY_STEP, 40 + row * KEY_STEP, KEY_SIZE, KEY_SIZE, KEY_RADIUS, mono or (AMBER if lit else KEY))

    kx = 3 * KEY_STEP
    plus_y, equals_y = 40 + KEY_STEP, 40 + 2 * KEY_STEP
    rect(kx + 6, plus_y + 10.5, 12, 3, 1.5, mark)
    rect(kx + 10.5, plus_y + 6, 3, 12, 1.5, mark)
    rect(kx + 6, equals_y + 7, 12, 3, 1.5, mark)
    rect(kx + 6, equals_y + 14, 12, 3, 1.5, mark)


def square(bg=BG, inset=0.19, mono=None) -> Image.Image:
    size = SIZE * SUPERSAMPLE
    img = Image.new('RGBA', (size, size), bg)
    m = size * inset
    keypad(ImageDraw.Draw(img), (m, m, size - m, size - m), mono)
    return img.resize((SIZE, SIZE), Image.LANCZOS)


def save(img: Image.Image, path: str, size: int | None = None):
    out = ROOT / path
    out.parent.mkdir(parents=True, exist_ok=True)
    (img.resize((size, size), Image.LANCZOS) if size else img).save(out)


full = square()
save(full, 'assets/icon.png')
save(full, 'assets/favicon.png', 48)
save(full, 'public/icon-192.png', 192)
save(full, 'public/icon-512.png', 512)
save(full, 'public/apple-touch-icon.png', 180)
# Maskable and adaptive icons get cropped to a circle: keep the keypad inside it.
save(square(inset=0.22), 'public/icon-maskable-512.png', 512)
save(square(bg=(0, 0, 0, 0), inset=0.28), 'assets/android-icon-foreground.png')
save(Image.new('RGBA', (SIZE, SIZE), BG), 'assets/android-icon-background.png')
save(square(bg=(0, 0, 0, 0), inset=0.28, mono=(255, 255, 255, 255)), 'assets/android-icon-monochrome.png')
save(square(bg=(0, 0, 0, 0), inset=0.1), 'assets/splash-icon.png')
