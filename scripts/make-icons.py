"""Draws the launcher icons: a plain calculator, so the app blends in."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BG = (23, 23, 26, 255)
KEY = (64, 64, 70, 255)
LIGHT = (165, 165, 165, 255)
ORANGE = (255, 159, 10, 255)
SIZE = 1024


def keypad(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], mono: tuple | None = None):
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    pad = w * 0.06
    display_h = h * 0.2
    draw.rounded_rectangle((x0 + pad, y0 + pad, x1 - pad, y0 + pad + display_h), radius=w * 0.05, fill=mono or LIGHT)
    cols, rows = 4, 4
    top = y0 + pad * 2 + display_h
    cell_w = (w - pad * 2) / cols
    cell_h = (y1 - pad - top) / rows
    r = min(cell_w, cell_h) * 0.36
    for row in range(rows):
        for col in range(cols):
            cx = x0 + pad + cell_w * (col + 0.5)
            cy = top + cell_h * (row + 0.5)
            fill = mono or (ORANGE if col == cols - 1 else KEY)
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill)


def square(bg=BG, inset=0.12, mono=None) -> Image.Image:
    img = Image.new('RGBA', (SIZE, SIZE), bg)
    m = int(SIZE * inset)
    keypad(ImageDraw.Draw(img), (m, m, SIZE - m, SIZE - m), mono)
    return img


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
save(square(inset=0.22), 'public/icon-maskable-512.png', 512)
save(square(bg=(0, 0, 0, 0), inset=0.26), 'assets/android-icon-foreground.png')
save(Image.new('RGBA', (SIZE, SIZE), BG), 'assets/android-icon-background.png')
save(square(bg=(0, 0, 0, 0), inset=0.26, mono=(255, 255, 255, 255)), 'assets/android-icon-monochrome.png')
save(square(bg=(0, 0, 0, 0), inset=0.1), 'assets/splash-icon.png')
