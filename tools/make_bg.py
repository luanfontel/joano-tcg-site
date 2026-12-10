"""Prepara as ilustrações oficiais (fundo difuso) e a logo branca."""
from PIL import Image
import os
D = '/private/tmp/claude-501/-Users-teste-Library-Application-Support-Claude-scratch-workspaces-5d3aefd7-258e-4ba9-aa73-b03a18304658-f85b169c-a569-4549-ad4e-c6dc7d4c15df-scratch-2026-12-10-8ba8da/cc43e4cf-8fe6-4711-a59a-8ba1870a45bb/images'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'assets', 'fundo')
os.makedirs(OUT, exist_ok=True)
names = {'9.webp': 'cidade-noturna', '10.webp': 'castelo-feno', '11.webp': 'carroca', '12.webp': 'arena-verme',
         '13.webp': 'estatuas', '14.webp': 'telhados-neblina', '15.webp': 'portal-cristal', '16.jpg': 'pixel-art', '17.jpg': 'arte-lua'}
for f, n in names.items():
    im = Image.open(f'{D}/{f}')
    if im.mode == 'RGBA':
        bg = Image.new('RGB', im.size, (7, 7, 11)); bg.paste(im, mask=im.split()[3]); im = bg
    im = im.convert('RGB'); im.thumbnail((1100, 1100))
    im.save(f'{OUT}/{n}.webp', quality=68)
lg = Image.open(f'{D}/18.png').convert('RGBA')
px = lg.load()
for y in range(lg.height):
    for x in range(lg.width):
        r, g, b, a = px[x, y]
        m = (r + g + b) / 3
        if a and m < 90: px[x, y] = (255, 255, 255, a)
        elif a and m > 215: px[x, y] = (255, 255, 255, 0)  # frestas brancas viram transparentes
lg = lg.crop(lg.getbbox()); lg.save(f'{OUT}/../logo-joano.png', optimize=True)
print(lg.size)
