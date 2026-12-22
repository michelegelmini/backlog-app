# Genera le icone (sito e app per iPhone e Mac): pila di copertine. Uso: python3 tools/icons.py
import json, os
from PIL import Image, ImageDraw
BG = (0, 0, 0)
COLS = [(77, 148, 255), (255, 159, 10), (191, 90, 242)]

def art(s=1024, mode='RGB'):
    im = Image.new(mode, (s, s), BG + ((255,) if mode == 'RGBA' else ())); d = ImageDraw.Draw(im)
    for k, c in enumerate(COLS):
        x = 190 + k * 150; y = 300 - k * 40
        d.rounded_rectangle([x, y, x + 300, y + 450], 44, fill=c + ((255,) if mode == 'RGBA' else ()), outline=BG, width=18)
    return im

def site():
    im = art()
    for n, p in [(512, 'public/icon-512.png'), (192, 'public/icon-192.png'), (180, 'public/apple-touch-icon.png')]:
        im.resize((n, n), Image.LANCZOS).save(p)

def native():
    d = 'native/App/Assets.xcassets/AppIcon.appiconset'
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        if f.endswith('.png'): os.remove(os.path.join(d, f))
    # iPhone: quadrata e senza canale alfa (App Store Connect la rifiuta se ce l'ha), gli angoli li fa iOS
    art().save(f'{d}/ios-1024.png')
    # Mac: riquadro arrotondato 824 su 1024 con margine trasparente, come le altre icone nel Dock
    sq = art(824, 'RGBA')
    mask = Image.new('L', (824, 824), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, 823, 823], 185, fill=255)
    mac = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); mac.paste(sq, (100, 100), mask)
    images = [{'filename': 'ios-1024.png', 'idiom': 'universal', 'platform': 'ios', 'size': '1024x1024'}]
    for size in [16, 32, 128, 256, 512]:
        for scale in [1, 2]:
            px = size * scale; name = f'mac-{px}.png'
            if not os.path.exists(f'{d}/{name}'): mac.resize((px, px), Image.LANCZOS).save(f'{d}/{name}')
            images.append({'filename': name, 'idiom': 'mac', 'scale': f'{scale}x', 'size': f'{size}x{size}'})
    json.dump({'images': images, 'info': {'author': 'xcode', 'version': 1}}, open(f'{d}/Contents.json', 'w'), indent=2)

site(); native()
