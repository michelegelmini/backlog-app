# Genera le icone PNG dell'app (pila di copertine). Uso: python3 tools/icons.py
from PIL import Image, ImageDraw
BG = (0, 0, 0)
COLS = [(77, 148, 255), (255, 159, 10), (191, 90, 242)]
def icon(n, path):
    s = 1024
    im = Image.new('RGB', (s, s), BG); d = ImageDraw.Draw(im)
    w, h = 300, 450
    for k, c in enumerate(COLS):
        x = 190 + k * 150; y = 300 - k * 40
        d.rounded_rectangle([x, y, x + w, y + h], 44, fill=c, outline=BG, width=18)
    im.resize((n, n), Image.LANCZOS).save(path)
icon(512, 'public/icon-512.png'); icon(192, 'public/icon-192.png'); icon(180, 'public/apple-touch-icon.png')
