"""Generate all app icons from ../assets/hesba-icon.png (rounded orange-bordered tile, transparent corners).

Usage (from app/):  python scripts/make-icons.py
Requires Pillow. Writes into public/ and regenerates the root Hesba.ico (folder / shortcut icon).
"""
from pathlib import Path

from PIL import Image

APP = Path(__file__).resolve().parent.parent
ROOT = APP.parent
SRC = ROOT / "assets" / "hesba-icon.png"
OUT = APP / "public"
ORANGE = (0xFF, 0xA3, 0x6F, 255)  # tile border colour


def resized(img: Image.Image, size: int) -> Image.Image:
    return img.resize((size, size), Image.Resampling.LANCZOS)


def on_orange(src: Image.Image, size: int, scale: float) -> Image.Image:
    """Tile scaled to `scale` of the canvas, centred on an opaque orange square."""
    canvas = Image.new("RGBA", (size, size), ORANGE)
    inner = round(size * scale)
    off = (size - inner) // 2
    canvas.alpha_composite(resized(src, inner), (off, off))
    return canvas


def main() -> None:
    src = Image.open(SRC).convert("RGBA")
    icons = OUT / "icons"
    icons.mkdir(parents=True, exist_ok=True)
    resized(src, 192).save(icons / "icon-192.png", optimize=True)
    resized(src, 512).save(icons / "icon-512.png", optimize=True)
    # Maskable: whole tile inside the 80% safe zone; orange fills the rest.
    on_orange(src, 512, 0.8).save(icons / "maskable-512.png", optimize=True)
    # iOS: opaque (transparency turns black), iOS applies its own rounding.
    on_orange(src, 180, 0.92).convert("RGB").save(icons / "apple-touch-icon-180.png", optimize=True)
    resized(src, 32).save(icons / "favicon-32.png", optimize=True)
    src.save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    src.save(ROOT / "Hesba.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
    print("icons written to", OUT, "and", ROOT / "Hesba.ico")


if __name__ == "__main__":
    main()
