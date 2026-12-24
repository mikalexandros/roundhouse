# python3 tools/grade.py <map> <in.png> <out.webp>
# Turns a plain picture of the game into a poster: brushed flat like gouache, inked along the edges, light that
# blooms, and two colours per map, one for the dark and one for the light. Used by tools/stills.js.
import sys
import numpy as np
from PIL import Image, ImageFilter

SIZE = (1600, 900)
# sky: what the light colour turns into towards the top of the picture. raw: how much of the real picture stays.
# lift: exposure. dark, light: the colours pulled into shadow and highlight. tone: how hard. sat: colour. glow: bloom.
LOOK = {
    'roundhouse': dict(lift=1.75, dark=(18, 34, 66), light=(255, 176, 92), tone=.34, sat=1.22, glow=.55),
    'beach': dict(lift=1.08, dark=(8, 62, 88), light=(255, 214, 150), sky=(92, 196, 206), tone=.52, sat=1.5, glow=.32),
    'base': dict(lift=1.12, dark=(62, 18, 40), light=(255, 190, 92), sky=(236, 84, 48), tone=.62, sat=1.35, glow=.40),
    'cinema': dict(lift=2.1, dark=(28, 14, 48), light=(255, 188, 104), tone=.34, sat=1.3, glow=.42, raw=.5),
    'nimbus': dict(lift=.96, dark=(38, 44, 110), light=(255, 214, 150), tone=.30, sat=1.22, glow=.30),
    'plumb': dict(lift=.98, dark=(42, 20, 84), light=(255, 178, 150), tone=.40, sat=1.42, glow=.34),
}


def box(a, r):
    # Mean over a (r+1)-square whose far corner is each pixel, by running sums.
    n = r + 1
    c = np.cumsum(np.cumsum(np.pad(a, ((n, 0), (n, 0)) + ((0, 0),) * (a.ndim - 2)), 0), 1)
    return (c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]) / (n * n)


def brush(a, r):
    # Kuwahara: every pixel takes the mean of the calmest of the four squares it is a corner of.
    p = np.pad(a, ((r, r), (r, r), (0, 0)), 'edge')
    m, q = box(p, r), box((p ** 2).sum(2), r)
    var = q - (m ** 2).sum(2)
    h, w = a.shape[:2]
    best, out = None, None
    for y, x in ((r, r), (r, 2 * r), (2 * r, r), (2 * r, 2 * r)):
        v, c = var[y:y + h, x:x + w], m[y:y + h, x:x + w]
        if best is None:
            best, out = v.copy(), c.copy()
        else:
            k = v < best
            best[k], out[k] = v[k], c[k]
    return out


def blur(a, r):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float64) / 255


def luma(a):
    return a @ np.array([.299, .587, .114])


def grade(name, src, out):
    k = LOOK[name]
    a = np.asarray(Image.open(src).convert('RGB').resize(SIZE, Image.LANCZOS), np.float64) / 255
    a = 1 - (1 - a) ** k['lift']
    # Brush, twice over, with a little of the real picture left in it.
    raw = k.get('raw', .2)
    a = (1 - raw) * brush(brush(a, 3), 2) + raw * a
    # Ink: darker where the light changes at an edge.
    y = luma(blur(a, .8))
    e = np.hypot(*np.gradient(y))
    a *= 1 - np.clip((e - .025) * 7, 0, .5)[..., None]
    # Contrast, then colour.
    a = np.clip(a, 0, 1)
    a = .45 * a + .55 * (a * a * (3 - 2 * a))
    y = luma(a)[..., None]
    a = y + (a - y) * k['sat']
    # Two colours: the dark one laid into the shadows, the light one over the highlights.
    dark, light = (np.array(k[c]) / 255 for c in ('dark', 'light'))
    a = a * (1 - k['tone'] * (1 - y)) + dark * k['tone'] * (1 - y) ** 2.2
    row = np.linspace(1, 0, a.shape[0])[:, None, None]
    light = light + (np.array(k.get('sky', k['light'])) / 255 - light) * np.clip((row - .45) / .5, 0, 1)
    a = a * (1 - k['tone'] * y) + (y ** .7 * light * 1.15) * k['tone'] * y
    # Light that spills.
    hot = np.clip(a - .62, 0, 1) * 1.9
    a = 1 - (1 - np.clip(a, 0, 1)) * (1 - np.clip(k['glow'] * (blur(hot, 10) + blur(hot, 38)), 0, 1))
    # The corners fall away.
    h, w = a.shape[:2]
    v, u = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]
    a *= (1 - .42 * np.clip((u * u * .8 + v * v * .9) - .35, 0, 1) ** 1.2)[..., None]
    a += np.random.default_rng(7).normal(0, .008, (h, w, 1))
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(out, quality=80, method=6)


if __name__ == '__main__':
    grade(*sys.argv[1:4])
