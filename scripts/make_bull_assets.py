#!/usr/bin/env python3
"""Generate the nse-mobile app icon set: geometric bull (white) on #292177.

Standalone: needs only Pillow. The bull is drawn from geometry (polygons and
cubic Bezier curves) traced from the approved "option 4 - geometric bull" icon,
symmetrised about the vertical centre line x = 512 of a 1024x1024 canvas.

Usage:
    python3 make_bull_assets.py <path/to/assets/images>

Writes into that directory (sizes match the existing nse-mobile assets):
    icon.png                     1024x1024 RGB   full-bleed #292177, white bull
    splash-icon.png              1024x1024 RGBA  white bull, transparent
    android-icon-foreground.png  1024x1024 RGBA  white bull, transparent (in safe zone)
    android-icon-background.png  1024x1024 RGB   solid #292177
    android-icon-monochrome.png  1024x1024 RGBA  white bull, transparent (in safe zone)
    favicon.png                    64x64   RGB   small copy of icon.png
"""
import os
import sys

from PIL import Image, ImageDraw

BRAND = (0x29, 0x21, 0x77)  # #292177
WHITE = (255, 255, 255)
CANVAS = 1024
SS = 4  # supersampling factor for antialiasing

# ---------------------------------------------------------------- geometry
# All coordinates are in 1024x1024 units. The design is symmetric about x=512,
# so only the LEFT horn and LEFT eye are listed; the right ones are mirrored.

# Left horn outline, as four cubic Bezier segments meeting at:
#   TIP        = top point of the horn
#   INNER_CUT  = where the inner (concave) curve meets the straight base cut
#   BOTTOM     = lower outer point where the base cut meets the outer curve
# Inner edge: TIP -> INNER_CUT (two cubics), then straight cut INNER_CUT -> BOTTOM,
# outer edge: BOTTOM -> TIP (two cubics).
LEFT_HORN_INNER = [
    [(311.85, 292.97), (292.23, 315.36), (274.79, 348.72), (282.72, 374.77)],
    [(282.72, 374.77), (291.47, 403.48), (327.70, 414.56), (356.41, 420.22)],
]
LEFT_HORN_OUTER = [
    [(373.26, 489.26), (326.52, 479.42), (269.39, 459.59), (249.64, 414.92)],
    [(249.64, 414.92), (227.72, 365.36), (263.77, 317.87), (311.85, 292.97)],
]

# Head: trapezoid, wide at the top, narrower at the chin.
HEAD = [(369.79, 419.81), (654.21, 419.81), (578.27, 730.90), (445.73, 730.90)]

# Left eye: slanted quadrilateral cut out of the head (angry look).
LEFT_EYE = [(423.02, 515.52), (467.17, 530.87), (471.10, 547.16), (433.77, 547.12)]

CURVE_STEPS = 96  # samples per cubic segment


def _bezier(p, n=CURVE_STEPS):
    out = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = u**3 * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t**3 * p[3][0]
        y = u**3 * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t**3 * p[3][1]
        out.append((x, y))
    return out


def _mirror(points):
    return [(CANVAS - x, y) for x, y in points]


def _left_horn_outline():
    pts = []
    for seg in LEFT_HORN_INNER:
        pts += _bezier(seg)
    # straight base cut runs from INNER_CUT to BOTTOM (start of first outer cubic)
    for seg in LEFT_HORN_OUTER:
        pts += _bezier(seg)
    return pts


def bull_mask(scale=1.0):
    """Return an 'L' mask (1024x1024) of the white bull, optionally scaled about centre."""
    n = CANVAS * SS
    mask = Image.new("L", (n, n), 0)
    d = ImageDraw.Draw(mask)

    def tx(points):
        out = []
        for x, y in points:
            if scale != 1.0:
                x = CANVAS / 2 + (x - CANVAS / 2) * scale
                y = CANVAS / 2 + (y - CANVAS / 2) * scale
            out.append((x * SS, y * SS))
        return out

    horn = _left_horn_outline()
    d.polygon(tx(horn), fill=255)
    d.polygon(tx(_mirror(horn)), fill=255)
    d.polygon(tx(HEAD), fill=255)
    d.polygon(tx(LEFT_EYE), fill=0)
    d.polygon(tx(_mirror(LEFT_EYE)), fill=0)
    return mask.resize((CANVAS, CANVAS), Image.LANCZOS)


def on_brand(mask):
    img = Image.new("RGB", (CANVAS, CANVAS), BRAND)
    img.paste(WHITE, (0, 0), mask)
    return img


def white_transparent(mask):
    img = Image.new("RGBA", (CANVAS, CANVAS), WHITE + (0,))
    img.putalpha(mask)
    return img


# Android adaptive icons: the safe zone is the central 66% of the 108dp layer
# (a circle of radius 0.33 * canvas). Keep the bull inside it.
SAFE_RADIUS = 0.66 * CANVAS / 2


def _max_radius(mask):
    import math
    px = mask.load()
    c = CANVAS / 2
    best = 0.0
    for y in range(CANVAS):
        for x in range(CANVAS):
            if px[x, y] > 8:
                r = math.hypot(x + 0.5 - c, y + 0.5 - c)
                if r > best:
                    best = r
    return best


def main(argv):
    if len(argv) != 2:
        print(__doc__)
        return 2
    out = argv[1]
    os.makedirs(out, exist_ok=True)

    mask = bull_mask()

    icon = on_brand(mask)
    icon.save(os.path.join(out, "icon.png"), optimize=True)

    bull_t = white_transparent(mask)
    bull_t.save(os.path.join(out, "splash-icon.png"), optimize=True)

    # Adaptive layers: same scale as the icon if it already fits the safe zone,
    # otherwise shrink (with a small margin) so it fits.
    r = _max_radius(mask)
    adaptive_scale = 1.0 if r <= SAFE_RADIUS else (SAFE_RADIUS * 0.97) / r
    adaptive = bull_t if adaptive_scale == 1.0 else white_transparent(bull_mask(adaptive_scale))
    adaptive.save(os.path.join(out, "android-icon-foreground.png"), optimize=True)
    adaptive.save(os.path.join(out, "android-icon-monochrome.png"), optimize=True)

    Image.new("RGB", (CANVAS, CANVAS), BRAND).save(
        os.path.join(out, "android-icon-background.png"), optimize=True)

    icon.resize((64, 64), Image.LANCZOS).save(os.path.join(out, "favicon.png"), optimize=True)

    for name in ("icon.png", "splash-icon.png", "android-icon-foreground.png",
                 "android-icon-background.png", "android-icon-monochrome.png", "favicon.png"):
        p = os.path.join(out, name)
        with Image.open(p) as im:
            print(f"{name:30s} {im.size[0]}x{im.size[1]} {im.mode:4s} {os.path.getsize(p)} bytes")
    print(f"bull max radius from centre: {r:.1f}px (safe-zone radius {SAFE_RADIUS:.1f}px), "
          f"adaptive scale {adaptive_scale:.3f}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
