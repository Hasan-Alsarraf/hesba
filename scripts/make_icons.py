"""يولّد أيقونات حسبة لكل الأنظمة من الصورة الأصلية design/icon/hesba-icon-source.png.

    python scripts/make_icons.py

- icon-192 / icon-512 (purpose any): الصورة كما هي بزواياها الشفافة، لسطح المكتب وأندرويد.
- apple-touch-icon-180: الآيفون لا يقبل الشفافية (تصير سوداء) ويقصّ الزوايا بنفسه،
  فتُملأ الزوايا بلون الإطار البرتقالي.
- maskable-512: أندرويد يقصّ الأيقونة بأشكال مختلفة (دائرة، مربع مدوّر...)، فيوضع
  المحتوى داخل المنطقة الآمنة على خلفية الأيقونة الفاتحة.
- favicon-32 و favicon.ico: لتبويب المتصفح.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design' / 'icon' / 'hesba-icon-source.png'
OUT = ROOT / 'app' / 'public' / 'icons'
FRAME = (255, 162, 112, 255)   # الإطار البرتقالي
INNER = (241, 242, 242, 255)   # الخلفية الفاتحة داخل الإطار

src = Image.open(SRC).convert('RGBA')
size = src.size[0]

def scaled(im: Image.Image, px: int) -> Image.Image:
    return im.resize((px, px), Image.Resampling.LANCZOS)

def flat(bg) -> Image.Image:
    base = Image.new('RGBA', src.size, bg)
    base.alpha_composite(src)
    return base

for px in (192, 512):
    scaled(src, px).save(OUT / f'icon-{px}.png', optimize=True)
scaled(flat(FRAME), 180).convert('RGB').save(OUT / 'apple-touch-icon-180.png', optimize=True)

# الكتابة وحدها (بلا الإطار وزواياه) توضع في 72% من المساحة: داخل الدائرة الآمنة لأندرويد (80%).
inner = src.crop((105, 105, size - 105, size - 105))
mask = Image.new('RGBA', (512, 512), INNER)
side = round(512 * 0.72)
mask.alpha_composite(scaled(inner, side), ((512 - side) // 2, (512 - side) // 2))
mask.convert('RGB').save(OUT / 'maskable-512.png', optimize=True)

scaled(src, 32).save(OUT / 'favicon-32.png', optimize=True)
scaled(src, 256).save(ROOT / 'app' / 'public' / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('done')
