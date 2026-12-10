"""يولّد أيقونات حسبة لكل الأنظمة من الصورة الأصلية design/icon/hesba-icon-source.png.

    python scripts/make_icons.py

- icon-192 / icon-512 (purpose any): الصورة كما هي بزواياها الشفافة، لسطح المكتب وأندرويد.
- apple-touch-icon-v2 (180×180؛ يتغيّر اسمه مع كل تصميم جديد لأن Safari يحتفظ بالقديمة): الآيفون لا يقبل الشفافية (تصير سوداء) ويقصّ الزوايا بنفسه بانحناء
  أكبر من إطار الصورة، فتُرسم له أيقونة خاصة بإطار كامل (انظر apple_icon).
- maskable-512: أندرويد يقصّ الأيقونة بأشكال مختلفة (دائرة، مربع مدوّر...)، فيوضع
  المحتوى داخل المنطقة الآمنة على خلفية الأيقونة الفاتحة.
- favicon-32 و favicon.ico: لتبويب المتصفح.
- Hesba.ico: أيقونة مجلد المشروع في ويندوز.
- design/dropbox: أيقونات صفحة تطبيق Dropbox.
"""
from pathlib import Path
from PIL import Image, ImageDraw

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
    scaled(src, px).save(OUT / f'icon-{px}-v2.png', optimize=True)
def apple_icon(px: int = 180) -> Image.Image:
    """الآيفون يقصّ الزوايا بانحناء أكبر من إطار الصورة فيقطعه، فتُرسم أيقونته من جديد:
    خلفية برتقالية كاملة، وبطاقة فاتحة مدوّرة مبتعدة عن الحواف (لا يصلها القصّ)، والكتابة
    في وسطها بهامش. تُرسم بأربعة أضعاف المقاس ثم تُصغَّر لتبقى الحواف ناعمة."""
    big = px * 4
    im = Image.new('RGBA', (big, big), FRAME)
    inset, radius = round(big * 0.075), round(big * 0.19)
    card = Image.new('L', (big, big), 0)
    ImageDraw.Draw(card).rounded_rectangle((inset, inset, big - 1 - inset, big - 1 - inset), radius, fill=255)
    im.paste(Image.new('RGBA', (big, big), INNER), (0, 0), card)
    words = src.crop((105, 105, size - 105, size - 105))
    side = round(big * 0.70)
    im.alpha_composite(scaled(words, side), ((big - side) // 2, (big - side) // 2))
    return scaled(im, px)

apple_icon().convert('RGB').save(OUT / 'apple-touch-icon-v2.png', optimize=True)

# الكتابة وحدها (بلا الإطار وزواياه) توضع في 72% من المساحة: داخل الدائرة الآمنة لأندرويد (80%).
inner = src.crop((105, 105, size - 105, size - 105))
mask = Image.new('RGBA', (512, 512), INNER)
side = round(512 * 0.72)
mask.alpha_composite(scaled(inner, side), ((512 - side) // 2, (512 - side) // 2))
mask.convert('RGB').save(OUT / 'maskable-512-v2.png', optimize=True)

scaled(src, 32).save(OUT / 'favicon-32-v2.png', optimize=True)
scaled(src, 256).save(ROOT / 'app' / 'public' / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('done')

# أيقونة اختصار سطح المكتب في ويندوز (Hesba.url يشير إليها): كل المقاسات التي يطلبها ويندوز.
scaled(src, 256).save(ROOT / 'Hesba.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

# أيقونات صفحة تطبيق Dropbox (لوحة المطوّر ← Branding): 64 و120 و256، بخلفية كاملة لا شفافة.
for px in (64, 120, 256):
    scaled(flat(FRAME), px).convert('RGB').save(ROOT / 'design' / 'dropbox' / f'hesba-{px}.png', optimize=True)
