"""Recorta a área de ilustração de algumas cartas (sem título/rodapé) e remove o selo de turnos."""
from PIL import Image
import os
IMG = '/private/tmp/claude-501/s/229844728276/scratchpad/imgs'
OUT = os.path.join(os.path.dirname(__file__), '..', 'docs', 'assets', 'arte')
os.makedirs(OUT, exist_ok=True)
ARTS = {'viola': 'viola-v2', 'grande-cristal': 'carta-grande-cristal-v2', 'maldita-caixa': 'a-maldita-caixa-full-v2'}
for name, src in ARTS.items():
    im = Image.open(f'{IMG}/{src}.jpg').convert('RGB')
    # apaga o selo de turnos esticando os pixels à esquerda dele
    bx0, bx1, by0, by1 = 456, 590, 214, 366
    px = im.load()
    for y in range(by0, by1):
        for x in range(bx0, bx1):
            px[x, y] = px[bx0 - 4 - (x - bx0) % 12, y]
    im.crop((52, 210, 584, 842)).save(f'{OUT}/{name}.webp', quality=88)
    print(name)
