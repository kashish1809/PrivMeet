# Renders docs/ui/logo.svg (the pixel speech-bubble mark) into the desktop app icon source
# (desktop/app-icon.png) and the four Windows installer bitmaps in packaging/windows/.
# Needs Pillow. Run from the repo root: python packaging/render_logo.py
# Then: cd desktop && npx tauri icon app-icon.png
# The SVG is drawn on a 32x32 grid with axis-aligned paths only (M, h, v, z), so it is
# rasterized here directly instead of through an SVG library.
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / "docs/ui/logo.svg"
GRID = 32


def parse(svg_text):
    """Grid cells per colour, in paint order, plus the tile's gradient stops and radius."""
    stops = re.findall(r'<stop offset="[^"]*" stop-color="(#[0-9A-Fa-f]{6})"', svg_text)
    radius = float(re.search(r'<rect[^>]*rx="([\d.]+)"', svg_text).group(1))
    layers = []
    for colour, d in re.findall(r'<path fill="(#[0-9A-Fa-f]{6})" d="([^"]+)"', svg_text):
        cells = []
        for sub in re.findall(r"M[^M]+", d):
            tokens = re.findall(r"[MhvzZ]|-?\d+(?:\.\d+)?", sub)
            x = y = 0.0
            pts = []
            i = 0
            while i < len(tokens):
                t = tokens[i]
                if t == "M":
                    x, y = float(tokens[i + 1]), float(tokens[i + 2])
                    i += 3
                elif t == "h":
                    x += float(tokens[i + 1])
                    i += 2
                elif t == "v":
                    y += float(tokens[i + 1])
                    i += 2
                else:
                    i += 1
                pts.append((x, y))
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            cells.append((min(xs), min(ys), max(xs), max(ys)))
        layers.append((colour, cells))
    return stops, radius, layers


def hex_rgb(h):
    return tuple(int(h[i : i + 2], 16) for i in (1, 3, 5))


def render(size, tile=True):
    """The logo at size x size, RGBA. Without the tile only the bubble is drawn."""
    stops, radius, layers = parse(SVG.read_text(encoding="utf-8"))
    scale = size / GRID
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    if tile:
        # Supersample the rounded tile so its corners are smooth; the pixels stay crisp.
        ss = 4
        big = size * ss
        top, bottom = hex_rgb(stops[0]), hex_rgb(stops[-1])
        grad = Image.new("RGBA", (1, big))
        for y in range(big):
            f = y / (big - 1)
            grad.putpixel((0, y), tuple(round(a + (b - a) * f) for a, b in zip(top, bottom)) + (255,))
        grad = grad.resize((big, big))
        mask = Image.new("L", (big, big), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=radius * scale * ss, fill=255)
        tile_img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
        tile_img.paste(grad, (0, 0), mask)
        img = tile_img.resize((size, size), Image.LANCZOS)
    draw = ImageDraw.Draw(img)
    for colour, cells in layers:
        rgb = hex_rgb(colour) + (255,)
        for x0, y0, x1, y1 in cells:
            draw.rectangle(
                (round(x0 * scale), round(y0 * scale), round(x1 * scale) - 1, round(y1 * scale) - 1), fill=rgb
            )
    return img


def font(px):
    for name in ("segoeuib.ttf", "DejaVuSans-Bold.ttf", "arialbd.ttf"):
        try:
            return ImageFont.truetype(name, px)
        except OSError:
            continue
    return ImageFont.load_default()


def font_regular(px):
    for name in ("segoeui.ttf", "DejaVuSans.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype(name, px)
        except OSError:
            continue
    return ImageFont.load_default()


def panel(w, h):
    """Dark indigo background, #151F3A to #0E0F2A, as the app's sidebar."""
    top, bottom = hex_rgb("#151F3A"), hex_rgb("#0E0F2A")
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        f = y / max(h - 1, 1)
        d.line([(0, y), (w, y)], fill=tuple(round(a + (b - a) * f) for a, b in zip(top, bottom)))
    return img


def mark(img, size, xy):
    logo = render(size)
    img.paste(logo, xy, logo)


WHITE = (232, 232, 243)
MUTED = (175, 161, 252)


def bitmaps():
    out = ROOT / "packaging/windows"
    # NSIS header 150x57: mark and wordmark.
    img = panel(150, 57)
    mark(img, 40, (8, 8))
    ImageDraw.Draw(img).text((56, 17), "PrivMeet", font=font(17), fill=WHITE)
    img.save(out / "nsis-header.bmp")
    # NSIS sidebar 164x314: large mark, wordmark, tagline.
    img = panel(164, 314)
    mark(img, 96, (34, 48))
    d = ImageDraw.Draw(img)
    d.text((82, 166), "PrivMeet", font=font(22), fill=WHITE, anchor="mm")
    for i, line in enumerate(("Your meetings.", "Your data.", "Your control.")):
        d.text((82, 200 + i * 18), line, font=font_regular(13), fill=MUTED, anchor="mm")
    img.save(out / "nsis-sidebar.bmp")
    # WiX banner 493x58: WiX writes its black page title over the left part, so the banner
    # stays white there and the mark goes at the right.
    img = Image.new("RGB", (493, 58), (255, 255, 255))
    mark(img, 44, (441, 7))
    img.save(out / "wix-banner.bmp")
    # WiX dialog 493x312: art in the left 164 px; WiX draws its text over the right part.
    img = Image.new("RGB", (493, 312), (255, 255, 255))
    side = panel(164, 312)
    mark(side, 96, (34, 52))
    d = ImageDraw.Draw(side)
    d.text((82, 170), "PrivMeet", font=font(22), fill=WHITE, anchor="mm")
    for i, line in enumerate(("Your meetings.", "Your data.", "Your control.")):
        d.text((82, 204 + i * 18), line, font=font_regular(13), fill=MUTED, anchor="mm")
    img.paste(side, (0, 0))
    img.save(out / "wix-dialog.bmp")


def main():
    render(1024).save(ROOT / "desktop/app-icon.png")
    bitmaps()
    print("wrote desktop/app-icon.png and packaging/windows/*.bmp")


if __name__ == "__main__":
    sys.exit(main())
