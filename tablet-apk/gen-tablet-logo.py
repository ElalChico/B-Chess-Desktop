import pathlib
from PIL import Image, ImageDraw, ImageFont

repo = pathlib.Path(r'D:\archivos\elalc_backup_priority\B-Chess-Desktop')
src = repo / 'assets/img/icon-512.png'
base = Image.open(src).convert('RGBA')  # 512x512

def make_variant(size):
    img = base.resize((size, size), Image.LANCZOS).copy()
    d = ImageDraw.Draw(img)
    band_h = max(18, int(size * 0.17))
    # Banda inferior verde -> rojo (misma familia que la Tienda)
    for y in range(size - band_h, size):
        t = (y - (size - band_h)) / max(band_h, 1)
        r = int(10 + (205 - 10) * t)
        g = int(90 - (90 - 40) * t)
        b = int(45 - (45 - 32) * t)
        d.line([(0, y), (size, y)], fill=(r, g, b, 255))
    # Borde interior fino
    d.rectangle([2, 2, size - 3, size - 3], outline=(255, 255, 255, 70), width=max(2, size // 128))
    # Texto TABLET centrado en la banda
    text = 'TABLET'
    font_path = r'C:\Windows\Fonts\arialbd.ttf'
    try:
        font = ImageFont.truetype(font_path, int(band_h * 0.52))
    except Exception:
        font = ImageFont.load_default()
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (size - tw) // 2 - bbox[0]
    ty = (size - band_h) + (band_h - th) // 2 - bbox[1]
    d.text((tx, ty), text, font=font, fill=(255, 255, 255, 255))
    return img

out512 = repo / 'assets/img/icon-tablet-512.png'
make_variant(512).save(out512)
out192 = repo / 'assets/img/icon-tablet-192.png'
make_variant(192).save(out192)
print('generados:', out512, out192)
