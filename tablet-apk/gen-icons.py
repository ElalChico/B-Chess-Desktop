import pathlib
from PIL import Image, ImageDraw

src = pathlib.Path(r'D:\archivos\elalc_backup_priority\B-Chess-Desktop\assets\img\icon-512.png')
res = pathlib.Path(r'C:\Users\elalc\AppData\Local\Temp\opencode\bchess-cap\android\app\src\main\res')
icon = Image.open(src).convert('RGBA')
print('fuente:', icon.size)

densities = {
    'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192,
}
for name, size in densities.items():
    folder = res / f'mipmap-{name}'
    folder.mkdir(parents=True, exist_ok=True)
    resized = icon.resize((size, size), Image.LANCZOS)
    resized.save(folder / 'ic_launcher.png')
    # Versión redonda: misma imagen recortada en círculo
    round_img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size, size), fill=255)
    round_img.paste(resized, (0, 0), mask)
    round_img.save(folder / 'ic_launcher_round.png')
    print(name, size)

# Adaptativos (API 26+): foreground con zona segura (icono al 66% centrado sobre negro)
fg_dir = res / 'drawable'
fg_dir.mkdir(parents=True, exist_ok=True)
canvas = Image.new('RGBA', (432, 432), (0, 0, 0, 255))
inner = icon.resize((288, 288), Image.LANCZOS)
canvas.paste(inner, (72, 72), inner)
canvas.save(fg_dir / 'ic_launcher_foreground.png')
print('foreground adaptativo 432px con safe zone 288px')

# Splash: icono centrado sobre negro en vertical/horizontal xxxhdpi
for orient in ('port', 'land'):
    for name, size in densities.items():
        folder = res / f'drawable-{orient}-{name}'
        if not folder.exists():
            continue
        w, h = (800, 1280) if orient == 'port' else (1280, 800)
        scale = size / 192.0
        W, H = int(w * scale * 2), int(h * scale * 2)
        bg = Image.new('RGBA', (W, H), (0, 0, 0, 255))
        isz = max(48, int(288 * scale * 2))
        im = icon.resize((isz, isz), Image.LANCZOS)
        bg.paste(im, ((W - isz) // 2, (H - isz) // 2), im)
        bg.save(folder / 'splash.png')
print('splashes actualizados')
