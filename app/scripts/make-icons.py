"""Generate PWA icons from ../Hesba.ico (the original split-circle design).

Usage (from app/):  python scripts/make-icons.py
Requires Pillow. Writes into public/ ; the outputs are committed.
"""
from pathlib import Path

from PIL import Image, ImageDraw

APP = Path(__file__).resolve().parent.parent
SRC = APP.parent / "Hesba.ico"
OUT = APP / "public"
BG = (0x17, 0x11, 0x0F, 255)  # theme B background
GRAD_A = (0xFF, 0x5E, 0x7A)  # #ff5e7a
GRAD_B = (0xFF, 0xB0, 0x66)  # #ffb066


def largest_frame() -> Image.Image:
    ico = Image.open(SRC)
    ico.size = max(ico.info["sizes"])
    ico.load()
    return ico.convert("RGBA")


def rounded_mask(size: int, radius: float = 0.2, ss: int = 4) -> Image.Image:
    big = Image.new("L", (size * ss, size * ss), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, size * ss - 1, size * ss - 1), round(size * ss * radius), fill=255)
    return big.resize((size, size), Image.Resampling.LANCZOS)


def flattened(src: Image.Image) -> Image.Image:
    """The .ico's quadrants are translucent white meant to sit on the sunset gradient;
    put the gradient behind them so the icon looks the same on any background,
    keeping the rounded-tile silhouette transparent outside."""
    size = src.width
    out = diagonal_gradient(size)
    out.alpha_composite(src)
    out.putalpha(rounded_mask(size))
    return out


def resized(img: Image.Image, size: int) -> Image.Image:
    return img.resize((size, size), Image.Resampling.LANCZOS)


def diagonal_gradient(size: int) -> Image.Image:
    """Top-left #ff5e7a -> bottom-right #ffb066, matching the icon's own tile."""
    g = Image.new("RGBA", (size, size))
    px = g.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(GRAD_A, GRAD_B)) + (255,)
    return g


def full_bleed(src: Image.Image, size: int) -> Image.Image:
    """Opaque square (for iOS, which masks corners itself and turns transparency black)."""
    tile = diagonal_gradient(size)
    tile.alpha_composite(resized(src, size))
    return tile


def maskable(src: Image.Image, size: int, pad: float = 0.2) -> Image.Image:
    """Icon centred on the theme background with ~20% padding so any mask shape keeps it whole."""
    canvas = Image.new("RGBA", (size, size), BG)
    inner = round(size * (1 - 2 * pad))
    off = (size - inner) // 2
    canvas.alpha_composite(resized(src, inner), (off, off))
    return canvas


def main() -> None:
    src = flattened(largest_frame())
    (OUT / "icons").mkdir(parents=True, exist_ok=True)
    resized(src, 192).save(OUT / "icons" / "icon-192.png", optimize=True)
    resized(src, 512).save(OUT / "icons" / "icon-512.png", optimize=True)
    maskable(src, 512).save(OUT / "icons" / "maskable-512.png", optimize=True)
    full_bleed(src, 180).convert("RGB").save(OUT / "icons" / "apple-touch-icon-180.png", optimize=True)
    src.save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    resized(src, 32).save(OUT / "icons" / "favicon-32.png", optimize=True)
    print("icons written to", OUT)


if __name__ == "__main__":
    main()
