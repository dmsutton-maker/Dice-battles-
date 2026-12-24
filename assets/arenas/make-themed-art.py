"""
Inventory pictures for the THEMED battlefields (sixteen, and Dino Valley).

The four originals have bespoke scenes in make-arenas.py. These sixteen
are painted from the same source their arenas are: the script parses
src/arena/themeData.ts and uses each theme's own meadow, hill, mountain
and sky colours, so the thumbnail literally cannot disagree with the
place it opens. Only the landmark glyph in front — the snowman, the
cactus, the lava pool — is drawn here, in that theme's prop colours.

Judge the output at 58pt (the sheet shows both sizes). Each picture is
ONE bold landmark plus small decoration around it. The landmark has to
survive being 58 pixels wide, so it stays big and central; the extras —
birds, sparks, shells, a chest, a lander — are what David asked for on
26 Aug 2026 to "make them look better", and they are sized to read as
texture at thumbnail size and as detail when the arena tile is large.

Brightness matters as much as detail. David, same day: "a lot of these
new maps are way too dark and you can't really tell what it is." The
worst five (city, volcano, cavern, aurora, glade) were repainted in
themeData.ts and their glyphs lightened here; the check is mean HSV
value and the share of pixels below a third brightness.
"""
import math
import re
from PIL import Image, ImageDraw

S = 348
OUT = 174
ROOT = '/home/user/Dice-battles-'

SRC = open(f'{ROOT}/src/arena/themeData.ts').read()

IDS = ['snow', 'desert', 'volcano', 'beach', 'candy', 'glade', 'autumn', 'cove',
       'farm', 'aurora', 'reef', 'cavern', 'city', 'sky', 'moon', 'toybox', 'dino',
       'suntemple', 'moongarden',
       'gingerbread', 'twinklemarket',
       'lighthouse',
       'butterflyhouse',
       'rainforest',
       'pandagrove',
       'lotuspond',
       'joust',
       'dragonpeak',
       'kitehill',
       'bigtop',
       'seasidefair',
       'speedway',
       'treehouse',
       'campsite',
       'minigolf',
       'aquarium',
       'bakery',
       'trainstation',
       'skatepark',
       'bowlingalley',
       'arcade',
       'hedgemaze',
       'icerink',
       'swimmingpool',
       'constructionsite',
       'galleon',
       'kelpforest',
       'clocktower',
       'crayonvalley',
       'pumpkinpatch',
       'hauntedmanor',
       'goldmine',
       'frontiertown',
       'firesidelodge',
       'skislope',
       # New battlefields go ABOVE this comment, one line per season.
       ]


def hx(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# Everything is searched from HERE, never from the top of the file.
#
# The bug this fixes: `SRC.index('\n  sky: {')` matched the `sky:` FIELD
# of the ArenaTheme type at themeData.ts:143 long before it reached the
# `sky` theme, and that field's block runs to the `\n  },` that closes
# the snow theme — so Sky Kingdom's shelf picture was painted in Snowy
# Hollow's colours from the day this script was written. Any theme id
# that shares a name with a field of the type had the same problem.
THEMES_AT = SRC.index('export const ARENA_THEMES')


def theme_block(tid):
    at = SRC.index(f'\n  {tid}: {{', THEMES_AT)
    end = SRC.index('\n  },', at)
    return SRC[at:end]


def field(block, name):
    m = re.search(rf"{name}: '(#[0-9a-f]{{6}})'", block)
    return m.group(1) if m else None


def sky_color(tid):
    at = SRC.index(f'\n  {tid}: {{ name:', THEMES_AT)
    line = SRC[at:SRC.index('\n', at + 2)]
    return re.search(r"skyColor: '(#[0-9a-f]{6})'", line).group(1)


def lighten(rgb, f):
    return tuple(min(255, int(c + (255 - c) * f)) for c in rgb)


def darken(rgb, f):
    return tuple(int(c * (1 - f)) for c in rgb)


def canvas(top, bottom):
    img = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(img)
    for y in range(S):
        t = y / S
        d.line([(0, y), (S, y)], fill=tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3)))
    return img


def rounded(img):
    m = Image.new('L', (S, S), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.16), fill=255)
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    out.paste(img, (0, 0), m)
    return out


def base_scene(tid):
    """Sky gradient + ground + hills, straight from the theme."""
    block = theme_block(tid)
    sky = hx(sky_color(tid))
    meadow = hx(field(block, 'meadow'))
    hill = hx(field(block, 'hill'))
    mountain = field(block, 'mountain')

    img = canvas(lighten(sky, 0.18), sky)
    d = ImageDraw.Draw(img)
    if mountain:
        mrgb = hx(mountain)
        d.polygon([(30, 210), (110, 110), (190, 210)], fill=mrgb)
        d.polygon([(150, 210), (250, 90), (348, 210)], fill=darken(mrgb, 0.12))
    d.rectangle([0, 200, S, S], fill=meadow)
    d.ellipse([-70, 180, 170, 260], fill=hill)
    d.ellipse([180, 186, 420, 262], fill=hill)
    return img, d, {'meadow': meadow, 'hill': hill, 'sky': sky}


# ── small shared decorations ──────────────────────────────────────────
#
# David, 26 Aug 2026: "add some extra decorations on them to make them
# look better." These are the extras. They are deliberately SMALL and
# high-contrast: the landmark still has to be the thing you see at 58pt,
# so the decoration is a bird, a spark, a shell — read as texture at
# thumbnail size and as detail at full size.

def sparkles(d, spots, col=(255, 255, 255)):
    for x, y, r in spots:
        d.ellipse([x - r, y - r, x + r, y + r], fill=col)


def birds(d, spots, col=(60, 60, 70)):
    """Little flying Vs. Two strokes each — anything more is a smudge."""
    for x, y, s in spots:
        w = int(4 * s)
        d.line([(x - 13 * s, y + 5 * s), (x, y - 4 * s)], fill=col, width=w, joint='curve')
        d.line([(x, y - 4 * s), (x + 13 * s, y + 5 * s)], fill=col, width=w, joint='curve')


def tufts(d, spots, col):
    """Clumps of grass/weed along the ground line."""
    for x, y, h in spots:
        for k in (-1, 0, 1):
            d.line([(x + k * h * 0.32, y), (x + k * h * 0.55, y - h)], fill=col, width=4)


def star(d, cx, cy, r, col, points=5):
    pts = []
    for k in range(points * 2):
        rad = r if k % 2 == 0 else r * 0.44
        a = math.radians(-90 + k * 180 / points)
        pts.append((cx + math.cos(a) * rad, cy + math.sin(a) * rad))
    d.polygon(pts, fill=col)


def stones(d, spots, col):
    for x, y, r in spots:
        d.ellipse([x - r, y - r * 0.72, x + r, y + r * 0.72], fill=col)


# ── landmark glyphs, one per theme ────────────────────────────────────

def g_snow(d, c):
    # A snowman beside snowy pines, with a scarf and falling snow.
    for x, s in ((70, 1.0), (300, 0.8), (240, 0.5)):
        apex = 210 - 96 * s
        d.polygon([(x, apex + 6 * s), (x - 44 * s, 240), (x + 44 * s, 240)], fill=(47, 90, 66))
        d.polygon([(x, apex), (x - 26 * s, apex + 44 * s), (x + 26 * s, apex + 44 * s)],
                  fill=(238, 245, 250))
    for r, y in ((46, 288), (32, 226), (24, 182)):
        d.ellipse([180 - r, y - r, 180 + r, y + r], fill=(250, 252, 254))
        d.ellipse([180 - r, y - r, 180 + r, y + r], outline=(184, 202, 216), width=3)
    d.rectangle([150, 197, 210, 210], fill=(216, 64, 64))
    d.polygon([(196, 206), (212, 250), (192, 250), (186, 206)], fill=(216, 64, 64))
    d.ellipse([166, 172, 176, 182], fill=(41, 38, 56))
    d.ellipse([186, 172, 196, 182], fill=(41, 38, 56))
    d.polygon([(180, 186), (216, 192), (180, 200)], fill=(252, 132, 3))
    stones(d, ((60, 306, 16), (306, 300, 13)), (199, 214, 226))
    sparkles(d, ((44, 62, 6), (104, 110, 5), (158, 44, 6), (232, 86, 5),
                 (306, 40, 6), (322, 142, 5), (74, 158, 5), (262, 152, 6)))

def g_desert(d, c):
    x = 180
    d.rounded_rectangle([x - 16, 130, x + 16, 300], radius=16, fill=(74, 143, 79))
    d.rounded_rectangle([x - 70, 170, x - 40, 240], radius=14, fill=(74, 143, 79))
    d.rounded_rectangle([x - 70, 165, x - 40, 200], radius=14, fill=(74, 143, 79))
    d.rounded_rectangle([x + 40, 190, x + 70, 260], radius=14, fill=(66, 128, 70))
    # A flower on the crown, the way a saguaro actually blooms.
    d.ellipse([x - 13, 118, x + 13, 144], fill=(232, 92, 122))
    d.ellipse([x - 5, 126, x + 5, 136], fill=(255, 241, 184))
    d.ellipse([270, 40, 330, 100], fill=(255, 241, 184))
    # Tumbleweed, scattered stones, a pair of birds.
    d.ellipse([52, 262, 108, 318], outline=(150, 108, 56), width=6)
    d.arc([44, 272, 116, 308], 300, 120, fill=(168, 126, 68), width=5)
    d.arc([62, 254, 98, 326], 200, 20, fill=(168, 126, 68), width=5)
    d.arc([50, 260, 110, 320], 40, 220, fill=(168, 126, 68), width=5)
    stones(d, ((252, 302, 15), (282, 314, 10), (312, 298, 12)), darken(c['meadow'], 0.24))
    birds(d, ((92, 84, 1.0), (136, 58, 0.8)), (150, 108, 56))

def g_volcano(d, c):
    # A rim of cones with lava running down one, lit from below. Repainted
    # 26 Aug 2026: it was 53% below a third brightness AND the single wide
    # stream down the middle of a narrow cone read as a lit tower.
    d.rectangle([0, 148, S, 202], fill=(140, 66, 74))
    d.polygon([(196, 306), (288, 126), (348, 306)], fill=(92, 62, 66))
    d.polygon([(-10, 306), (58, 152), (150, 306)], fill=(92, 62, 66))
    d.polygon([(26, 324), (174, 88), (322, 324)], fill=(74, 54, 58))
    d.polygon([(174, 88), (322, 324), (248, 324)], fill=(99, 70, 70))
    d.ellipse([142, 74, 206, 106], fill=(255, 140, 46))
    d.polygon([(158, 96), (132, 236), (158, 240), (172, 96)], fill=(255, 140, 46))
    d.polygon([(186, 98), (212, 196), (196, 200), (178, 98)], fill=(255, 92, 30))
    d.polygon([(196, 132), (238, 214), (222, 218), (188, 138)], fill=(255, 92, 30))
    d.ellipse([138, 22, 192, 60], fill=(150, 84, 88))
    d.ellipse([178, 6, 248, 52], fill=(122, 72, 78))
    sparkles(d, ((150, 42, 6), (216, 28, 5), (196, 56, 7), (124, 64, 5), (240, 64, 6)),
             (255, 196, 80))
    d.ellipse([18, 290, 152, 334], fill=(60, 42, 46))
    d.ellipse([30, 298, 140, 328], fill=(255, 122, 47))
    d.ellipse([54, 304, 116, 320], fill=(255, 196, 80))
    stones(d, ((266, 308, 24), (312, 320, 17)), (99, 70, 70))

def g_beach(d, c):
    d.rectangle([0, 200, S, 250], fill=(63, 201, 194))
    for wy in (214, 234):
        for wx in range(0, S, 70):
            d.arc([wx, wy - 8, wx + 46, wy + 8], 200, 340, fill=(190, 240, 236), width=5)
    d.polygon([(250, 300), (262, 140), (280, 300)], fill=(138, 99, 56))
    for i in range(5):
        a = math.radians(-25 + i * 45)
        d.polygon([(266, 142), (266 + math.cos(a) * 84, 130 + math.sin(a) * 52),
                   (272 + math.cos(a) * 74, 146 + math.sin(a) * 56)], fill=(58, 138, 74))
    d.ellipse([248, 176, 268, 192], fill=(150, 96, 44))
    d.rounded_rectangle([84, 250, 168, 300], radius=12, fill=(138, 99, 56))
    d.rectangle([84, 262, 168, 270], fill=(230, 200, 120))
    d.ellipse([110, 232, 142, 258], fill=(255, 210, 31))
    # A starfish, a shell and gulls.
    star(d, 52, 296, 30, (255, 122, 122))
    d.pieslice([186, 288, 232, 326], 180, 360, fill=(255, 236, 214))
    for k in range(4):
        d.line([(209, 326), (186 + k * 15, 292)], fill=(226, 190, 168), width=3)
    birds(d, ((80, 74, 1.1), (128, 48, 0.85), (312, 122, 0.8)), (90, 96, 112))

def g_candy(d, c):
    # A real spiral on each lollipop, plus a candy cane and sprinkles.
    for x, col in ((90, (255, 110, 110)), (180, (138, 224, 192)), (270, (255, 210, 31))):
        d.rectangle([x - 5, 180, x + 5, 310], fill=(247, 240, 224))
        d.ellipse([x - 44, 96, x + 44, 184], fill=col)
        cy = 140
        pts = []
        for t in range(0, 260, 6):
            a = math.radians(t * 2.1)
            r = 4 + t * 0.115
            pts.append((x + math.cos(a) * r, cy + math.sin(a) * r * 0.95))
        d.line(pts, fill=(255, 255, 255), width=8, joint='curve')
    d.line([(38, 320), (38, 210)], fill=(255, 255, 255), width=18)
    d.arc([26, 176, 86, 236], 150, 350, fill=(255, 255, 255), width=18)
    for k, y in enumerate(range(212, 320, 26)):
        d.line([(30, y + 8), (46, y)], fill=(226, 74, 96), width=7)
    for sx, sy, ang, col in ((120, 296, 20, (255, 110, 110)), (150, 316, -30, (138, 224, 192)),
                             (206, 300, 40, (176, 110, 232)), (238, 322, -15, (255, 210, 31)),
                             (300, 306, 55, (255, 110, 110)), (330, 288, -40, (138, 224, 192))):
        a = math.radians(ang)
        d.line([(sx - math.cos(a) * 12, sy - math.sin(a) * 12),
                (sx + math.cos(a) * 12, sy + math.sin(a) * 12)], fill=col, width=7)

def g_glade(d, c):
    # DOME caps on fat stems, a glowing pool at their feet, fireflies.
    d.ellipse([96, 288, 264, 330], fill=(52, 168, 148))
    d.ellipse([116, 294, 244, 322], fill=(126, 232, 214))
    for x, s, col in ((96, 1.25, (79, 208, 201)), (252, 1.0, (87, 232, 169)), (178, 0.72, (138, 212, 232))):
        top = 250 - 95 * s
        d.rounded_rectangle([x - 15 * s, top + 52 * s, x + 15 * s, 302], radius=12, fill=(224, 216, 200))
        d.pieslice([x - 62 * s, top, x + 62 * s, top + 110 * s], 180, 360, fill=col)
        for ox, oy, r in ((-30, 34, 9), (6, 16, 11), (34, 38, 8)):
            d.ellipse([x + ox * s - r, top + oy * s - r, x + ox * s + r, top + oy * s + r],
                      fill=(240, 250, 250))
    tufts(d, ((44, 316, 26), (318, 312, 22), (150, 326, 18)), (46, 122, 84))
    sparkles(d, ((60, 120, 6), (300, 90, 6), (200, 50, 5), (132, 152, 6), (330, 170, 5),
                 (86, 62, 5), (248, 128, 6), (24, 196, 5)), (255, 255, 210))

def g_autumn(d, c):
    for x, col, s in ((90, (208, 100, 46), 1.1), (230, (201, 144, 58), 1.3), (330, (179, 73, 46), 0.8)):
        d.rectangle([x - 9 * s, 200, x + 9 * s, 280], fill=(110, 74, 40))
        d.ellipse([x - 60 * s, 90, x + 60 * s, 220], fill=col)
        sparkles(d, ((x - 22 * s, 130, 8), (x + 26 * s, 168, 7)), lighten(col, 0.35))
    # Leaves on the ground and a few still falling.
    for lx, ly, col in ((60, 300, (208, 100, 46)), (150, 316, (201, 144, 58)),
                        (260, 296, (179, 73, 46)), (320, 320, (208, 100, 46)),
                        (108, 328, (201, 144, 58)), (206, 308, (208, 100, 46))):
        d.ellipse([lx, ly, lx + 24, ly + 15], fill=col)
    for lx, ly, col in ((44, 232, (208, 100, 46)), (176, 250, (201, 144, 58)),
                        (300, 240, (179, 73, 46))):
        d.ellipse([lx, ly, lx + 20, ly + 13], fill=col)
    birds(d, ((70, 60, 0.9), (300, 46, 0.7)), (110, 74, 40))

def g_cove(d, c):
    d.rectangle([0, 210, S, 268], fill=(42, 122, 158))
    for wx in range(0, S, 64):
        d.arc([wx, 222, wx + 44, 238], 200, 340, fill=(140, 196, 214), width=4)
    d.polygon([(90, 250), (270, 250), (240, 296), (120, 296)], fill=(107, 74, 44))
    d.rectangle([176, 110, 186, 252], fill=(74, 56, 35))
    d.polygon([(186, 118), (186, 210), (262, 196)], fill=(233, 228, 216))
    d.polygon([(176, 130), (176, 190), (118, 182)], fill=(216, 208, 190))
    d.polygon([(178, 96), (178, 116), (214, 106)], fill=(29, 26, 46))
    # A treasure chest spilling gold, and a barrel.
    d.rounded_rectangle([32, 282, 116, 330], radius=6, fill=(122, 82, 46))
    d.pieslice([32, 258, 116, 306], 180, 360, fill=(150, 104, 58))
    d.rectangle([32, 296, 116, 304], fill=(232, 190, 84))
    d.rectangle([66, 292, 82, 314], fill=(232, 190, 84))
    for gx, gy in ((122, 320), (138, 310), (154, 322), (108, 316)):
        d.ellipse([gx, gy, gx + 14, gy + 12], fill=(255, 210, 31))
    d.rounded_rectangle([282, 278, 336, 330], radius=10, fill=(126, 88, 50))
    for by in (292, 310):
        d.rectangle([282, by, 336, by + 7], fill=(84, 60, 36))
    birds(d, ((66, 66, 1.0), (270, 44, 0.8)), (60, 74, 88))

def g_farm(d, c):
    d.rectangle([90, 190, 250, 290], fill=(194, 59, 59))
    d.polygon([(78, 190), (170, 128), (262, 190)], fill=(138, 142, 153))
    d.rounded_rectangle([148, 230, 194, 290], radius=8, fill=(240, 230, 196))
    d.line([148, 260, 194, 260], fill=(194, 59, 59), width=5)
    d.line([171, 230, 171, 290], fill=(194, 59, 59), width=5)
    d.ellipse([154, 156, 186, 188], fill=(240, 230, 196))
    for x in (290, 322):
        d.ellipse([x - 20, 262, x + 20, 298], fill=(223, 192, 96))
    # A rail fence along the front and flowers in the grass.
    d.rectangle([0, 300, S, 308], fill=(214, 196, 158))
    d.rectangle([0, 318, S, 326], fill=(214, 196, 158))
    for fx in range(16, S, 58):
        d.rectangle([fx, 292, fx + 10, 336], fill=(184, 162, 122))
    for fx, col in ((44, (255, 210, 31)), (128, (255, 110, 110)), (216, (255, 255, 255)),
                    (300, (255, 210, 31))):
        d.line([(fx, 314), (fx, 300)], fill=(92, 158, 61), width=4)
        d.ellipse([fx - 8, 290, fx + 8, 304], fill=col)
    birds(d, ((60, 70, 1.0), (300, 52, 0.8)), (110, 118, 130))

def g_aurora(d, c):
    # CURTAINS of light over SNOW. Ground and sky swapped roles on 26 Aug
    # 2026: the dark now lives in the sky where it belongs, and the
    # curtains have something pale to be seen against.
    for sx, sy, r in ((40, 40, 5), (108, 22, 4), (196, 34, 5), (268, 18, 4), (324, 52, 5)):
        d.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(220, 236, 246))
    for x0, w, col in ((30, 56, (46, 168, 116)), (120, 72, (79, 232, 154)),
                       (230, 60, (46, 168, 116)), (310, 48, (79, 232, 154))):
        d.polygon([(x0 + w * 0.3, 206), (x0 + 26, 10), (x0 + 26 + w, 10),
                   (x0 + w * 0.74, 206)], fill=col)
    for x0, w in ((132, 40), (242, 32)):
        d.polygon([(x0 + w * 0.3, 196), (x0 + 22, 14), (x0 + 22 + w, 14),
                   (x0 + w * 0.72, 196)], fill=(190, 255, 220))
    d.rectangle([0, 200, S, S], fill=c['meadow'])
    d.ellipse([-70, 180, 170, 260], fill=c['hill'])
    d.ellipse([180, 186, 420, 262], fill=c['hill'])
    for x, s in ((80, 1.0), (280, 1.2)):
        d.polygon([(x, 210 - 80 * s), (x - 36 * s, 250), (x + 36 * s, 250)], fill=(16, 66, 56))
        d.polygon([(x, 214 - 80 * s), (x - 20 * s, 224), (x + 20 * s, 224)], fill=(226, 240, 246))
    # Ice floes and a glow on the snow under the curtains.
    d.ellipse([120, 286, 246, 326], fill=(146, 216, 214))
    d.ellipse([140, 292, 226, 318], fill=(196, 240, 236))
    stones(d, ((44, 306, 22), (312, 300, 18)), (168, 200, 212))

def g_reef(d, c):
    for x, col in ((80, (255, 138, 92)), (170, (255, 110, 158)), (270, (255, 201, 92))):
        for k in (-1, 0, 1):
            d.line([x, 300, x + k * 26, 210 + abs(k) * 26], fill=col, width=13)
            d.ellipse([x + k * 26 - 9, 202 + abs(k) * 26, x + k * 26 + 9, 220 + abs(k) * 26], fill=col)
    d.ellipse([236, 110, 288, 146], fill=(255, 210, 31))
    d.polygon([(236, 128), (214, 112), (214, 144)], fill=(255, 210, 31))
    d.ellipse([264, 120, 272, 128], fill=(10, 30, 40))
    # A second, smaller fish the other way, a starfish, more bubbles.
    d.ellipse([60, 88, 100, 116], fill=(126, 232, 214))
    d.polygon([(100, 102), (120, 88), (120, 116)], fill=(126, 232, 214))
    d.ellipse([70, 96, 78, 104], fill=(10, 30, 40))
    star(d, 312, 300, 28, (255, 138, 92))
    for bx, by, r in ((120, 100, 7), (150, 70, 9), (130, 40, 6), (296, 74, 8), (312, 44, 6)):
        d.ellipse([bx - r, by - r, bx + r, by + r], outline=(191, 226, 242), width=3)
    tufts(d, ((36, 318, 30), (206, 326, 22)), (46, 154, 128))

def g_cavern(d, c):
    # Gold spires among the amethyst, on rock light enough to read. The
    # near-black version was 55% below a third brightness and looked
    # like a smudge at 58pt.
    d.ellipse([20, 244, 336, 334], fill=(94, 80, 117))
    d.ellipse([44, 252, 312, 316], fill=(110, 95, 136))
    for x, h, col in ((60, 100, (240, 214, 138)), (120, 140, (201, 138, 255)), (180, 180, (163, 122, 232)),
                      (250, 110, (220, 174, 255)), (315, 140, (240, 214, 138))):
        d.polygon([(x - 26, 320), (x, 320 - h), (x + 26, 320)], fill=col)
        d.polygon([(x, 320 - h), (x + 26, 320), (x, 320)], fill=darken(col, 0.25))
        sparkles(d, ((x - 6, 328 - h, 6),), (255, 255, 255))
    # Stalactites hanging from the roof, and a glowing pool.
    for x, h, w in ((36, 70, 22), (96, 44, 16), (208, 58, 18), (300, 82, 24)):
        d.polygon([(x - w, 0), (x + w, 0), (x, h)], fill=(88, 74, 110))
    d.ellipse([126, 302, 248, 334], fill=(127, 212, 232))
    d.ellipse([146, 308, 228, 326], fill=(198, 238, 248))
    sparkles(d, ((70, 122, 5), (270, 96, 6), (166, 60, 5)), (240, 214, 138))

def g_city(d, c):
    # DUSK, not midnight. This was the darkest picture in the set — 88%
    # of its pixels below a third brightness — which is exactly why
    # David could not tell what it was. The concrete is now lit from the
    # streets and the windows are brighter than the walls by a mile.
    for x, w, h, col in ((14, 52, 128, (68, 74, 102)), (40, 56, 168, (56, 62, 88)),
                         (110, 66, 224, (74, 80, 108)), (190, 56, 182, (60, 66, 94)),
                         (256, 70, 244, (80, 86, 116)), (312, 40, 150, (62, 68, 96))):
        d.rectangle([x, 320 - h, x + w, 320], fill=col)
        d.rectangle([x, 320 - h, x + w, 320 - h + 7], fill=lighten(col, 0.22))
        for wy in range(320 - h + 18, 312, 26):
            for wx in range(x + 10, x + w - 12, 20):
                lit = (wx * 7 + wy * 13) % 3 != 0
                d.rectangle([wx, wy, wx + 9, wy + 13],
                            fill=(255, 214, 122) if lit else (120, 128, 150))
    # A water tank and an aerial on the tallest roof, and a red beacon.
    d.rectangle([272, 56, 314, 76], fill=(96, 84, 74))
    for lx in (278, 306):
        d.line([(lx, 76), (lx, 90)], fill=(96, 84, 74), width=5)
    d.line([(140, 96), (140, 46)], fill=(150, 158, 180), width=5)
    d.line([(128, 60), (152, 60)], fill=(150, 158, 180), width=4)
    d.ellipse([132, 34, 148, 50], fill=(255, 110, 110))
    d.ellipse([282, 22, 330, 70], fill=(248, 242, 222))
    sparkles(d, ((40, 40, 5), (96, 26, 4), (186, 34, 5), (232, 18, 4)), (222, 228, 244))

def g_sky(d, c):
    bands = [(255, 110, 110), (252, 132, 3), (255, 229, 33), (51, 204, 107), (63, 127, 208), (176, 110, 232)]
    for i, col in enumerate(bands):
        d.arc([30 + i * 9, 120 + i * 9, 318 - i * 9, 408 - i * 9], 180, 360, fill=col, width=10)
    for x, y, s in ((80, 250, 1.2), (250, 230, 1.0)):
        for dx, r in ((-30, 26), (0, 36), (30, 24)):
            d.ellipse([x + dx * s - r * s, y - r * s, x + dx * s + r * s, y + r * s], fill=(255, 255, 255))
    # A little turret on the far cloud, and birds crossing the arch.
    d.rectangle([236, 176, 268, 218], fill=(226, 238, 248))
    for mx in (236, 250, 264):
        d.rectangle([mx, 168, mx + 9, 180], fill=(226, 238, 248))
    d.polygon([(228, 172), (252, 138), (276, 172)], fill=(255, 210, 31))
    d.ellipse([246, 190, 258, 202], fill=(140, 172, 196))
    birds(d, ((116, 132, 1.1), (160, 100, 0.85), (306, 148, 0.9)), (92, 122, 150))
    sparkles(d, ((44, 88, 6), (330, 100, 5)), (255, 255, 255))

def g_moon(d, c):
    for x, y, r in ((90, 250, 26), (220, 290, 20), (290, 240, 15), (160, 310, 13), (44, 296, 18)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=darken(c['meadow'], 0.18))
        d.ellipse([x - r, y - r, x + r, y + r], outline=lighten(c['meadow'], 0.2), width=3)
    d.ellipse([60, 40, 150, 130], fill=(63, 127, 208))
    d.ellipse([80, 60, 116, 88], fill=(51, 160, 96))
    d.ellipse([96, 90, 126, 112], fill=(255, 255, 255))
    # A flag, and a lander standing on three legs.
    d.line([(196, 300), (196, 196)], fill=(226, 230, 238), width=6)
    d.polygon([(199, 198), (256, 212), (199, 238)], fill=(216, 64, 64))
    d.rectangle([264, 246, 330, 286], fill=(198, 202, 212))
    d.polygon([(264, 246), (297, 220), (330, 246)], fill=(226, 230, 238))
    d.ellipse([286, 256, 308, 276], fill=(87, 201, 232))
    for lx, ex in ((268, 250), (297, 297), (326, 344)):
        d.line([(lx, 286), (ex, 314)], fill=(150, 156, 170), width=5)
    for sx, sy, r in ((230, 60, 5), (280, 100, 4), (320, 50, 5), (200, 120, 4), (36, 150, 5)):
        d.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(255, 255, 255))

def g_toybox(d, c):
    blocks = [((90, 250), (194, 59, 59)), ((170, 250), (63, 127, 208)),
              ((130, 180), (63, 163, 92)), ((260, 250), (255, 210, 31))]
    for (x, y), col in blocks:
        d.rectangle([x - 36, y - 36, x + 36, y + 36], fill=col)
        d.rectangle([x - 36, y - 36, x + 36, y + 36], outline=darken(col, 0.3), width=4)
        d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=lighten(col, 0.3))
    d.rectangle([40, 90, 62, 200], fill=(255, 210, 31))
    d.polygon([(40, 90), (62, 90), (51, 62)], fill=(230, 200, 120))
    d.polygon([(46, 74), (56, 74), (51, 62)], fill=(29, 26, 46))
    # A beach ball and a spinning top on the floor.
    d.ellipse([278, 288, 336, 334], fill=(255, 255, 255))
    for k, col in enumerate(((194, 59, 59), (63, 127, 208), (63, 163, 92))):
        d.pieslice([278, 288, 336, 334], -90 + k * 60, -90 + (k + 1) * 60, fill=col)
    d.rounded_rectangle([44, 288, 148, 322], radius=8, fill=(176, 110, 232))
    d.rounded_rectangle([100, 262, 148, 292], radius=6, fill=(87, 201, 232))
    for wx in (66, 126):
        d.ellipse([wx - 16, 310, wx + 16, 342], fill=(60, 56, 74))
        d.ellipse([wx - 7, 319, wx + 7, 333], fill=(226, 220, 208))
    sparkles(d, ((214, 96, 7), (312, 138, 6), (26, 244, 6)), (255, 246, 216))

def g_dino(d, c):
    # Dino Valley, 20 Oct 2026: a long-neck in front of a smoking volcano,
    # a pterodactyl overhead, ferns in front.
    d.polygon([(214, 206), (262, 112), (284, 112), (334, 206)], fill=(122, 102, 80))
    d.polygon([(262, 112), (284, 112), (278, 124), (268, 124)], fill=(255, 140, 60))
    for k, (sx, sy, r) in enumerate(((272, 96, 12), (262, 78, 15), (276, 56, 18))):
        d.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(206, 200, 196))
    body = (138, 156, 112)
    d.ellipse([86, 196, 236, 268], fill=body)
    d.polygon([(220, 214), (300, 236), (232, 250)], fill=body)
    d.polygon([(104, 214), (70, 120), (88, 112), (128, 214)], fill=body)
    d.ellipse([56, 98, 102, 124], fill=body)
    d.ellipse([66, 104, 74, 112], fill=(30, 30, 30))
    for lx in (108, 136, 184, 210):
        d.rectangle([lx, 250, lx + 20, 300], fill=(118, 136, 96))
    for sx, sy in ((150, 214), (180, 206), (200, 226), (126, 232)):
        d.ellipse([sx - 9, sy - 6, sx + 9, sy + 6], fill=(106, 132, 86))
    # A pterodactyl: two swept wings and a crest.
    d.polygon([(118, 52), (64, 40), (100, 62)], fill=(192, 120, 74))
    d.polygon([(118, 52), (172, 40), (136, 62)], fill=(192, 120, 74))
    d.polygon([(112, 50), (128, 50), (120, 70)], fill=(160, 96, 60))
    # Ferns along the front.
    for fx in range(10, S, 46):
        for k in (-2, -1, 0, 1, 2):
            d.line([(fx, 336), (fx + k * 10, 304 + abs(k) * 6)], fill=(79, 138, 48), width=5)
    stones(d, ((300, 312, 12), (44, 300, 9)), (154, 140, 116))

def g_suntemple(d, c):
    # Sun Temple, season 2 of the pass (21 Oct 2026): a big sun over a
    # stepped sandstone shrine, an obelisk either side, palms and a
    # brazier in front.
    for r, col in ((70, (255, 214, 120)), (52, (255, 232, 160)), (34, (255, 246, 208))):
        d.ellipse([174 - r, 96 - r, 174 + r, 96 + r], fill=col)
    for k in range(12):
        a = math.radians(k * 30 + 15)
        d.line([(174 + math.cos(a) * 74, 96 + math.sin(a) * 74),
                (174 + math.cos(a) * 98, 96 + math.sin(a) * 98)], fill=(255, 214, 120), width=7)
    for w, y, col in ((200, 300, (200, 162, 100)), (150, 262, (217, 184, 120)), (100, 226, (232, 208, 160))):
        d.rectangle([174 - w // 2, y - 38, 174 + w // 2, y], fill=col)
        d.rectangle([174 - w // 2, y - 38, 174 + w // 2, y - 32], fill=lighten(col, 0.25))
    d.rectangle([160, 262, 188, 300], fill=(100, 70, 40))
    d.ellipse([162, 196, 186, 220], fill=(240, 178, 64))
    for x in (46, 302):
        d.polygon([(x - 10, 300), (x + 10, 300), (x + 4, 150), (x - 4, 150)], fill=(232, 208, 160))
        d.polygon([(x - 5, 152), (x + 5, 152), (x, 132)], fill=(240, 178, 64))
    for x, s in ((96, 0.8), (262, 0.7)):
        d.line([(x, 300), (x + 8 * s, 230)], fill=(120, 80, 50), width=int(8 * s))
        for k in range(-2, 3):
            d.line([(x + 8 * s, 232), (x + 8 * s + k * 34 * s, 212 + abs(k) * 14 * s)],
                   fill=(70, 140, 80), width=int(9 * s))
    # A brazier burning in front of the steps.
    d.rectangle([118, 286, 134, 310], fill=(74, 56, 35))
    d.ellipse([112, 268, 140, 292], fill=(255, 179, 71))
    d.ellipse([120, 262, 132, 282], fill=(255, 240, 176))
    birds(d, ((70, 60, 0.8), (300, 46, 0.7)))
    stones(d, ((36, 316, 10), (316, 318, 12)), (200, 162, 100))

def g_moongarden(d, c):
    # Moon Garden, season 2 of the pass: a big moon over a torii gate,
    # paper lanterns hanging from it, stone lanterns lit either side.
    d.ellipse([112, 28, 238, 154], fill=(170, 184, 255))
    d.ellipse([120, 36, 230, 146], fill=(244, 240, 224))
    for x, y, r in ((150, 70, 12), (190, 100, 9), (170, 120, 7)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=(216, 210, 192))
    sparkles(d, ((44, 50, 5), (292, 38, 5), (322, 112, 4), (24, 140, 4), (270, 170, 4), (90, 150, 4)),
             (255, 255, 240))
    red = (154, 47, 42)
    dark = (46, 42, 58)
    d.rectangle([80, 184, 268, 198], fill=dark)
    d.polygon([(80, 184), (80, 198), (62, 198), (70, 188)], fill=dark)
    d.polygon([(268, 184), (268, 198), (286, 198), (278, 188)], fill=dark)
    d.rectangle([92, 214, 256, 224], fill=red)
    for x in (104, 244):
        d.rectangle([x - 9, 190, x + 9, 304], fill=red)
    for x in (134, 174, 214):
        d.line([(x, 224), (x, 238)], fill=dark, width=2)
        d.rounded_rectangle([x - 12, 238, x + 12, 268], radius=10, fill=(255, 233, 176))
    for x in (36, 316):
        d.rectangle([x - 6, 250, x + 6, 300], fill=(138, 147, 168))
        d.rectangle([x - 16, 232, x + 16, 252], fill=(108, 117, 140))
        d.rectangle([x - 13, 236, x + 13, 248], fill=(255, 233, 176))
        d.polygon([(x - 20, 232), (x + 20, 232), (x, 218)], fill=(138, 147, 168))
    tufts(d, ((70, 318, 20), (286, 316, 22), (170, 322, 16)), (46, 90, 70))

def g_gingerbread(d, c):
    # Gingerbread Village, Season 2 of the pass, Sugar & Snow (8 Nov 2026):
    # a gingerbread cottage with an icing roof and a smoking chimney, candy
    # canes either side, a meringue snowman, and the sweet train in front.
    ginger = (154, 90, 42)
    icing = (255, 248, 240)
    dark = (110, 60, 20)
    d.ellipse([-20, 290, 370, 360], fill=(238, 243, 248))
    d.rectangle([104, 190, 244, 300], fill=ginger)
    d.polygon([(90, 196), (174, 110), (258, 196)], fill=icing)
    d.polygon([(100, 196), (174, 122), (248, 196)], fill=(246, 236, 222))
    for x in range(100, 250, 24):
        d.ellipse([x - 9, 190, x + 9, 206], fill=icing)
    d.rectangle([150, 236, 198, 300], fill=dark)
    d.ellipse([186, 266, 194, 274], fill=(242, 164, 198))
    d.rectangle([116, 214, 142, 240], fill=(255, 217, 138))
    d.rectangle([206, 214, 232, 240], fill=(255, 217, 138))
    for x, y in ((128, 214), (219, 214)):
        d.line([(x, y), (x, y + 26)], fill=icing, width=3)
        d.line([(x - 13, y + 13), (x + 13, y + 13)], fill=icing, width=3)
    d.rectangle([212, 128, 230, 170], fill=dark)
    d.rectangle([208, 124, 234, 132], fill=icing)
    for r, y in ((7, 110), (10, 94), (13, 74)):
        d.ellipse([221 - r, y - r, 221 + r, y + r], fill=(236, 236, 242))
    for x, col in ((140, (166, 227, 204)), (174, (242, 164, 198)), (208, (245, 223, 150))):
        d.ellipse([x - 9, 104, x + 9, 118], fill=col)
    for x in (56, 292):
        d.line([(x, 300), (x, 170)], fill=(244, 230, 208), width=12)
        for y in range(180, 300, 24):
            d.line([(x - 6, y + 6), (x + 6, y - 6)], fill=(184, 74, 92), width=5)
        d.arc([x - 18, 150, x + 18, 186], 180, 360, fill=(244, 230, 208), width=12)
    for r, y in ((20, 284), (14, 254), (10, 232)):
        d.ellipse([300 - r, y - r, 300 + r, y + r], fill=(252, 250, 246))
    d.polygon([(300, 230), (300, 236), (318, 234)], fill=(252, 132, 3))
    d.rectangle([44, 312, 92, 334], fill=ginger)
    d.rectangle([40, 306, 96, 312], fill=icing)
    d.ellipse([80, 296, 92, 308], fill=(236, 236, 242))
    for x, col in ((110, (242, 164, 198)), (160, (166, 227, 204)), (210, (245, 223, 150))):
        d.rectangle([x, 316, x + 40, 334], fill=ginger)
        d.rectangle([x - 2, 312, x + 42, 316], fill=icing)
        d.ellipse([x + 8, 302, x + 32, 318], fill=col)
    for x in range(52, 250, 18):
        d.ellipse([x - 5, 330, x + 5, 340], fill=icing)
    sparkles(d, ((30, 60, 4), (320, 50, 4), (280, 120, 3), (40, 130, 3)), (255, 255, 255))

def g_twinklemarket(d, c):
    # Twinkle Market, Season 2 of the pass: a market stall with a striped
    # awning under a string of lights, a decorated tree with a star, a
    # lantern post and parcels, on snow at night.
    d.ellipse([-20, 286, 370, 360], fill=(174, 184, 204))
    sparkles(d, ((40, 44, 4), (300, 36, 4), (330, 110, 3), (24, 120, 3), (260, 70, 3)), (255, 255, 240))
    tree = (47, 90, 62)
    for w, y in ((60, 180), (78, 230), (96, 282)):
        d.polygon([(258, y - 70), (258 - w // 2, y), (258 + w // 2, y)], fill=tree)
    d.rectangle([250, 282, 266, 300], fill=(107, 74, 44))
    for x, y, col in ((246, 200, (184, 74, 92)), (272, 226, (232, 194, 90)), (236, 258, (58, 138, 143)),
                      (268, 268, (255, 226, 168)), (258, 236, (184, 74, 92))):
        d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=col)
    d.polygon([(258, 92), (264, 108), (280, 110), (268, 120), (272, 136), (258, 128), (244, 136), (248, 120),
               (236, 110), (252, 108)], fill=(255, 233, 176))
    wood = (122, 90, 60)
    for x in (70, 190):
        d.rectangle([x - 5, 150, x + 5, 300], fill=wood)
    d.rectangle([60, 236, 200, 300], fill=(74, 58, 46))
    d.rectangle([56, 230, 204, 240], fill=wood)
    for i, x in enumerate(range(50, 210, 20)):
        d.rectangle([x, 140, x + 20, 162], fill=(58, 138, 143) if i % 2 else (240, 230, 210))
    d.rectangle([48, 132, 212, 142], fill=(238, 243, 248))
    for x in range(56, 210, 20):
        d.ellipse([x - 8, 156, x + 8, 170], fill=(240, 230, 210))
    for x, y, w, h, col in ((76, 206, 30, 26, (184, 74, 92)), (118, 200, 36, 32, (58, 138, 143)),
                            (164, 210, 26, 22, (240, 230, 210)), (20, 266, 40, 34, (184, 74, 92)),
                            (300, 276, 30, 26, (58, 138, 143))):
        d.rectangle([x, y, x + w, y + h], fill=col)
        d.rectangle([x + w // 2 - 3, y, x + w // 2 + 3, y + h], fill=(232, 194, 90))
        d.rectangle([x, y + h // 2 - 3, x + w, y + h // 2 + 3], fill=(232, 194, 90))
    for k in range(9):
        x = 30 + k * 36
        y = 60 + int(abs(k - 4) ** 2 * 1.6)
        y2 = 60 + int(abs(k - 3) ** 2 * 1.6)
        d.line([(x, y), (x + 36, y2)], fill=(42, 36, 32), width=2)
        col = ((255, 210, 122), (255, 176, 136), (255, 233, 176))[k % 3]
        d.ellipse([x - 10, y + 2, x + 10, y + 22], fill=lighten(col, 0.3))
        d.ellipse([x - 5, y + 6, x + 5, y + 18], fill=col)
    d.rectangle([326, 180, 334, 300], fill=(58, 47, 42))
    d.rectangle([316, 160, 344, 186], fill=(255, 226, 168))
    d.polygon([(310, 160), (350, 160), (330, 146)], fill=(58, 47, 42))

def g_lighthouse(d, c):
    # Lighthouse Point, Rumble & Rain: a red-and-white lighthouse on a
    # grassy point, its beam sweeping out over a dark, stormy sea, gulls
    # hanging in the wind, a buoy rocking in the swell.
    cloud = (128, 142, 160)
    for x, y, w, h in ((-30, 18, 190, 62), (110, 2, 200, 56), (250, 30, 150, 50)):
        d.ellipse([x, y, x + w, y + h], fill=cloud)
    # The beam first, so the tower stands in front of it.
    d.polygon([(128, 92), (348, 30), (348, 138)], fill=(226, 224, 184))
    d.polygon([(128, 92), (348, 62), (348, 112)], fill=(250, 244, 204))
    # The sea, to the right of the point and in front of it.
    sea = (30, 88, 104)
    d.polygon([(196, 206), (348, 206), (348, 348), (150, 348), (186, 300), (214, 262), (206, 228)], fill=sea)
    d.rectangle([196, 200, 348, 208], fill=darken(sea, 0.18))
    foam = (223, 232, 230)
    for x, y, w in ((238, 232, 70), (270, 268, 64), (214, 306, 80), (288, 318, 50), (300, 222, 40)):
        d.arc([x, y, x + w, y + 22], 190, 350, fill=foam, width=5)
    # Rocks along the edge of the point, foam at their feet.
    rock = (92, 98, 106)
    for x, y, r in ((204, 222, 13), (216, 252, 15), (198, 288, 17), (172, 326, 19), (228, 280, 9)):
        d.ellipse([x - r - 5, y - 2, x + r + 9, y + r * 0.8 + 4], fill=foam)
        d.ellipse([x - r, y - r * 0.8, x + r, y + r * 0.7], fill=rock)
        d.ellipse([x - r * 0.6, y - r * 0.8, x + r * 0.5, y - r * 0.2], fill=lighten(rock, 0.25))
    # The tower: four bands, tapering, a gallery, the lantern and its cap.
    brick = (154, 74, 58)
    white = (241, 242, 238)
    navy = (44, 62, 92)
    top, base = 122, 296
    half_top, half_base = 26, 44
    cx = 128
    bands = 5
    for k in range(bands):
        y0 = top + (base - top) * k / bands
        y1 = top + (base - top) * (k + 1) / bands
        h0 = half_top + (half_base - half_top) * k / bands
        h1 = half_top + (half_base - half_top) * (k + 1) / bands
        d.polygon([(cx - h0, y0), (cx + h0, y0), (cx + h1, y1), (cx - h1, y1)], fill=white if k % 2 else brick)
    # The shaded side, away from the beam: each band a step darker there.
    for k in range(bands):
        y0 = top + (base - top) * k / bands
        y1 = top + (base - top) * (k + 1) / bands
        h0 = half_top + (half_base - half_top) * k / bands
        h1 = half_top + (half_base - half_top) * (k + 1) / bands
        d.polygon([(cx - h0, y0), (cx - h0 + 10, y0), (cx - h1 + 12, y1), (cx - h1, y1)],
                  fill=darken(white if k % 2 else brick, 0.22))
    d.rectangle([cx - 12, 262, cx + 12, 296], fill=navy)
    d.ellipse([cx - 12, 250, cx + 12, 274], fill=navy)
    d.rectangle([cx - 6, 196, cx + 6, 214], fill=navy)
    d.rectangle([cx - 36, 112, cx + 36, 124], fill=navy)
    d.rectangle([cx - 20, 82, cx + 20, 112], fill=(255, 240, 176))
    for x in (cx - 20, cx - 2, cx + 16):
        d.rectangle([x, 82, x + 4, 112], fill=navy)
    d.polygon([(cx - 26, 84), (cx + 26, 84), (cx, 52)], fill=navy)
    d.ellipse([cx - 5, 42, cx + 5, 54], fill=navy)
    # Sea grass on the point, a buoy out in the swell, gulls.
    tufts(d, ((40, 300, 24), (70, 326, 20), (20, 334, 18), (176, 262, 16)), (184, 186, 128))
    d.polygon([(306, 262), (322, 262), (317, 236), (311, 236)], fill=brick)
    d.rectangle([309, 246, 319, 252], fill=white)
    d.ellipse([300, 258, 328, 270], fill=foam)
    d.rectangle([312, 226, 316, 238], fill=navy)
    birds(d, ((236, 150, 1.0), (296, 176, 0.8), (40, 150, 0.8)), (244, 246, 246))


def butterfly(d, cx, cy, s, wing, edge, tilt=0.0):
    """A butterfly seen flat: four wings with a dark edge, a body, two feelers."""
    ca, sa = math.cos(tilt), math.sin(tilt)

    def at(x, y):
        return (cx + (x * ca - y * sa) * s, cy + (x * sa + y * ca) * s)

    # A forewing swept back to a point and a rounder hindwing under it:
    # the outline of each, and the coloured panel let into it.
    fore = ((2, -3), (9, -24), (27, -33), (37, -25), (35, -10), (22, 1), (4, 2))
    hind = ((3, 3), (22, 3), (31, 13), (27, 27), (15, 31), (6, 22))

    def panel(shape, side, shrink, col):
        mx = sum(p[0] for p in shape) / len(shape)
        my = sum(p[1] for p in shape) / len(shape)
        d.polygon([at(side * (mx + (x - mx) * shrink), my + (y - my) * shrink) for x, y in shape], fill=col)

    for side in (-1, 1):
        panel(fore, side, 1.0, edge)
        panel(hind, side, 1.0, edge)
        panel(fore, side, 0.66, wing)
        panel(hind, side, 0.6, lighten(wing, 0.2))
        d.line([at(side * 1, -14), at(side * 9, -34)], fill=edge, width=max(2, int(2 * s)))
    d.line([at(0, -14), at(0, 24)], fill=edge, width=max(4, int(6 * s)))


def g_butterflyhouse(d, c):
    # Butterfly House, Wind & Wings: a Victorian glasshouse of white iron
    # and glass with a dome in the middle, a palm showing through it, a
    # bed of flowers along its front, and three big butterflies.
    glass = (168, 212, 206)
    pale = (196, 230, 226)
    iron = (250, 251, 248)
    stone = (221, 214, 196)
    leaf = (79, 154, 74)
    # The two wings, their lean-to roofs rising toward the middle.
    for x0, x1 in ((30, 110), (238, 318)):
        d.rectangle([x0, 214, x1, 290], fill=glass)
        inner = x1 if x0 < 100 else x0
        outer = x0 if x0 < 100 else x1
        d.polygon([(outer, 214), (inner, 176), (inner, 214)], fill=pale)
    # The middle: tall walls and the dome over them.
    d.rectangle([110, 150, 238, 290], fill=glass)
    d.pieslice([110, 74, 238, 226], 180, 360, fill=pale)
    # The palm inside, behind the glazing bars.
    d.rectangle([170, 176, 178, 262], fill=(122, 90, 60))
    for dx, dy in ((-44, 4), (-34, -26), (-8, -40), (22, -34), (42, -6), (30, 20), (-30, 22)):
        d.polygon([(174, 176), (174 + dx * 0.5 - dy * 0.14, 176 + dy * 0.5 + dx * 0.14), (174 + dx, 176 + dy),
                   (174 + dx * 0.5 + dy * 0.14, 176 + dy * 0.5 - dx * 0.14)], fill=leaf if dx < 20 else lighten(leaf, 0.2))
    for x, y, col in ((66, 250, (232, 138, 168)), (282, 246, (185, 160, 224)), (54, 268, leaf), (294, 266, leaf)):
        d.ellipse([x - 16, y - 14, x + 16, y + 14], fill=col)
    # White iron: the dome's ribs and ring, the eaves, the bars.
    for w in (64, 40, 14):
        d.arc([174 - w, 74, 174 + w, 226], 180, 360, fill=iron, width=5)
    d.arc([110, 74, 238, 226], 180, 360, fill=iron, width=7)
    d.line([(110, 150), (238, 150)], fill=iron, width=8)
    d.line([(110, 214), (238, 214)], fill=iron, width=5)
    for x in (110, 142, 206, 238):
        d.line([(x, 150), (x, 290)], fill=iron, width=7 if x in (110, 238) else 5)
    for x0, x1 in ((30, 110), (238, 318)):
        inner = x1 if x0 < 100 else x0
        outer = x0 if x0 < 100 else x1
        d.line([(outer, 214), (inner, 176)], fill=iron, width=7)
        d.line([(x0, 214), (x1, 214)], fill=iron, width=6)
        for x in range(x0, x1 + 1, 20):
            d.line([(x, 214), (x, 290)], fill=iron, width=7 if x in (30, 318) else 4)
    # The finial on the dome, the door, the stone the house stands on.
    d.line([(174, 46), (174, 76)], fill=iron, width=6)
    d.ellipse([165, 36, 183, 54], fill=iron)
    d.rectangle([156, 230, 192, 290], fill=(116, 172, 170))
    d.pieslice([156, 212, 192, 248], 180, 360, fill=(116, 172, 170))
    d.arc([156, 212, 192, 248], 180, 360, fill=iron, width=5)
    d.line([(174, 214), (174, 290)], fill=iron, width=4)
    d.rectangle([22, 286, 326, 300], fill=stone)
    # A bed along the front: clay edging, soil, flowers in a row.
    d.rectangle([40, 304, 308, 332], fill=(90, 67, 52))
    d.rectangle([36, 326, 312, 338], fill=(184, 98, 60))
    for i, x in enumerate(range(54, 300, 22)):
        col = ((232, 138, 168), (255, 246, 234), (185, 160, 224), (243, 217, 138), (242, 154, 122))[i % 5]
        d.ellipse([x - 13, 296 + (i % 3) * 3, x + 13, 322 + (i % 3) * 3], fill=leaf if i % 4 == 3 else col)
        if i % 4 != 3:
            d.ellipse([x - 4, 305 + (i % 3) * 3, x + 4, 313 + (i % 3) * 3], fill=(238, 195, 90))
    # The butterflies: one big one, two smaller.
    butterfly(d, 74, 112, 1.9, (242, 149, 46), (42, 34, 40), -0.35)
    butterfly(d, 290, 96, 1.3, (72, 168, 240), (31, 42, 58), 0.4)
    butterfly(d, 296, 172, 0.9, (240, 138, 184), (90, 42, 72), -0.2)


def g_rainforest(d, c):
    # Rainforest Falls, Rumble & Rain: a waterfall coming down a mossy
    # rock face in two leaps into a pool, big leaves in front, a frog on
    # a lily pad, and rain.
    rock = (98, 108, 96)
    rock_dark = (70, 82, 74)
    moss = (134, 169, 79)
    leaf = (63, 138, 74)
    leaf_dark = (44, 108, 62)
    water = (232, 246, 244)
    water_shade = (176, 220, 222)
    pool = (79, 166, 160)
    # The forest behind the rock: three soft crowns.
    for x, y, w, h, col in ((-30, 96, 150, 120, leaf_dark), (236, 84, 150, 130, leaf_dark), (96, 40, 160, 90, leaf)):
        d.ellipse([x, y, x + w, y + h], fill=col)
    # The rock face, with a shoulder half way down where the water lands.
    d.polygon([(74, 300), (86, 150), (112, 92), (150, 70), (214, 66), (248, 96), (262, 168), (282, 300)], fill=rock)
    d.polygon([(74, 300), (86, 150), (112, 92), (128, 96), (118, 170), (122, 300)], fill=rock_dark)
    d.polygon([(236, 300), (232, 180), (248, 96), (262, 168), (282, 300)], fill=lighten(rock, 0.14))
    # Moss along the top, and a ledge of it on the shoulder.
    d.ellipse([104, 56, 170, 92], fill=moss)
    d.ellipse([200, 54, 256, 92], fill=lighten(moss, 0.12))
    d.ellipse([84, 150, 132, 176], fill=moss)
    # The water: a narrow leap from the lip, then a wider one off the shoulder.
    d.polygon([(164, 64), (206, 64), (212, 168), (152, 168)], fill=water)
    d.polygon([(142, 166), (222, 166), (236, 280), (126, 280)], fill=water)
    for x0, x1, y0, y1 in ((172, 170, 70, 160), (190, 192, 76, 164), (156, 148, 176, 270), (180, 178, 170, 276), (206, 214, 176, 268)):
        d.line([(x0, y0), (x1, y1)], fill=water_shade, width=7)
    d.ellipse([134, 152, 230, 182], fill=(250, 254, 252))
    # The pool, the white water at the foot of the falls, rings on it.
    d.ellipse([40, 262, 316, 352], fill=pool)
    d.ellipse([52, 268, 304, 330], fill=lighten(pool, 0.16))
    d.ellipse([112, 258, 250, 304], fill=(250, 254, 252))
    d.ellipse([96, 276, 150, 302], fill=(238, 248, 246))
    d.ellipse([216, 274, 268, 300], fill=(238, 248, 246))
    for x, y, w in ((70, 300, 44), (254, 306, 40)):
        d.arc([x, y, x + w, y + 16], 0, 360, fill=(214, 240, 236), width=3)
    # A lily pad with a tree frog on it: lime, with two red eyes.
    d.pieslice([196, 304, 276, 344], 205, 525, fill=(72, 140, 70))
    d.pieslice([200, 306, 272, 340], 205, 525, fill=(104, 168, 82))
    d.ellipse([216, 300, 258, 330], fill=(150, 206, 66))
    for x in (224, 250):
        d.ellipse([x - 9, 292, x + 9, 310], fill=(150, 206, 66))
        d.ellipse([x - 5, 295, x + 5, 305], fill=(226, 84, 44))

    # Big leaves in front, one in each bottom corner, each a blade drawn
    # out to a point with a pale rib and side veins.
    def blade(x0, y0, turn, length, width, col):
        ca, sa = math.cos(turn), math.sin(turn)

        def at(along, across):
            return (x0 + along * ca - across * sa, y0 + along * sa + across * ca)

        left, right = [], []
        for k in range(0, 13):
            t = k / 12
            half = width / 2 * math.sin(math.pi * t ** 0.6) ** 0.8
            left.append(at(t * length, -half))
            right.append(at(t * length, half))
        d.polygon(left + right[::-1], fill=col)
        d.polygon([at(0, 0)] + right + [at(length, 0)], fill=darken(col, 0.2))
        for t in (0.3, 0.48, 0.66):
            half = width / 2 * math.sin(math.pi * t ** 0.6) ** 0.8 * 0.86
            for side in (-1, 1):
                d.line([at(t * length - 10, 0), at(t * length + 14, side * half)], fill=(150, 200, 120), width=3)
        d.line([at(0, 0), at(length, 0)], fill=(186, 222, 146), width=5)

    blade(-10, 352, -0.82, 150, 92, leaf)
    blade(8, 356, -0.28, 96, 58, lighten(leaf, 0.14))
    blade(358, 352, -2.36, 140, 88, leaf_dark)
    blade(346, 358, -2.9, 84, 52, leaf)
    # Rain.
    for x, y in ((40, 30), (92, 14), (290, 22), (318, 70), (26, 112), (300, 150), (58, 190), (330, 200)):
        d.line([(x, y), (x - 8, y + 30)], fill=(214, 236, 226), width=4)


def g_pandagrove(d, c):
    # Panda Grove, Bamboo & Blossom: a panda sitting in the bamboo with a
    # stalk in its paws, mist lying along the ground behind it.
    cane = (126, 168, 84)
    cane_dark = (92, 138, 66)
    leaf = (98, 152, 74)
    black = (44, 42, 46)
    white = (248, 246, 238)
    shade = (220, 220, 208)
    # Bamboo behind, no two canes the same: lean, thickness, where the joints fall.
    for x, top, w, lean, step in ((34, 6, 15, 7, 58), (76, -10, 10, -5, 47), (262, -6, 12, 6, 52), (306, 10, 16, -8, 61), (328, 40, 9, 3, 44)):
        d.line([(x, 318), (x + lean, top)], fill=cane, width=w)
        d.line([(x - w * 0.3, 318), (x + lean - w * 0.3, top)], fill=cane_dark, width=max(2, w // 4))
        for y in range(300, max(top, 0), -step):
            jx = x + lean * (318 - y) / (318 - top)
            d.line([(jx - w * 0.75, y), (jx + w * 0.75, y)], fill=cane_dark, width=4)
    for x, y, flip in ((44, 64, 1), (86, 122, -1), (300, 92, -1), (266, 46, 1), (312, 168, 1)):
        for k, (dx, dy) in enumerate(((46, -14), (40, 10), (24, -30))):
            tip = (x + flip * dx, y + dy)
            d.polygon([(x, y), (x + flip * dx * 0.5, y + dy * 0.5 - 7), tip, (x + flip * dx * 0.5, y + dy * 0.5 + 7)],
                      fill=leaf if k else cane_dark)
    # Mist along the ground: a shade paler than the sky, not white (white bands read as snow).
    mist = lighten(c['sky'], 0.28)
    for x, y, w, h in ((-40, 186, 190, 30), (210, 178, 200, 34), (96, 198, 150, 22)):
        d.ellipse([x, y, x + w, y + h], fill=mist)
    # The panda: back legs out in front, round body, round head.
    d.ellipse([92, 176, 256, 326], fill=white)
    d.ellipse([110, 250, 238, 330], fill=shade)
    d.ellipse([92, 176, 256, 252], fill=black)
    d.ellipse([112, 196, 236, 300], fill=white)
    for x in (82, 204):
        d.ellipse([x, 262, x + 62, 334], fill=black)
        d.ellipse([x + 16, 284, x + 46, 318], fill=(112, 104, 104))
    # The stalk it is eating, across its chest, a leaf still on the end.
    d.line([(112, 286), (262, 150)], fill=cane, width=15)
    for t in (0.3, 0.62):
        jx, jy = 112 + 150 * t, 286 - 136 * t
        d.line([(jx - 8, jy - 9), (jx + 8, jy + 9)], fill=cane_dark, width=4)
    d.polygon([(258, 152), (296, 118), (312, 126), (280, 160)], fill=leaf)
    d.polygon([(256, 150), (270, 104), (284, 108), (272, 152)], fill=cane_dark)
    # Arms over the stalk.
    d.ellipse([92, 214, 150, 290], fill=black)
    d.ellipse([186, 190, 250, 252], fill=black)
    # Head, ears, eye patches, nose.
    for x in (104, 204):
        d.ellipse([x, 52, x + 44, 96], fill=black)
    d.ellipse([106, 64, 242, 190], fill=white)
    d.polygon([(136, 112), (160, 106), (166, 134), (150, 152), (130, 140)], fill=black)
    d.polygon([(212, 112), (188, 106), (182, 134), (198, 152), (218, 140)], fill=black)
    for x in (150, 198):
        d.ellipse([x - 6, 120, x + 6, 132], fill=white)
        d.ellipse([x - 3, 123, x + 3, 129], fill=black)
    d.ellipse([163, 148, 185, 162], fill=black)
    d.line([(174, 160), (174, 170)], fill=black, width=3)
    d.arc([160, 160, 174, 178], 0, 140, fill=black, width=3)
    d.arc([174, 160, 188, 178], 40, 180, fill=black, width=3)
    tufts(d, ((40, 332, 20), (300, 330, 22)), cane_dark)

def g_lotuspond(d, c):
    # Lotus Pond, Bamboo & Blossom: a peach dusk over a pond, a big pink
    # lotus on its pads, a red paper lantern glowing on a post, a koi
    # under the water and the red rail of the deck along the bottom.
    pad = (92, 150, 80)
    pad_dark = (66, 118, 66)
    pink = (246, 170, 196)
    pink_dark = (222, 124, 160)
    pale = (252, 220, 230)
    red = (150, 52, 48)
    gold = (226, 182, 86)
    # The low sun, half under the far water, and a streak of it on the pond.
    d.ellipse([112, 120, 236, 244], fill=(255, 196, 148))
    d.rectangle([0, 200, S, S], fill=c['meadow'])
    d.ellipse([-70, 180, 170, 260], fill=c['hill'])
    d.ellipse([180, 186, 420, 262], fill=c['hill'])
    for x, w, y in ((120, 110, 214), (136, 78, 224), (150, 48, 234)):
        d.rectangle([x, y, x + w, y + 5], fill=(236, 196, 164))
    # Pads, flat on the water, each with its notch.
    for x, y, w, h, a0 in ((20, 236, 96, 36, 20), (206, 224, 84, 30, 200), (250, 270, 80, 30, 330), (120, 282, 100, 34, 140)):
        d.ellipse([x, y, x + w, y + h], fill=pad)
        d.pieslice([x, y, x + w, y + h], a0, a0 + 24, fill=c['meadow'])
        d.arc([x + 3, y + 3, x + w - 3, y + h - 3], 190, 350, fill=pad_dark, width=3)
    # A koi, white with orange, seen from above.
    d.polygon([(232, 276), (214, 286), (220, 268)], fill=(244, 244, 236))
    d.ellipse([232, 264, 296, 288], fill=(248, 244, 234))
    d.ellipse([248, 266, 276, 284], fill=(240, 106, 50))
    d.ellipse([278, 268, 296, 284], fill=(240, 106, 50))
    # The big lotus: two rounds of petals round a gold heart, on a stem.
    cx, cy = 124, 190
    d.line([(cx, cy + 20), (cx - 12, 286)], fill=pad_dark, width=9)
    for k in range(9):
        a = math.radians(k * 40 + 10)
        x, y = cx + math.cos(a) * 54, cy + math.sin(a) * 30
        d.ellipse([x - 28, y - 22, x + 28, y + 22], fill=pink_dark)
    for k in range(7):
        a = math.radians(k * 51 + 25)
        x, y = cx + math.cos(a) * 36, cy + math.sin(a) * 20
        d.ellipse([x - 25, y - 20, x + 25, y + 20], fill=pink)
    for k in range(5):
        a = math.radians(k * 72 + 40)
        x, y = cx + math.cos(a) * 17, cy + math.sin(a) * 10
        d.ellipse([x - 17, y - 15, x + 17, y + 15], fill=pale)
    d.ellipse([cx - 14, cy - 10, cx + 14, cy + 10], fill=(244, 200, 84))
    # A bud beside it.
    d.line([(190, 240), (186, 286)], fill=pad_dark, width=6)
    d.polygon([(190, 196), (176, 222), (190, 244), (204, 222)], fill=pink)
    d.polygon([(190, 196), (190, 244), (204, 222)], fill=pink_dark)
    # The lantern: a post out of the water, a round red lantern hung from an arm, a gold cap and a tassel.
    d.rectangle([286, 96, 294, 262], fill=(96, 58, 44))
    d.line([(290, 104), (252, 104)], fill=(96, 58, 44), width=7)
    d.line([(254, 104), (254, 118)], fill=gold, width=3)
    d.rectangle([240, 116, 268, 124], fill=gold)
    d.ellipse([232, 122, 276, 178], fill=(242, 104, 60))
    d.ellipse([240, 128, 258, 150], fill=(255, 168, 108))
    d.rectangle([240, 176, 268, 184], fill=gold)
    d.line([(254, 184), (254, 206)], fill=gold, width=4)
    d.ellipse([248, 204, 260, 218], fill=gold)
    # The deck along the bottom: boards, and the red rail on gold-capped posts.
    d.rectangle([0, 322, 348, 348], fill=(190, 154, 118))
    for x in range(14, 348, 58):
        d.line([(x, 322), (x, 348)], fill=(150, 116, 86), width=3)
    d.rectangle([0, 306, 348, 322], fill=red)
    d.rectangle([0, 306, 348, 311], fill=(186, 84, 72))
    for x in (30, 130, 232, 322):
        d.rectangle([x - 9, 280, x + 9, 322], fill=red)
        d.ellipse([x - 12, 264, x + 12, 286], fill=gold)
        d.polygon([(x - 7, 270), (x, 244), (x + 7, 270)], fill=gold)


def g_joust(d, c):
    # The Jousting Field, Shield & Scale: a striped tournament tent with a
    # pennant flying, the painted tilt fence across the front of it, and a
    # knight's shield leaning on the fence with two lances crossed behind.
    navy = (38, 52, 95)
    navy_dark = (27, 37, 70)
    cream = (240, 231, 208)
    cream_dark = (214, 202, 172)
    gold = (206, 166, 62)
    wood = (124, 92, 58)
    # A second, smaller tent behind on the right.
    d.polygon([(250, 150), (296, 96), (342, 150)], fill=cream_dark)
    d.polygon([(250, 150), (342, 150), (336, 232), (256, 232)], fill=cream)
    for x0, x1 in ((266, 282), (298, 314)):
        d.polygon([(x0, 150), (x1, 150), (x1, 232), (x0, 232)], fill=navy)
    d.line([(296, 96), (296, 66)], fill=wood, width=5)
    d.polygon([(296, 64), (330, 74), (296, 86)], fill=gold)
    # The big tent: a cone roof in six stripes over a round wall in stripes, a gold scalloped edge between.
    cx, top, eave, foot = 150, 52, 150, 262
    half = 122
    for k in range(6):
        x0 = cx - half + k * (2 * half / 6)
        x1 = x0 + 2 * half / 6
        d.polygon([(cx, top), (x0, eave), (x1, eave)], fill=navy if k % 2 == 0 else cream)
    wall = 104
    for k in range(6):
        x0 = cx - wall + k * (2 * wall / 6)
        x1 = x0 + 2 * wall / 6
        d.rectangle([x0, eave, x1, foot], fill=cream if k % 2 == 0 else navy)
    d.polygon([(cx - 26, foot), (cx - 20, 186), (cx, 172), (cx + 20, 186), (cx + 26, foot)], fill=navy_dark)
    for k in range(8):
        x0 = cx - half + k * (2 * half / 8)
        d.pieslice([x0, eave - 16, x0 + 2 * half / 8, eave + 18], 0, 180, fill=gold)
    d.rectangle([cx - half, eave - 6, cx + half, eave + 2], fill=gold)
    # The pole and its pennant, flying to the right.
    d.line([(cx, top + 4), (cx, 8)], fill=wood, width=7)
    d.polygon([(cx + 2, 8), (cx + 78, 24), (cx + 44, 34), (cx + 70, 50), (cx + 2, 46)], fill=navy)
    d.ellipse([cx - 9, 0, cx + 9, 16], fill=gold)
    # The tilt fence across the front: posts, a rail, boards painted cream and navy by turns.
    d.rectangle([0, 258, 348, 274], fill=wood)
    for k in range(7):
        x0 = -10 + k * 54
        d.rectangle([x0, 276, x0 + 50, 318], fill=cream if k % 2 == 0 else navy)
        d.rectangle([x0, 310, x0 + 50, 318], fill=cream_dark if k % 2 == 0 else navy_dark)
        d.rectangle([x0 + 46, 246, x0 + 58, 326], fill=wood)
        d.ellipse([x0 + 43, 236, x0 + 61, 254], fill=gold)
    # Two lances crossed, and the shield over them.
    d.line([(214, 318), (330, 150)], fill=(178, 134, 84), width=11)
    d.line([(322, 318), (206, 150)], fill=(178, 134, 84), width=11)
    for (x0, y0, x1, y1) in ((237, 285, 260, 252), (299, 285, 276, 252)):
        d.line([(x0, y0), (x1, y1)], fill=navy, width=10)
    d.polygon([(330, 150), (338, 128), (322, 144)], fill=gold)
    d.polygon([(206, 150), (198, 128), (214, 144)], fill=gold)
    sx, sy = 268, 262
    d.polygon([(sx - 44, sy - 46), (sx + 44, sy - 46), (sx + 44, sy + 4), (sx, sy + 62), (sx - 44, sy + 4)], fill=gold)
    d.polygon([(sx - 36, sy - 38), (sx, sy - 38), (sx, sy + 8), (sx - 36, sy + 8)], fill=navy)
    d.polygon([(sx, sy - 38), (sx + 36, sy - 38), (sx + 36, sy + 8), (sx, sy + 8)], fill=cream)
    d.polygon([(sx - 36, sy + 8), (sx, sy + 8), (sx, sy + 50)], fill=cream)
    d.polygon([(sx, sy + 8), (sx + 36, sy + 8), (sx, sy + 50)], fill=navy)
    tufts(d, ((30, 334, 18), (130, 336, 16)), (86, 140, 66))


def g_dragonpeak(d, c):
    # Dragon's Peak, Shield & Scale: a big friendly green dragon asleep
    # on its heap of gold on a mountain ledge at sunset, curled up with
    # its chin on the coins and its tail round in front, a smoke ring
    # rising from its nose, and a crystal standing behind.
    green = (104, 172, 84)
    green_dark = (74, 138, 70)
    green_light = (146, 204, 110)
    belly = (238, 224, 150)
    spike = (244, 190, 96)
    gold = (232, 184, 62)
    gold_dark = (196, 146, 44)
    gold_light = (255, 226, 130)
    quartz = (206, 234, 242)
    quartz_dark = (150, 196, 214)
    ink = (52, 60, 52)
    # The low sun.
    d.ellipse([28, 30, 112, 114], fill=(255, 232, 170))
    # Crystals behind, right.
    for pts, col in (
        ([(268, 214), (282, 120), (300, 108), (312, 126), (318, 214)], quartz),
        ([(268, 214), (282, 120), (300, 108), (296, 214)], quartz_dark),
        ([(312, 216), (322, 158), (334, 150), (342, 164), (344, 216)], quartz),
        ([(240, 214), (246, 166), (258, 158), (268, 172), (270, 214)], quartz_dark),
    ):
        d.polygon(pts, fill=col)
    # The hoard: one wide heap, lit along the top.
    d.ellipse([10, 232, 338, 400], fill=gold_dark)
    d.ellipse([18, 226, 330, 380], fill=gold)
    # The body: a round back, the belly showing along the bottom.
    d.ellipse([84, 104, 300, 290], fill=green)
    d.chord([84, 104, 300, 290], 20, 160, fill=green_dark)
    d.ellipse([120, 214, 270, 296], fill=belly)
    for y in (236, 254, 272):
        d.arc([124, y - 30, 266, y + 10], 25, 155, fill=(214, 196, 120), width=4)
    # Plates down the back, from the neck over the top to the tail.
    for k in range(7):
        a = math.radians(206 + k * 21)
        cx = 192 + math.cos(a) * 108
        cy = 197 + math.sin(a) * 93
        ox, oy = math.cos(a), math.sin(a)
        px, py = -oy, ox
        d.polygon([(cx - px * 17, cy - py * 17), (cx + ox * 30, cy + oy * 30), (cx + px * 17, cy + py * 17)], fill=spike)
    d.pieslice([90, 110, 294, 284], 180, 360, fill=green)
    d.ellipse([112, 128, 200, 176], fill=green_light)
    for x, y, r in ((236, 150, 9), (262, 190, 7), (150, 196, 8)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=green_dark)
    # The folded wing on its side.
    d.polygon([(168, 150), (268, 136), (282, 214), (228, 196), (204, 222), (184, 192)], fill=green_dark)
    for x1, y1 in ((268, 136), (282, 214), (204, 222)):
        d.line([(168, 150), (x1, y1)], fill=green_light, width=5)
    # The tail, round in front of the heap to a soft spade tip.
    d.arc([150, 220, 330, 340], 320, 130, fill=green, width=30)
    d.polygon([(196, 318), (150, 300), (158, 346)], fill=spike)
    d.ellipse([186, 312, 218, 344], fill=green)
    # The head, chin on the gold: a round skull and a broad soft snout.
    d.ellipse([24, 196, 134, 296], fill=green)
    d.ellipse([8, 236, 104, 312], fill=green_light)
    # Horns and an ear fin.
    d.polygon([(92, 206), (104, 160), (116, 208)], fill=belly)
    d.polygon([(118, 216), (146, 186), (136, 232)], fill=belly)
    # A closed eye, a nostril, a smile.
    d.arc([60, 220, 108, 262], 15, 165, fill=ink, width=7)
    d.ellipse([22, 252, 36, 264], fill=green_dark)
    d.ellipse([46, 246, 60, 258], fill=green_dark)
    d.arc([20, 258, 92, 302], 30, 120, fill=ink, width=5)
    d.ellipse([92, 262, 116, 280], fill=(240, 160, 140))
    # A paw on the coins.
    d.ellipse([96, 286, 156, 320], fill=green)
    for x in (104, 122, 140):
        d.ellipse([x - 7, 304, x + 7, 320], fill=belly)
    # Smoke rings from its nose.
    d.ellipse([10, 196, 46, 226], outline=(255, 255, 255), width=6)
    d.ellipse([2, 140, 54, 182], outline=(250, 244, 236), width=7)
    # Coins standing in the heap, and their glint.
    for x, y, r in ((44, 326, 15), (250, 300, 16), (296, 322, 14), (86, 340, 12), (226, 336, 13), (300, 268, 11)):
        d.ellipse([x - r, y - r * 0.62, x + r, y + r * 0.62], fill=gold_light)
        d.ellipse([x - r * 0.55, y - r * 0.3, x + r * 0.55, y + r * 0.3], fill=gold)
    sparkles(d, [(270, 282, 5), (60, 310, 4), (318, 300, 4)], (255, 252, 230))


def g_kitehill(d, c):
    # Kite Hill, Wind & Wings: one big diamond kite up in the wind, four
    # panels in coral, teal and cream with dark spars, its tail of bows
    # streaming away below it and the string going down to the hill; a
    # little white windmill on the hilltop and daisies in the grass.
    coral = (236, 132, 110)
    coral_dark = (206, 104, 86)
    teal = (72, 176, 168)
    cream = (250, 240, 214)
    spar = (70, 62, 78)
    white = (246, 242, 232)
    shade = (214, 208, 196)
    roof = (168, 96, 74)
    grass = (98, 164, 76)
    # A round hilltop in the board's own grass colours, in front of the scene's hills.
    d.ellipse([-70, 214, 418, 520], fill=grass)
    d.ellipse([-30, 232, 250, 480], fill=(122, 186, 94))
    # The windmill, small, on the right of the hilltop: a tapering white tower, a russet cap, four sails.
    mx, my = 276, 250
    d.polygon([(mx - 30, 312), (mx + 30, 312), (mx + 19, my), (mx - 19, my)], fill=white)
    d.polygon([(mx + 6, 312), (mx + 30, 312), (mx + 19, my), (mx + 4, my)], fill=shade)
    d.pieslice([mx - 24, my - 26, mx + 24, my + 22], 180, 360, fill=roof)
    d.rectangle([mx - 8, 284, mx + 8, 312], fill=(120, 88, 60))
    for (ax, ay) in ((-50, -34), (34, -50), (50, 34), (-34, 50)):
        d.line([(mx, my - 4), (mx + ax, my - 4 + ay)], fill=spar, width=5)
        px, py = -ay * 0.26, ax * 0.26
        d.polygon([(mx + ax * 0.3, my - 4 + ay * 0.3), (mx + ax, my - 4 + ay),
                   (mx + ax + px, my - 4 + ay + py), (mx + ax * 0.3 + px, my - 4 + ay * 0.3 + py)], fill=cream)
    d.ellipse([mx - 7, my - 11, mx + 7, my + 3], fill=spar)
    # The string, from the hill up to the kite.
    d.line([(96, 300), (118, 236), (150, 170)], fill=(250, 250, 244), width=3)
    # The kite: a diamond, top, right, bottom, left; its cross is a third of the way down.
    top, right, bottom, left, mid = (160, 14), (250, 96), (148, 216), (62, 92), (156, 94)
    d.polygon([top, right, mid], fill=coral)
    d.polygon([top, mid, left], fill=cream)
    d.polygon([left, mid, bottom], fill=teal)
    d.polygon([mid, right, bottom], fill=coral_dark)
    d.line([top, bottom], fill=spar, width=6)
    d.line([left, right], fill=spar, width=6)
    d.line([top, right, bottom, left, top], fill=spar, width=5)
    # The tail: a line curling away to the left with three bows on it.
    tail = [(148, 216), (128, 244), (96, 250), (72, 232), (44, 236), (22, 262)]
    d.line(tail, fill=spar, width=4)
    for (bx, by), col in zip(((126, 245), (78, 235), (30, 254)), (coral, teal, cream)):
        d.polygon([(bx, by), (bx - 17, by - 13), (bx - 17, by + 13)], fill=col)
        d.polygon([(bx, by), (bx + 17, by - 13), (bx + 17, by + 13)], fill=col)
    # Daisies in the grass along the front.
    for (fx, fy) in ((40, 318), (112, 330), (188, 316), (316, 332)):
        for k in range(6):
            a = k * math.pi / 3
            d.ellipse([fx + math.cos(a) * 9 - 6, fy + math.sin(a) * 9 - 6, fx + math.cos(a) * 9 + 6, fy + math.sin(a) * 9 + 6], fill=white)
        d.ellipse([fx - 5, fy - 5, fx + 5, fy + 5], fill=(236, 200, 80))


def g_bigtop(d, c):
    # The Big Top, Big Top & Boardwalk: the big top itself, a round
    # circus tent in cream and raspberry stripes with a scalloped gold
    # edge, its door curtains tied back on a lit ring inside, a gold
    # pennant on the pole and a string of bulbs either side; two
    # spotlight beams cross in the dark behind it.
    cream = (244, 234, 210)
    cream_dark = (222, 208, 180)
    rasp = (176, 44, 112)
    rasp_dark = (146, 30, 92)
    gold = (232, 190, 84)
    navy = (34, 48, 90)
    # No hills inside a tent: the dark of the canvas goes right down to the floor.
    for y in range(84, 212, 4):
        t = y / 348
        d.rectangle([0, y, 348, y + 4], fill=(int(80 - 38 * t), int(70 - 40 * t), int(94 - 36 * t)))
    d.rectangle([0, 200, 348, 212], fill=(107, 52, 96))
    # Spotlight beams, behind everything.
    d.polygon([(40, 200), (-10, 0), (110, 0)], fill=(92, 66, 110))
    d.polygon([(308, 200), (238, 0), (358, 0)], fill=(92, 66, 110))
    d.polygon([(40, 200), (30, 0), (84, 0)], fill=(124, 94, 136))
    d.polygon([(308, 200), (264, 0), (318, 0)], fill=(124, 94, 136))
    sparkles(d, ((150, 22, 4), (212, 30, 3), (20, 150, 3), (330, 140, 3), (176, 8, 3)), (255, 244, 200))
    ax, ay = 174, 58
    left, right, eave, foot = 26, 322, 176, 300
    # The roof: eight stripes fanning from the pole to the eave.
    n = 8
    for i in range(n):
        x0 = left + (right - left) * i / n
        x1 = left + (right - left) * (i + 1) / n
        d.polygon([(ax, ay), (x0, eave), (x1, eave)], fill=(cream if i % 2 else rasp))
    # The wall: the same stripes, straight down, a shade deeper.
    for i in range(n):
        x0 = left + 10 + (right - left - 20) * i / n
        x1 = left + 10 + (right - left - 20) * (i + 1) / n
        d.rectangle([x0, eave, x1, foot], fill=(cream_dark if i % 2 else rasp_dark))
    # The scalloped gold edge where they meet.
    d.rectangle([left - 4, eave - 6, right + 4, eave + 8], fill=gold)
    for i in range(n * 2):
        x = left + (right - left) * (i + 0.5) / (n * 2)
        d.ellipse([x - 11, eave - 2, x + 11, eave + 22], fill=gold)
    # The doorway: lit warm inside, the sawdust ring showing, curtains tied back either side.
    d.rectangle([126, 206, 222, foot], fill=(255, 226, 150))
    d.ellipse([126, 178, 222, 236], fill=(255, 226, 150))
    d.ellipse([140, 268, 208, 306], fill=(214, 180, 116))
    d.polygon([(126, 190), (150, 190), (134, 250), (126, foot)], fill=navy)
    d.polygon([(222, 190), (198, 190), (214, 250), (222, foot)], fill=navy)
    d.polygon([(174, 232), (179, 246), (194, 246), (182, 255), (187, 270), (174, 261), (161, 270), (166, 255), (154, 246), (169, 246)], fill=rasp)
    # The pole and its pennant.
    d.rectangle([171, 18, 177, 62], fill=(120, 88, 60))
    d.polygon([(177, 18), (228, 30), (177, 44)], fill=gold)
    d.ellipse([166, 50, 182, 66], fill=gold)
    # A string of bulbs from the pole down to each side.
    for s in (-1, 1):
        for k in range(1, 6):
            x = ax + s * k * 30
            y = ay + k * 14 + (k * (5 - k)) * 3
            d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(255, 240, 184))
    # The ground in front: the carpet, with a few stars on it.
    for (sx, sy, r) in ((52, 322, 9), (300, 318, 9), (96, 336, 6), (254, 336, 6)):
        pts = []
        for k in range(10):
            a = -math.pi / 2 + k * math.pi / 5
            q = r if k % 2 == 0 else r * 0.45
            pts.append((sx + math.cos(a) * q, sy + math.sin(a) * q))
        d.polygon(pts, fill=gold)


def g_seasidefair(d, c):
    # The Seaside Fair, Big Top & Boardwalk: a Ferris wheel on a pier
    # over a turquoise sea, the carousel beside it, bunting overhead.
    import math
    cream = (246, 239, 220)
    coral = (227, 127, 118)
    teal = (47, 143, 138)
    butter = (239, 196, 92)
    white = (248, 245, 236)
    # The sea behind the pier, and a line of foam where it meets the deck.
    d.rectangle([0, 168, 348, 236], fill=(37, 168, 196))
    d.rectangle([0, 168, 348, 182], fill=(28, 127, 180))
    for x, y, w in ((14, 190, 52), (92, 204, 44), (214, 194, 56), (286, 210, 46), (150, 186, 36)):
        d.arc([x, y, x + w, y + 16], 200, 340, fill=(214, 244, 240), width=4)
    # The deck: boards across it, and the white railing along its far edge.
    deck = (200, 176, 144)
    d.rectangle([0, 236, 348, 348], fill=deck)
    for y in (262, 292, 322):
        d.line([(0, y), (348, y)], fill=darken(deck, 0.16), width=3)
    d.rectangle([0, 222, 348, 229], fill=white)
    for x in range(8, 348, 30):
        d.rectangle([x, 222, x + 6, 246], fill=white)
    d.rectangle([0, 244, 348, 250], fill=darken(deck, 0.28))
    # The wheel: two legs, a rim, spokes, eight cars, a boss.
    cx, cy, r = 138, 142, 104
    d.polygon([(cx, cy), (cx - 78, 262), (cx - 60, 262)], fill=teal)
    d.polygon([(cx, cy), (cx + 78, 262), (cx + 60, 262)], fill=teal)
    for k in range(8):
        a = k * math.pi / 4 + 0.2
        d.line([(cx, cy), (cx + math.cos(a) * r, cy + math.sin(a) * r)], fill=white, width=5)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=white, width=10)
    d.ellipse([cx - r * 0.5, cy - r * 0.5, cx + r * 0.5, cy + r * 0.5], outline=coral, width=6)
    cars = (coral, butter, teal, (242, 166, 184), cream, coral, butter, teal)
    for k in range(8):
        a = k * math.pi / 4 + 0.2
        x = cx + math.cos(a) * r
        y = cy + math.sin(a) * r
        d.polygon([(x - 20, y + 2), (x + 20, y + 2), (x, y - 12)], fill=darken(cars[k], 0.12))
        d.rounded_rectangle([x - 17, y + 2, x + 17, y + 28], radius=7, fill=cars[k])
    d.ellipse([cx - 16, cy - 16, cx + 16, cy + 16], fill=butter)
    # The carousel: a striped canopy, a drum, three horses' poles.
    bx, by = 286, 186
    d.rectangle([bx - 40, by + 34, bx + 40, by + 78], fill=cream)
    for x in (bx - 26, bx, bx + 26):
        d.line([(x, by + 34), (x, by + 78)], fill=butter, width=4)
    d.rectangle([bx - 50, by + 76, bx + 50, by + 88], fill=coral)
    for k in range(6):
        x0 = bx - 54 + k * 18
        d.polygon([(bx, by - 20), (x0, by + 34), (x0 + 18, by + 34)], fill=coral if k % 2 == 0 else cream)
    d.rectangle([bx - 54, by + 30, bx + 54, by + 40], fill=teal)
    d.ellipse([bx - 7, by - 32, bx + 7, by - 18], fill=butter)
    # Bunting across the top.
    pts = [(0, 14), (60, 38), (120, 46), (180, 44), (240, 36), (300, 22), (348, 8)]
    d.line(pts, fill=white, width=3)
    flags = (coral, cream, teal, butter, (242, 166, 184), coral, cream, teal, butter)
    for k in range(9):
        t = (k + 0.5) / 9
        x = t * 348
        y = 14 + 32 * math.sin(t * math.pi) - (6 if t > 0.5 else 0) * (t - 0.5) * 2
        d.polygon([(x - 13, y), (x + 13, y), (x, y + 26)], fill=flags[k])
    birds(d, [(34, 104, 1.5), (322, 118, 1.3)], col=(250, 250, 250))


def g_speedway(d, c):
    # The Speedway, coin shop: a chubby coral race car on the track, the
    # whole of it in the picture with its nose to the right, a kerb of
    # coral and white blocks behind it, and the chequered flag over it:
    # twelve big squares, ruled straight. No number on the car.
    coral = (226, 114, 91)
    coral_dark = (186, 82, 64)
    white = (246, 243, 234)
    ink = (38, 42, 52)
    navy = (39, 55, 94)
    tarmac = (120, 128, 140)
    # The track across the front, the kerb along its far edge, a white line along its near one.
    d.rectangle([0, 226, 348, 348], fill=tarmac)
    for i in range(8):
        d.rectangle([i * 44, 206, i * 44 + 44, 228], fill=(white if i % 2 == 0 else coral))
    d.rectangle([0, 226, 348, 231], fill=(92, 99, 110))
    d.rectangle([0, 334, 348, 340], fill=(226, 228, 230))
    # The flag: a pole with a gold ball, and the cloth, four squares by three with a dark edge so that the
    # white squares do not melt into the sky.
    d.rectangle([34, 30, 46, 214], fill=(206, 190, 148))
    d.ellipse([26, 14, 54, 42], fill=(232, 190, 84))
    sq = 36
    fx, fy = 46, 36
    d.rectangle([fx - 3, fy - 3, fx + 4 * sq + 3, fy + 3 * sq + 3], fill=ink)
    for col in range(4):
        for row in range(3):
            x = fx + col * sq
            y = fy + row * sq
            d.rectangle([x, y, x + sq - 1, y + sq - 1], fill=(white if (col + row) % 2 == 0 else ink))
    # The car, from the side. The rear wing first: an end plate standing on the tail, a slab across the top.
    d.polygon([(34, 196), (92, 196), (104, 262), (58, 262)], fill=coral_dark)
    d.rectangle([24, 184, 100, 202], fill=white)
    # The body: one fat rounded hull, a nose that comes down to a point, and the front wing under it.
    d.ellipse([46, 218, 262, 300], fill=coral)
    d.polygon([(170, 224), (300, 262), (306, 284), (170, 298)], fill=coral)
    d.ellipse([288, 262, 312, 286], fill=coral)
    d.rectangle([272, 282, 322, 296], fill=white)
    d.rectangle([312, 268, 322, 296], fill=coral_dark)
    # One broad white stripe along its side.
    d.polygon([(70, 254), (270, 254), (296, 268), (70, 268)], fill=white)
    # The cockpit and the driver's helmet, a pale visor looking the way the car goes.
    d.ellipse([112, 200, 214, 256], fill=ink)
    d.ellipse([130, 176, 200, 246], fill=navy)
    d.rectangle([168, 200, 204, 218], fill=(176, 214, 236))
    # The wheels: big, black, a pale rim and a coral cap.
    for wx in (100, 246):
        d.ellipse([wx - 44, 248, wx + 44, 336], fill=ink)
        d.ellipse([wx - 22, 270, wx + 22, 314], fill=(206, 212, 220))
        d.ellipse([wx - 9, 283, wx + 9, 301], fill=coral)


def g_treehouse(d, c):
    # The Treehouse, coin shop: the oak's trunk, its crown a round head
    # of sunlit leaves with sky all round it (the ground behind is green
    # too, so the crown is kept clear of it and paler than it), and the
    # clubhouse sat in the fork, drawn big: a honey cabin with a dark
    # round window under a teal roof with a cream eave, a deck with a
    # cream rail, a rope ladder down to the grass and a butter flag.
    bark = (110, 77, 50)
    bark_dark = (86, 58, 38)
    honey = (214, 168, 108)
    honey_dark = (156, 111, 64)
    teal = (84, 150, 146)
    teal_dark = (58, 112, 110)
    cream = (246, 236, 206)
    hemp = (232, 216, 170)
    # The crown: dark underneath, sunlit on top.
    d.ellipse([34, 44, 164, 170], fill=(52, 116, 54))
    d.ellipse([186, 40, 316, 168], fill=(52, 116, 54))
    d.ellipse([58, -26, 292, 158], fill=(88, 158, 66))
    d.ellipse([40, 30, 150, 128], fill=(88, 158, 66))
    d.ellipse([202, 26, 310, 126], fill=(88, 158, 66))
    d.ellipse([84, -14, 200, 60], fill=(142, 190, 86))
    d.ellipse([214, 34, 284, 88], fill=(120, 178, 78))
    d.ellipse([52, 44, 110, 88], fill=(120, 178, 78))
    # The trunk, and a bough each side holding the deck up.
    d.polygon([(144, 348), (156, 176), (192, 176), (206, 348)], fill=bark)
    d.polygon([(156, 240), (78, 186), (100, 178), (164, 214)], fill=bark)
    d.polygon([(194, 240), (270, 186), (248, 178), (188, 214)], fill=bark)
    d.rectangle([166, 190, 176, 348], fill=bark_dark)
    # The deck and its rail.
    d.rectangle([52, 170, 296, 190], fill=honey_dark)
    for x in (56, 84, 262, 284):
        d.rectangle([x, 136, x + 9, 172], fill=honey)
    d.rectangle([50, 130, 298, 142], fill=cream)
    # The cabin.
    d.rectangle([104, 78, 246, 172], fill=honey)
    for x in (138, 174, 210):
        d.rectangle([x, 78, x + 3, 172], fill=honey_dark)
    d.ellipse([148, 96, 202, 150], fill=cream)
    d.ellipse([157, 105, 193, 141], fill=(58, 44, 34))
    # The roof, a cream board along its eave.
    d.polygon([(80, 84), (175, 10), (270, 84)], fill=teal)
    d.polygon([(80, 84), (175, 10), (175, 26), (102, 84)], fill=teal_dark)
    d.rectangle([80, 80, 270, 90], fill=cream)
    # The flag.
    d.rectangle([228, -4, 234, 52], fill=cream)
    d.polygon([(234, -2), (286, 12), (234, 26)], fill=(236, 190, 80))
    # The rope ladder, down to the grass.
    d.rectangle([258, 188, 263, 318], fill=hemp)
    d.rectangle([290, 188, 295, 318], fill=hemp)
    for y in range(206, 316, 24):
        d.rectangle([256, y, 297, y + 7], fill=honey)


def g_campsite(d, c):
    # The Campsite, coin shop: a mustard ridge tent lit from inside, two
    # dark pines behind it against the dusk, the first stars out, the
    # lake across the back and the campfire in front with its ring of
    # stones.
    mustard = (214, 161, 60)
    mustard_dark = (176, 126, 40)
    cream = (234, 220, 192)
    lamp = (255, 217, 138)
    lamp_hot = (255, 241, 200)
    pine = (36, 80, 60)
    pine_light = (54, 108, 80)
    bark = (85, 58, 40)
    # The far hills across the lake, in the blue of the dusk: the base
    # scene paints them in the theme's needle brown, which read as two
    # more tents standing in the sky.
    d.polygon([(30, 210), (110, 110), (190, 210)], fill=(104, 104, 160))
    d.polygon([(150, 210), (250, 90), (348, 210)], fill=(92, 92, 148))
    # The last of the sunset low in the sky, and the lake under it.
    d.ellipse([-80, 120, 428, 300], fill=(240, 170, 140))
    d.ellipse([-40, 150, 388, 290], fill=(250, 200, 160))
    d.rectangle([0, 186, 348, 222], fill=(58, 111, 154))
    for x, y, w in ((30, 196, 70), (150, 206, 90), (262, 194, 60)):
        d.rectangle([x, y, x + w, y + 5], fill=(250, 200, 160))
    d.rectangle([0, 218, 348, 230], fill=(201, 181, 138))
    d.rectangle([0, 228, 348, 348], fill=c['meadow'])
    d.ellipse([-60, 290, 200, 400], fill=c['hill'])
    # The first stars.
    for x, y, r in ((40, 34, 7), (300, 52, 6), (236, 20, 5), (92, 84, 4), (176, 50, 4)):
        d.polygon([(x, y - r), (x + r * 0.35, y - r * 0.35), (x + r, y), (x + r * 0.35, y + r * 0.35), (x, y + r), (x - r * 0.35, y + r * 0.35), (x - r, y), (x - r * 0.35, y - r * 0.35)], fill=(255, 244, 214))
    # Two pines, in tiers.
    for cx, top, s in ((60, 60, 1.0), (298, 86, 0.82)):
        d.rectangle([cx - 8 * s, top + 150 * s, cx + 8 * s, top + 190 * s], fill=bark)
        for i in range(3):
            y = top + i * 46 * s
            w = (36 + i * 16) * s
            d.polygon([(cx, y), (cx + w, y + 70 * s), (cx - w, y + 70 * s)], fill=pine)
            d.polygon([(cx, y), (cx + w, y + 70 * s), (cx + w * 0.25, y + 70 * s)], fill=pine_light)
    # The tent: the canvas, its lit doorway, the flaps tied back, the pole.
    d.polygon([(174, 70), (300, 262), (48, 262)], fill=mustard)
    d.polygon([(174, 70), (300, 262), (232, 262)], fill=mustard_dark)
    d.polygon([(174, 112), (232, 262), (116, 262)], fill=lamp)
    d.polygon([(174, 190), (204, 262), (144, 262)], fill=lamp_hot)
    d.polygon([(174, 112), (150, 262), (116, 262)], fill=(226, 180, 86))
    d.polygon([(174, 112), (198, 262), (232, 262)], fill=(196, 144, 52))
    d.polygon([(48, 262), (58, 246), (290, 246), (300, 262)], fill=cream)
    d.polygon([(150, 262), (153, 246), (195, 246), (198, 262)], fill=lamp_hot)
    d.rectangle([170, 56, 178, 76], fill=bark)
    # The campfire in front: stones, two logs and a flame.
    for x, y, r in ((226, 318, 13), (250, 326, 12), (276, 326, 12), (300, 318, 13)):
        d.ellipse([x - r, y - r * 0.8, x + r, y + r * 0.8], fill=(150, 146, 138))
    d.polygon([(232, 316), (292, 300), (296, 310), (236, 326)], fill=bark)
    d.polygon([(294, 316), (234, 300), (230, 310), (290, 326)], fill=(111, 78, 54))
    d.polygon([(262, 258), (286, 306), (238, 306)], fill=(247, 189, 98))
    d.polygon([(262, 280), (274, 306), (250, 306)], fill=lamp_hot)
    for x, y, r in ((232, 330, 12), (262, 336, 13), (292, 330, 12)):
        d.ellipse([x - r, y - r * 0.8, x + r, y + r * 0.8], fill=(176, 172, 162))


def g_minigolf(d, c):
    # Mini Golf, coin shop: the windmill every crazy-golf course has, the
    # whole of it in the picture, standing on the green behind its brick
    # kerb, with the hole and its flag on one side and a ball on the
    # other. No number on the flag.
    felt = (47, 128, 88)
    felt_dark = (37, 106, 72)
    cream = (243, 236, 216)
    brick = (185, 111, 82)
    coral = (232, 128, 106)
    coral_dark = (196, 96, 76)
    white = (251, 248, 238)
    ink = (38, 46, 43)
    wood = (154, 106, 68)
    # The green across the front, a kerb of brick with a cream coping along its far edge.
    d.rectangle([0, 214, 348, 348], fill=felt)
    for i in range(8):
        d.rectangle([i * 44, 200, i * 44 + 42, 222], fill=brick)
    d.rectangle([0, 194, 348, 204], fill=cream)
    d.polygon([(0, 348), (0, 300), (120, 348)], fill=felt_dark)
    d.polygon([(348, 348), (348, 300), (228, 348)], fill=felt_dark)
    # The windmill: a tapered white tower, a coral band round its foot, a dark arch for the ball, a window.
    d.polygon([(112, 262), (216, 262), (196, 118), (132, 118)], fill=white)
    d.polygon([(196, 118), (216, 262), (196, 262), (182, 118)], fill=(226, 222, 208))
    d.polygon([(108, 268), (220, 268), (216, 236), (112, 236)], fill=coral)
    d.rectangle([144, 226, 184, 268], fill=ink)
    d.ellipse([144, 206, 184, 246], fill=ink)
    d.rectangle([154, 150, 174, 174], fill=(60, 90, 102))
    # Its cap, and a ball on top.
    d.polygon([(118, 122), (210, 122), (164, 62)], fill=coral)
    d.polygon([(164, 62), (210, 122), (188, 122)], fill=coral_dark)
    d.ellipse([155, 48, 173, 66], fill=(242, 204, 92))
    # The sails: four, set like an X, each a spar with a lattice of cloth along one side of it.
    hub = (164, 132)
    for k in range(4):
        a = math.radians(45 + 90 * k)
        ux, uy = math.cos(a), math.sin(a)
        vx, vy = -uy, ux
        def at(along, across):
            return (hub[0] + ux * along + vx * across, hub[1] + uy * along + vy * across)
        d.polygon([at(26, 4), at(112, 4), at(112, 34), at(26, 34)], fill=cream)
        d.polygon([at(88, 4), at(112, 4), at(112, 34), at(88, 34)], fill=coral)
        d.line([at(57, 4), at(57, 34)], fill=wood, width=4)
        d.line([at(26, 34), at(112, 34)], fill=wood, width=4)
        d.line([at(0, 0), at(114, 0)], fill=wood, width=9)
    d.ellipse([hub[0] - 13, hub[1] - 13, hub[0] + 13, hub[1] + 13], fill=(242, 204, 92))
    # The hole and its flag, on the right: a dark cup with a cream rim, a white pole, a plain coral pennant.
    d.ellipse([254, 286, 326, 314], fill=cream)
    d.ellipse([262, 290, 318, 310], fill=ink)
    d.rectangle([286, 176, 293, 302], fill=white)
    d.polygon([(293, 178), (334, 196), (293, 214)], fill=coral)
    # The ball, on the left, and the dots of its putting line toward the hole.
    d.ellipse([34, 300, 100, 322], fill=felt_dark)
    d.ellipse([36, 262, 92, 318], fill=white)
    for bx, by in ((54, 280), (70, 276), (62, 294), (78, 292), (50, 300), (72, 306)):
        d.ellipse([bx - 4, by - 4, bx + 4, by + 4], fill=(206, 212, 216))
    for i in range(5):
        x = 120 + i * 28
        d.ellipse([x - 5, 312 - i * 2 - 4, x + 5, 312 - i * 2 + 4], fill=(150, 196, 160))


def g_aquarium(d, c):
    # The Aquarium, coin shop: one big arched tank window glowing in a
    # dark hall, a sea turtle swimming across it, two yellow fish, a
    # jellyfish, coral and sea grass on the sand along the bottom, and
    # the hall's teal tiles in front with the tank's light lying on them.
    steel = (176, 190, 200)
    steel_dark = (112, 130, 144)
    slate = (44, 62, 76)
    # The window's frame, arched.
    d.ellipse([26, 14, 322, 190], fill=steel)
    d.rectangle([26, 102, 322, 262], fill=steel)
    # The water: pale at the top where the lamps are, deep at the bottom.
    bands = ((122, 220, 234), (96, 204, 224), (70, 184, 210), (48, 160, 192), (34, 136, 172))
    d.ellipse([40, 28, 308, 190], fill=bands[0])
    for i, col in enumerate(bands):
        d.rectangle([40, 102 + i * 30, 308, 252], fill=col)
    # Shafts of light, slanting.
    for x in (112, 170, 246):
        d.polygon([(x, 44), (x + 26, 44), (x - 30, 240), (x - 50, 240)], fill=(132, 224, 236))
    d.rectangle([40, 196, 308, 252], fill=bands[4])
    # The bed: sand, coral heads, a sea fan and grass.
    d.polygon([(40, 252), (40, 232), (90, 224), (150, 234), (210, 226), (262, 234), (308, 226), (308, 252)], fill=(224, 208, 164))
    for x, h in ((104, 70), (118, 92), (132, 62), (236, 80), (250, 56)):
        d.line([(x, 236), (x + 6, 236 - h)], fill=(58, 160, 112), width=8)
    d.ellipse([52, 198, 98, 244], fill=(230, 156, 156))
    d.ellipse([62, 204, 84, 222], fill=(244, 196, 196))
    d.pieslice([254, 176, 322, 244], 180, 360, fill=(184, 164, 218))
    d.rectangle([284, 210, 292, 240], fill=(150, 130, 190))
    d.ellipse([176, 214, 212, 246], fill=(222, 180, 106))
    # The turtle: flippers, shell, plates, head.
    skin = (178, 212, 132)
    d.polygon([(196, 110), (236, 62), (252, 70), (220, 126)], fill=skin)
    d.polygon([(190, 160), (226, 204), (242, 194), (216, 148)], fill=skin)
    d.polygon([(132, 112), (108, 84), (98, 96), (122, 126)], fill=skin)
    d.polygon([(128, 160), (104, 186), (96, 174), (120, 148)], fill=skin)
    d.ellipse([222, 116, 266, 156], fill=skin)
    d.ellipse([248, 124, 258, 134], fill=(34, 50, 60))
    d.ellipse([106, 92, 232, 180], fill=(72, 104, 62))
    d.ellipse([116, 100, 222, 172], fill=(111, 143, 78))
    for x, y in ((148, 136), (176, 136), (204, 136), (162, 112), (190, 112), (162, 160), (190, 160)):
        d.regular_polygon((x, y, 12), 6, fill=(166, 194, 114))
    # Two fish and a jellyfish.
    for x, y, s in ((70, 84, 1.0), (268, 60, 0.8)):
        d.ellipse([x - 22 * s, y - 12 * s, x + 22 * s, y + 12 * s], fill=(248, 226, 136))
        d.polygon([(x - 18 * s, y), (x - 36 * s, y - 13 * s), (x - 36 * s, y + 13 * s)], fill=(248, 226, 136))
        d.ellipse([x + 9 * s, y - 6 * s, x + 15 * s, y], fill=(34, 50, 60))
    d.pieslice([56, 128, 100, 172], 180, 360, fill=(255, 190, 222))
    for x in (64, 78, 92):
        d.line([(x, 150), (x - 3, 178)], fill=(255, 190, 222), width=4)
    for x, y, r in ((286, 120, 6), (294, 98, 5), (282, 146, 4), (52, 60, 5)):
        d.ellipse([x - r, y - r, x + r, y + r], outline=(232, 252, 255), width=3)
    # The plinth under the glass, and a mullion's worth of steel along the foot.
    d.rectangle([18, 250, 330, 276], fill=slate)
    d.rectangle([18, 250, 330, 256], fill=steel_dark)
    # The floor in front: teal tiles, the tank's light on them.
    d.polygon([(0, 348), (348, 348), (348, 300), (330, 276), (18, 276), (0, 300)], fill=(34, 98, 114))
    d.ellipse([60, 268, 288, 318], fill=(52, 136, 154))
    for y in (296, 322):
        d.line([(0, y), (348, y)], fill=(22, 68, 86), width=3)
    for x0, x1 in ((58, 30), (116, 102), (174, 174), (232, 246), (290, 318)):
        d.line([(x0, 276), (x1, 348)], fill=(22, 68, 86), width=3)


def g_bakery(d, c):
    # The Bakery, coin shop: the brick oven, the whole of it in the
    # picture, its arched mouth lit from inside with a loaf in it,
    # standing on the shop's checkered floor against a warm wall, with
    # a basket of baguettes on one side and a big round loaf, scored
    # with an ear of wheat, on the other.
    brick = (181, 105, 76)
    brick_dark = (150, 84, 60)
    brick_light = (204, 132, 100)
    stone = (236, 224, 198)
    stone_dark = (208, 194, 166)
    glow = (255, 206, 120)
    glow_hot = (255, 236, 176)
    ink = (62, 40, 30)
    crust = (201, 138, 72)
    crust_dark = (146, 88, 42)
    bloom = (244, 222, 170)
    wicker = (188, 146, 88)
    wicker_dark = (150, 110, 60)
    # Indoors: the wall behind, a rail of the cases' teal along it, and the checkered floor.
    d.rectangle([0, 0, 348, 204], fill=(244, 226, 198))
    d.rectangle([0, 150, 348, 204], fill=(232, 210, 178))
    d.rectangle([0, 146, 348, 154], fill=(79, 127, 120))
    for row in range(3):
        for col in range(7):
            x0 = col * 58 - (29 if row % 2 else 0)
            y0 = 204 + row * 48
            d.rectangle([x0, y0, x0 + 58, y0 + 48], fill=c['meadow'] if (row + col) % 2 else c['hill'])
    # The chimney, behind.
    d.rectangle([206, 20, 254, 96], fill=brick_dark)
    d.rectangle([198, 12, 262, 30], fill=stone_dark)
    # The oven: a dome of brick on a stone hearth, the courses going round it.
    d.pieslice([52, 40, 296, 300], 180, 360, fill=brick)
    d.rectangle([52, 170, 296, 262], fill=brick)
    for i, r in enumerate((104, 84)):
        d.arc([174 - r - 16, 170 - r - 24, 174 + r + 16, 170 + r + 24], 186, 354, fill=brick_dark, width=5)
    for x, y in ((92, 150), (120, 96), (174, 70), (228, 96), (256, 150), (84, 214), (264, 214), (146, 54), (206, 60)):
        d.rectangle([x - 15, y - 7, x + 15, y + 7], fill=brick_light)
    d.rectangle([34, 258, 314, 286], fill=stone)
    d.rectangle([34, 280, 314, 288], fill=stone_dark)
    # The mouth: an arch of pale stones, the dark of the oven, the light inside it, and a loaf against the light.
    d.pieslice([98, 112, 250, 272], 180, 360, fill=stone)
    d.rectangle([98, 190, 250, 258], fill=stone)
    d.pieslice([116, 132, 232, 256], 180, 360, fill=ink)
    d.rectangle([116, 192, 232, 258], fill=ink)
    d.pieslice([126, 144, 222, 252], 180, 360, fill=glow)
    d.rectangle([126, 196, 222, 258], fill=glow)
    d.ellipse([146, 176, 202, 236], fill=glow_hot)
    d.pieslice([138, 214, 210, 290], 180, 360, fill=crust_dark)
    d.rectangle([138, 250, 210, 258], fill=crust_dark)
    for a, b in (((98, 190), (116, 190)), ((232, 190), (250, 190)), ((112, 150), (128, 160)), ((220, 160), (236, 150)), ((150, 118), (156, 136)), ((192, 136), (198, 118))):
        d.line([a, b], fill=stone_dark, width=4)
    # The basket of baguettes, on the left.
    for x0, x1, top in ((38, 20, 196), (58, 54, 178), (78, 92, 190)):
        d.line([(x0, 300), (x1, top)], fill=crust, width=20)
        d.ellipse([x1 - 10, top - 10, x1 + 10, top + 10], fill=crust)
        for k in range(3):
            ty = top + 24 + k * 26
            tx = x1 + (x0 - x1) * (ty - top) / (300 - top)
            d.line([(tx - 7, ty + 4), (tx + 7, ty - 4)], fill=bloom, width=5)
    d.polygon([(14, 282), (104, 282), (94, 340), (24, 340)], fill=wicker)
    d.rectangle([10, 274, 108, 290], fill=wicker_dark)
    for y in (304, 322):
        d.line([(20, y), (98, y)], fill=wicker_dark, width=4)
    # The loaf, on the right: round, on a board, an ear of wheat cut in it.
    d.rectangle([232, 326, 344, 340], fill=(168, 122, 76))
    d.ellipse([240, 262, 336, 336], fill=crust)
    d.pieslice([240, 262, 336, 336], 200, 340, fill=(214, 156, 88))
    d.line([(288, 276), (288, 322)], fill=bloom, width=6)
    for k in range(3):
        y = 284 + k * 13
        d.line([(288, y + 8), (270, y - 4)], fill=bloom, width=6)
        d.line([(288, y + 8), (306, y - 4)], fill=bloom, width=6)


def g_trainstation(d, c):
    # The Train Station, coin shop: a chubby green tank engine on the
    # line, the whole of it in the picture with its chimney to the
    # right: a cream cab roof, a brass dome and brass bands round the
    # boiler, a black smokebox and chimney with a brass cap, red-brown
    # wheels with a rod along them, three puffs of steam going back
    # over it, and the platform's lamp post behind. No number on it.
    green = (38, 116, 86)
    green_dark = (28, 86, 64)
    cream = (241, 231, 204)
    brass = (222, 180, 84)
    ink = (38, 40, 46)
    wheel = (184, 80, 60)
    ballast = (176, 164, 144)
    # The line across the front: ballast, sleepers, the rail along the top of them.
    d.rectangle([0, 292, 348, 348], fill=ballast)
    for i in range(9):
        d.rectangle([i * 44 - 6, 300, i * 44 + 18, 320], fill=(112, 86, 66))
    d.rectangle([0, 288, 348, 300], fill=(206, 212, 220))
    d.rectangle([0, 296, 348, 300], fill=(122, 128, 138))
    # The lamp post behind, at the left: a green post, an arm, two lit globes.
    d.rectangle([30, 70, 40, 290], fill=green_dark)
    d.rectangle([8, 70, 62, 80], fill=green_dark)
    for gx in (14, 56):
        d.ellipse([gx - 15, 78, gx + 15, 108], fill=(255, 243, 207))
    # Steam: three puffs, the biggest furthest back.
    for (px, py, pr) in ((250, 52, 26), (190, 40, 34), (118, 44, 42)):
        d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=(255, 255, 255))
    # The chimney and its brass cap.
    d.polygon([(250, 96), (286, 96), (280, 160), (256, 160)], fill=ink)
    d.rectangle([242, 84, 294, 102], fill=brass)
    # The boiler, and the smokebox in front of it.
    d.rounded_rectangle([110, 146, 300, 240], radius=30, fill=green)
    d.rounded_rectangle([262, 140, 318, 246], radius=20, fill=ink)
    d.ellipse([300, 180, 320, 200], fill=brass)
    for bx in (150, 204):
        d.rectangle([bx, 146, bx + 12, 240], fill=brass)
    # The dome.
    d.pieslice([166, 104, 230, 190], 180, 360, fill=brass)
    # The cab: green, a dark window, a cream roof.
    d.rectangle([50, 96, 132, 244], fill=green)
    d.rectangle([66, 118, 116, 168], fill=(40, 56, 70))
    d.rounded_rectangle([34, 78, 148, 104], radius=12, fill=cream)
    # The running board, a cream line along it, and the red buffer beam.
    d.rectangle([44, 236, 322, 254], fill=ink)
    d.rectangle([44, 236, 322, 242], fill=cream)
    d.rectangle([314, 226, 334, 264], fill=wheel)
    # The wheels: two big, one small, dark tires, and the rod along the big pair.
    for (wx, wr) in ((96, 40), (190, 40), (276, 28)):
        wy = 292 - wr
        d.ellipse([wx - wr, wy - wr, wx + wr, wy + wr], fill=ink)
        d.ellipse([wx - wr + 9, wy - wr + 9, wx + wr - 9, wy + wr - 9], fill=wheel)
        d.ellipse([wx - 8, wy - 8, wx + 8, wy + 8], fill=cream)
    d.rectangle([92, 262, 196, 272], fill=(206, 212, 220))


def g_skatepark(d, c):
    # The Skate Park, coin shop: a half pipe of pale concrete seen from
    # the front, the plum grey of the park's floor in the curve of it,
    # a steel coping on each lip and a mustard rail on each deck, a
    # flag on one deck, a skateboard in the air over the middle, tipped
    # up steeply with its wheels under it, and a cone on the grass in
    # front. (Review, 14 Dec 2026: two arcs painted in the curve under
    # two round wheels made a smiling face. The curve now has the
    # wheel from the middle of the park's floor painted in it, and the
    # board's own wheels are small and dark-hubbed, tucked under the deck.)
    concrete = (188, 197, 206)
    concrete_dark = (142, 154, 168)
    floor = (98, 86, 112)
    steel = (236, 240, 244)
    coral = (217, 128, 108)
    sea = (116, 184, 170)
    mustard = (220, 170, 66)
    cream = (243, 234, 216)
    ink = (60, 64, 73)
    # The half pipe: a block with the curve cut out of it.
    d.rectangle([20, 138, 328, 304], fill=concrete)
    d.rectangle([20, 290, 328, 304], fill=concrete_dark)
    d.chord([62, -34, 286, 284], 0, 180, fill=floor)
    # Painted in the curve: the wheel that is painted in the middle of the park's floor, a burst of eight
    # wedges, coral and seafoam, in a pale ring round a pale hub.
    d.ellipse([118, 128, 230, 240], fill=cream)
    d.ellipse([127, 137, 221, 231], fill=floor)
    for i in range(8):
        d.pieslice([131, 141, 217, 227], i * 45 - 13, i * 45 + 13, fill=coral if i % 2 == 0 else sea)
    d.ellipse([155, 165, 193, 203], fill=floor)
    d.ellipse([162, 172, 186, 196], fill=cream)
    # A star on each cheek of the ramp.
    star(d, 42, 226, 17, sea)
    star(d, 306, 226, 17, coral)
    # The decks, their copings and their rails.
    d.rectangle([14, 130, 70, 144], fill=cream)
    d.rectangle([278, 130, 334, 144], fill=cream)
    for x in (66, 282):
        d.ellipse([x - 11, 126, x + 11, 148], fill=steel)
    for x0, x1 in ((18, 52), (296, 330)):
        d.line([(x0, 96), (x1, 96)], fill=mustard, width=7)
        for x in (x0 + 2, x1 - 2):
            d.line([(x, 96), (x, 132)], fill=mustard, width=6)
    # The flag, on the left deck.
    d.line([(34, 28), (34, 100)], fill=steel, width=6)
    d.polygon([(37, 30), (62, 34), (84, 30), (106, 36), (106, 64), (84, 58), (62, 62), (37, 58)], fill=coral)
    star(d, 70, 46, 11, cream)
    # The skateboard, in the air: the deck with its nose and tail kicked up, two trucks, four wheels.
    for x, y in ((150, 112), (204, 74)):
        d.ellipse([x - 10, y - 10, x + 10, y + 10], fill=cream)
        d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=ink)
    d.line([(124, 112), (226, 42)], fill=coral, width=18)
    d.ellipse([114, 102, 134, 122], fill=coral)
    d.ellipse([216, 32, 236, 52], fill=coral)
    d.line([(126, 102), (218, 38)], fill=ink, width=6)
    # The cone on the grass, and the path's pale slabs across the front.
    d.rectangle([0, 318, 348, 348], fill=c['mountain'] if 'mountain' in c else (214, 211, 200))
    d.polygon([(286, 250), (300, 250), (318, 322), (268, 322)], fill=(224, 116, 90))
    d.polygon([(280, 276), (306, 276), (311, 296), (275, 296)], fill=cream)
    d.rectangle([258, 318, 328, 330], fill=(201, 102, 76))


def g_bowlingalley(d, c):
    # The Bowling Alley, coin shop: one big pin standing on a lane of
    # maple boards with a teal ball beside it, three holes in the ball,
    # two more pins behind, and on the wine wall a star in glowing tube
    # over a band of teal. The alley's teal carpet either side.
    maple = (204, 160, 100)
    maple_dark = (172, 126, 72)
    gutter = (58, 49, 64)
    white = (240, 234, 220)
    shade = (206, 198, 182)
    band = (188, 86, 80)
    teal = (52, 140, 142)
    teal_pale = (124, 196, 190)
    teal_deep = (30, 96, 100)
    ink = (28, 26, 38)
    # Indoors: the wall behind, paler toward the lamps, a band of teal along it with a cream line.
    d.rectangle([0, 0, 348, 204], fill=(150, 84, 108))
    d.rectangle([0, 0, 348, 70], fill=(166, 100, 122))
    d.rectangle([0, 150, 348, 204], fill=(126, 66, 90))
    d.rectangle([0, 140, 348, 154], fill=(44, 127, 130))
    d.rectangle([0, 154, 348, 159], fill=(230, 220, 196))
    # The carpet, a diamond of mustard on it here and there.
    d.rectangle([0, 204, 348, 348], fill=c['meadow'])
    for row in range(3):
        d.rectangle([0, 204 + row * 48 + 40, 348, 204 + row * 48 + 48], fill=c['hill'])
    for x, y in ((30, 250), (318, 250), (22, 318), (326, 318)):
        d.polygon([(x, y - 13), (x + 13, y), (x, y + 13), (x - 13, y)], outline=(190, 152, 66), width=4)
    # The star sign: two outlines of tube.
    def star(cx, cy, outer, inner, fill, width):
        pts = []
        for i in range(10):
            a = -math.pi / 2 + i * math.pi / 5
            r = outer if i % 2 == 0 else inner
            pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
        d.line(pts + [pts[0], pts[1]], fill=fill, width=width, joint='curve')
    star(64, 70, 50, 21, (255, 162, 142), 9)
    star(64, 70, 26, 11, (255, 218, 128), 6)
    star(292, 52, 26, 11, (255, 218, 128), 6)
    # The lane: boards running away, a gutter each side.
    d.polygon([(96, 204), (252, 204), (330, 348), (18, 348)], fill=gutter)
    d.polygon([(110, 204), (238, 204), (304, 348), (44, 348)], fill=maple)
    for k in range(1, 6):
        t = k / 6
        d.line([(110 + 128 * t, 204), (44 + 260 * t, 348)], fill=maple_dark, width=3)
    # A pin: foot, belly, neck with its two bands, head.
    def pin(cx, foot, tall, body, dark):
        w = tall * 0.2
        d.ellipse([cx - w, foot - tall * 0.62, cx + w, foot + tall * 0.02], fill=body)
        d.polygon([(cx - w * 0.8, foot - tall * 0.46), (cx + w * 0.8, foot - tall * 0.46), (cx + w * 0.36, foot - tall * 0.72), (cx - w * 0.36, foot - tall * 0.72)], fill=body)
        d.rectangle([cx - w * 0.36, foot - tall * 0.8, cx + w * 0.36, foot - tall * 0.7], fill=body)
        d.rectangle([cx - w * 0.55, foot - tall * 0.06, cx + w * 0.55, foot], fill=body)
        d.ellipse([cx - w * 0.58, foot - tall, cx + w * 0.58, foot - tall * 0.74], fill=body)
        d.rectangle([cx - w * 0.36, foot - tall * 0.735, cx + w * 0.36, foot - tall * 0.7], fill=band)
        d.rectangle([cx - w * 0.44, foot - tall * 0.675, cx + w * 0.44, foot - tall * 0.64], fill=band)
        d.arc([cx - w, foot - tall * 0.62, cx + w, foot + tall * 0.02], 300, 60, fill=dark, width=max(3, int(tall * 0.03)))
    pin(118, 232, 92, shade, (176, 168, 152))
    pin(232, 232, 92, shade, (176, 168, 152))
    pin(150, 322, 250, white, shade)
    # The ball: polished teal, a paler swirl, three holes, a glint.
    d.ellipse([198, 226, 312, 340], fill=teal)
    d.arc([206, 234, 304, 332], 100, 200, fill=teal_deep, width=9)
    d.arc([214, 246, 322, 354], 215, 300, fill=teal_pale, width=9)
    for x, y, r in ((240, 262, 9), (266, 258, 9), (256, 284, 10)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=ink)
    d.ellipse([282, 256, 298, 270], fill=(232, 248, 244))


def g_arcade(d, c):
    # The Arcade, coin shop: one big game cabinet seen from the front,
    # ink blue with pink trim, its marquee lit with three shapes, its
    # screen lit with blocks and a dot, a stick and two buttons on its
    # deck and a coin door below; a gumball machine beside it; a zigzag
    # and a triangle in glowing tube on the wall; the aisle's ink blue
    # carpet with its ribbons underfoot. Shapes only: no letters.
    cab = (62, 84, 140)
    cab_dark = (40, 56, 100)
    pink = (238, 150, 196)
    aqua = (120, 220, 210)
    amber = (246, 204, 104)
    ink = (24, 24, 40)
    # Indoors: the wall behind, paler toward the lamps, a band of lamps along it.
    d.rectangle([0, 0, 348, 204], fill=(96, 84, 150))
    d.rectangle([0, 0, 348, 78], fill=(112, 98, 168))
    d.rectangle([0, 160, 348, 204], fill=(78, 68, 128))
    for i in range(9):
        d.ellipse([10 + i * 40, 166, 26 + i * 40, 182], fill=amber if i % 2 else pink)
    # The carpet: the aisle's own two blues, a ribbon waving along it.
    d.rectangle([0, 204, 348, 348], fill=c['meadow'])
    for row in range(3):
        d.rectangle([0, 204 + row * 48 + 38, 348, 204 + row * 48 + 48], fill=c['hill'])
    for x0, hue in ((22, (70, 168, 160)), (326, (198, 92, 146))):
        pts = [(x0 + 10 * math.sin(k * 0.9), 210 + k * 14) for k in range(11)]
        d.line(pts, fill=hue, width=6, joint='curve')
    # Signs in glowing tube on the wall: a zigzag, a triangle.
    d.line([(14, 96), (34, 62), (54, 96), (74, 62), (94, 96)], fill=aqua, width=9, joint='curve')
    d.line([(300, 36), (334, 92), (266, 92), (300, 36), (334, 92)], fill=(255, 176, 150), width=9, joint='curve')
    # The gumball machine: a foot, a glass globe of gumballs, a lid.
    d.polygon([(258, 330), (326, 330), (316, 268), (268, 268)], fill=(190, 96, 140))
    d.rectangle([280, 286, 304, 310], fill=(214, 222, 230))
    d.rectangle([250, 326, 334, 340], fill=(62, 68, 80))
    d.ellipse([246, 176, 338, 268], fill=(206, 232, 240))
    for x, y, hue in ((270, 232, pink), (292, 240, aqua), (314, 232, amber), (280, 212, amber), (304, 214, (190, 170, 232)), (292, 196, pink), (262, 212, aqua), (322, 210, pink)):
        d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=hue)
    d.rectangle([276, 164, 308, 180], fill=(190, 96, 140))
    d.ellipse([256, 186, 276, 204], fill=(244, 252, 255))
    # The cabinet: its body, its cheeks in a darker blue, a line of trim down each edge.
    d.polygon([(70, 340), (70, 56), (86, 30), (224, 30), (240, 56), (240, 340)], fill=cab)
    d.rectangle([70, 56, 84, 340], fill=cab_dark)
    d.rectangle([226, 56, 240, 340], fill=cab_dark)
    d.line([(70, 340), (70, 56), (86, 30), (224, 30), (240, 56), (240, 340)], fill=pink, width=6, joint='curve')
    # The marquee: lit, three shapes on it.
    d.rectangle([90, 40, 220, 76], fill=amber)
    d.polygon([(112, 46), (124, 58), (112, 70), (100, 58)], fill=ink)
    d.polygon([(155, 46), (169, 70), (141, 70)], fill=ink)
    d.rectangle([188, 48, 208, 68], fill=ink)
    # The screen: dark, a frame of blocks, three squares and a dot.
    d.rectangle([88, 86, 222, 196], fill=ink)
    d.rectangle([96, 94, 214, 188], fill=(22, 60, 72))
    for x, y, hue in ((112, 150, pink), (176, 116, aqua), (148, 168, amber)):
        d.rectangle([x - 11, y - 11, x + 11, y + 11], fill=hue)
    d.ellipse([174, 146, 198, 170], fill=(255, 232, 150))
    d.ellipse([154, 128, 168, 142], fill=(190, 176, 110))
    # The deck: a stick with a ball on it, two buttons.
    d.polygon([(64, 204), (246, 204), (240, 236), (70, 236)], fill=(44, 48, 60))
    d.rectangle([108, 180, 116, 214], fill=(196, 204, 214))
    d.ellipse([96, 164, 128, 196], fill=pink)
    d.ellipse([160, 206, 186, 226], fill=aqua)
    d.ellipse([196, 206, 222, 226], fill=amber)
    # The coin door, one lit slot at one side of it and the flap the change
    # comes back through low at the other (two slots side by side were a
    # pair of eyes: the review of 14 Dec 2026), and the kick plate.
    d.rectangle([124, 256, 186, 314], fill=cab_dark)
    d.rectangle([136, 266, 148, 296], fill=amber)
    d.rectangle([158, 288, 178, 304], fill=ink)
    d.rectangle([70, 326, 240, 340], fill=ink)


def g_hedgemaze(d, c):
    # The Hedge Maze, coin shop: the maze from straight above, which is
    # how the game shows it. (The first picture, 14 Dec 2026, was the way
    # in seen from the front, and said "a garden with a rose arch".) Three
    # rings of clipped hedge with gravel paths between them, a way in at
    # the front, a gap in each ring and a dead end or two, and at the
    # heart of it the paved court with its gold compass.
    gravel = (222, 204, 160)
    gravel_dark = (196, 176, 132)
    deep = (38, 80, 48)
    box = (58, 114, 64)
    light = (100, 156, 80)
    new = (140, 184, 98)
    terra = (176, 100, 62)
    terra_dark = (130, 72, 46)
    ochre = (214, 168, 90)
    gold = (240, 204, 120)
    cream = (243, 230, 200)
    blush = (232, 176, 164)
    heart = (204, 132, 120)
    d.rectangle([0, 0, 348, 348], fill=gravel)

    def hedge(x0, y0, x1, y1):
        # One clipped hedge seen from above: its shade on the gravel, its body, the lighter crown along it.
        d.rounded_rectangle([x0 + 3, y0 + 7, x1 + 3, y1 + 7], radius=9, fill=gravel_dark)
        d.rounded_rectangle([x0, y0, x1, y1], radius=9, fill=box)
        d.rounded_rectangle([x0, y1 - 8, x1, y1], radius=6, fill=deep)
        d.rounded_rectangle([x0, y0, x1, y1 - 5], radius=9, fill=box)
        if x1 - x0 > y1 - y0:
            d.rounded_rectangle([x0 + 8, y0 + 5, x1 - 8, y0 + 13], radius=4, fill=light)
        else:
            d.rounded_rectangle([x0 + 6, y0 + 8, x0 + 14, y1 - 12], radius=4, fill=light)

    T = 26
    # The rings, from the outside in, each as its four sides with one way through: (inset, which side the gap is in, where along it).
    for inset, side, at in ((8, 'near', 174), (60, 'right', 126), (112, 'far', 174)):
        lo, hi = inset, 348 - inset
        gap = 30 if inset < 100 else 22
        for name, horizontal, fixed in (('far', True, lo), ('near', True, hi - T), ('left', False, lo), ('right', False, hi - T)):
            spans = [(lo, hi)] if name != side else [(lo, at - gap), (at + gap, hi)]
            for a0, a1 in spans:
                if horizontal:
                    hedge(a0, fixed, a1, fixed + T)
                else:
                    hedge(fixed, a0, fixed + T, a1)
    # Dead ends: a hedge right across a path, between one ring and the next.
    hedge(8 + T - 4, 226, 60 + 4, 226 + T)
    hedge(240, 60 + T - 4, 240 + T, 112 + 4)
    hedge(86, 8 + T - 4, 86 + T, 60 + 4)
    # The court at the heart of it: terracotta, a darker line round it, the gold compass in the middle.
    d.rounded_rectangle([140, 140, 208, 208], radius=6, fill=terra_dark)
    d.rounded_rectangle([145, 145, 203, 203], radius=4, fill=terra)
    d.ellipse([156, 156, 192, 192], fill=terra_dark)
    d.polygon([(174, 152), (180, 174), (174, 196), (168, 174)], fill=gold)
    d.polygon([(152, 174), (174, 168), (196, 174), (174, 180)], fill=ochre)
    d.ellipse([169, 169, 179, 179], fill=cream)
    # Roses on the hedges, cream and blush, a heart to each; new growth here and there along the crowns.
    for x, y, k in ((30, 30, 0), (318, 44, 1), (40, 300, 1), (306, 318, 0), (128, 76, 1), (262, 270, 0), (76, 160, 0)):
        d.ellipse([x - 13, y - 13, x + 13, y + 13], fill=cream if k else blush)
        d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=ochre if k else heart)
    for x, y in ((200, 14), (120, 322), (14, 120), (326, 200), (190, 66), (66, 250)):
        d.ellipse([x - 9, y - 6, x + 9, y + 6], fill=new)


def g_icerink(d, c):
    # The Ice Rink, coin shop: a rink at night. The ice in the deep blue
    # of evening with the circle and its snowflake painted under it,
    # rink boards across the back with a rose rail and a gold kick
    # plate, the dark hall beyond with its windows lit, a string of
    # colored lamps overhead, and standing on the ice one big skate: a cream boot with a rose cuff and laces, a
    # steel blade under it on two stanchions.
    ice = (72, 98, 170)
    ice_far = (52, 120, 150)
    board = (196, 192, 182)
    rose = (196, 96, 132)
    gold = (206, 164, 82)
    sea = (112, 196, 180)
    cream = (240, 232, 214)
    cream_dark = (206, 192, 170)
    blade = (222, 230, 240)
    ink = (52, 48, 72)
    # Beyond the rink, the dark of its hall: a long low roof against the sky, a row of small lit windows in it.
    hall = (44, 46, 96)
    d.polygon([(0, 124), (40, 124), (40, 84), (308, 84), (308, 124), (348, 124), (348, 172), (0, 172)], fill=hall)
    for x in range(58, 300, 34):
        d.rectangle([x, 132, x + 14, 146], fill=(255, 222, 150))
    # The ice, and the boards along the back of it.
    d.rectangle([0, 214, 348, 348], fill=ice)
    d.rectangle([0, 214, 348, 250], fill=ice_far)
    d.rectangle([0, 170, 348, 218], fill=board)
    d.rectangle([0, 164, 348, 176], fill=rose)
    d.rectangle([0, 206, 348, 218], fill=gold)
    for x in (58, 174, 290):
        d.line([(x, 176), (x, 206)], fill=(150, 146, 140), width=3)
    # The circle under the ice, and the marks of skates.
    d.ellipse([34, 262, 314, 400], outline=sea, width=7)
    d.arc([-60, 228, 200, 330], 20, 80, fill=(150, 176, 226), width=3)
    d.arc([180, 236, 420, 340], 100, 170, fill=(150, 176, 226), width=3)
    # The lamps: a string from one side to the other, sagging.
    d.arc([-40, -80, 388, 96], 20, 160, fill=ink, width=3)
    for i, col in enumerate(((255, 233, 184), (255, 159, 192), (159, 240, 222), (255, 210, 122), (255, 233, 184), (255, 159, 192), (159, 240, 222))):
        x = 34 + i * 47
        y = 96 - int(((x - 174) / 174.0) ** 2 * 52)
        d.ellipse([x - 10, y - 2, x + 10, y + 18], fill=col)
    # The skate.
    d.polygon([(96, 96), (164, 88), (172, 188), (262, 206), (282, 236), (282, 262), (96, 262)], fill=cream)
    d.polygon([(96, 232), (282, 232), (282, 262), (96, 262)], fill=cream_dark)
    d.polygon([(90, 86), (170, 76), (173, 108), (93, 118)], fill=rose)
    for i in range(3):
        y = 140 + i * 26
        d.line([(150, y), (188 + i * 8, y + 8)], fill=rose, width=8)
    d.rectangle([112, 262, 138, 292], fill=ink)
    d.rectangle([232, 262, 258, 292], fill=ink)
    d.polygon([(78, 290), (296, 290), (320, 268), (328, 280), (304, 312), (78, 312)], fill=blade)
    d.line([(78, 312), (304, 312)], fill=(150, 162, 184), width=4)


def g_swimmingpool(d, c):
    # The Swimming Pool, coin shop: a pool of bright water in a coping
    # of cream stone, a lane rope across it, a chrome ladder at its
    # edge, the water slide coming down into it from a coral tower,
    # and one big lifebuoy afloat in front.
    water = (50, 164, 204)
    water_deep = (30, 126, 176)
    water_pale = (150, 214, 232)
    cream = (232, 222, 196)
    cream_dark = (196, 182, 148)
    coral = (214, 112, 94)
    butter = (232, 196, 96)
    butter_dark = (196, 158, 66)
    chrome = (196, 204, 214)
    # The sky over the fence, a sun in it, and a row of striped cabanas along the back of the paving.
    sky = c['sky']
    d.rectangle([0, 0, 348, 200], fill=sky)
    d.rectangle([0, 0, 348, 80], fill=lighten(sky, 0.14))
    d.ellipse([262, 22, 318, 78], fill=(255, 238, 170))
    for i, hue in enumerate(((214, 112, 94), (95, 176, 164), (227, 192, 92), (95, 176, 164), (214, 112, 94))):
        x = 96 + i * 52
        d.rectangle([x, 150, x + 46, 204], fill=cream)
        for k in range(3):
            d.rectangle([x + 3 + k * 16, 150, x + 11 + k * 16, 204], fill=hue)
        d.polygon([(x - 4, 152), (x + 23, 122), (x + 50, 152)], fill=hue)
        d.rectangle([x + 16, 172, x + 30, 204], fill=(39, 64, 94))
    d.rectangle([0, 200, 348, 214], fill=c['meadow'])
    # The pool: its coping, then the water, deeper toward the far side.
    d.polygon([(34, 206), (314, 206), (348, 340), (0, 340)], fill=cream_dark)
    d.polygon([(40, 200), (308, 200), (348, 330), (0, 330)], fill=cream)
    d.polygon([(54, 212), (294, 212), (336, 348), (12, 348)], fill=water)
    d.polygon([(54, 212), (294, 212), (302, 238), (46, 238)], fill=water_deep)
    # Light on the water.
    for x0, y0, w in ((70, 262, 40), (150, 250, 30), (36, 304, 46), (120, 322, 50), (286, 300, 34)):
        d.arc([x0, y0, x0 + w, y0 + 16], 190, 350, fill=water_pale, width=4)
    # The lane rope, coral and cream floats by turns.
    for i in range(12):
        t = i / 11
        x = 196 + 34 * t
        y = 214 + 132 * t
        r = 4 + 4 * t
        d.ellipse([x - r, y - r, x + r, y + r], fill=coral if i % 2 == 0 else cream)
    # The slide's tower and its flume, water running down it.
    d.rectangle([44, 70, 58, 206], fill=coral)
    d.rectangle([30, 62, 72, 74], fill=cream)
    pts = []
    for i in range(25):
        t = i / 24
        a = -math.pi / 2 + t * math.pi * 1.15
        pts.append((60 + math.cos(a) * (10 + 86 * t) + 50 * t, 84 + 56 * t + math.sin(a) * 26 + 70 * t * t))
    d.line(pts, fill=butter_dark, width=30, joint='curve')
    d.line(pts, fill=butter, width=22, joint='curve')
    d.line(pts, fill=water_pale, width=8, joint='curve')
    # A splash where it lets out.
    ex, ey = pts[-1]
    for dx, dy, r in ((-16, 4, 9), (14, 0, 10), (0, -12, 8), (26, 12, 7)):
        d.ellipse([ex + dx - r, ey + dy - r, ex + dx + r, ey + dy + r], fill=(240, 250, 252))
    # The ladder at the pool's edge.
    for x in (286, 310):
        d.arc([x - 14, 176, x + 14, 236], 180, 360, fill=chrome, width=6)
    # The lifebuoy: a fat ring, four bands of coral.
    cx, cy, ro, ri = 110, 292, 50, 22
    d.ellipse([cx - ro - 3, cy - ro + 5, cx + ro + 3, cy + ro + 9], fill=water_deep)
    d.ellipse([cx - ro, cy - ro, cx + ro, cy + ro], fill=cream)
    for k in range(4):
        d.pieslice([cx - ro, cy - ro, cx + ro, cy + ro], k * 90 + 25, k * 90 + 65, fill=coral)
    d.ellipse([cx - ri, cy - ri, cx + ri, cy + ri], fill=water)
    d.arc([cx - ro + 8, cy - ro + 8, cx + ro - 8, cy + ro - 8], 200, 250, fill=(250, 246, 232), width=5)


def g_constructionsite(d, c):
    # The Construction Site, coin shop: one big teal excavator on its
    # tracks, its arm reaching down to a heap of sand, an ochre tower
    # crane behind with a bundle of boards on its hook, and a cone.
    teal = (47, 138, 134)
    teal_deep = (33, 100, 98)
    cream = (224, 216, 194)
    ink = (38, 40, 44)
    steel = (120, 128, 136)
    ochre = (196, 146, 52)
    ochre_deep = (150, 108, 38)
    sand = (196, 166, 110)
    sand_deep = (160, 130, 82)
    rust = (190, 96, 46)
    plank = (190, 154, 100)
    # The crane: a mast, a jib right across, the counterweight, the rope and the boards on the hook.
    d.rectangle([40, 36, 58, 214], fill=ochre)
    for k in range(6):
        y = 44 + k * 28
        d.line([(40, y), (58, y + 26)], fill=ochre_deep, width=4)
    d.rectangle([14, 30, 300, 44], fill=ochre)
    d.rectangle([14, 30, 46, 62], fill=(132, 130, 124))
    d.polygon([(40, 30), (58, 30), (49, 6)], fill=ochre)
    d.line([(49, 8), (220, 30)], fill=ink, width=3)
    d.line([(250, 44), (250, 66)], fill=ink, width=4)
    d.rectangle([214, 66, 286, 78], fill=plank)
    d.rectangle([220, 78, 280, 88], fill=(168, 130, 78))
    d.rectangle([226, 64, 232, 90], fill=ink)
    d.rectangle([268, 64, 274, 90], fill=ink)
    # The heap of sand the bucket is in.
    d.ellipse([-30, 262, 170, 400], fill=sand)
    d.ellipse([10, 290, 150, 400], fill=sand_deep)
    # The excavator's arm: boom up and over, stick down, bucket in the sand.
    d.line([(262, 196), (168, 84)], fill=teal, width=30)
    d.line([(168, 84), (92, 214)], fill=teal, width=22)
    d.ellipse([150, 66, 186, 102], fill=teal_deep)
    d.line([(250, 150), (190, 96)], fill=steel, width=7)
    d.polygon([(64, 206), (122, 206), (128, 262), (92, 286), (56, 258)], fill=ink)
    for x in (58, 78, 98):
        d.polygon([(x, 262), (x + 14, 262), (x + 5, 292)], fill=cream)
    # Its house and cab.
    d.polygon([(196, 190), (322, 190), (332, 262), (186, 262)], fill=teal)
    d.rectangle([286, 204, 332, 262], fill=teal_deep)
    d.rectangle([200, 128, 262, 196], fill=teal)
    d.rectangle([194, 118, 268, 134], fill=cream)
    d.rectangle([208, 142, 254, 184], fill=(170, 210, 226))
    d.line([(231, 142), (231, 184)], fill=teal, width=5)
    # Its tracks.
    d.rounded_rectangle([170, 262, 340, 318], radius=28, fill=ink)
    for x in (198, 232, 266, 300):
        d.ellipse([x - 14, 276, x + 14, 304], fill=steel)
    # A cone.
    d.rectangle([2, 334, 54, 344], fill=ink)
    d.polygon([(12, 334), (44, 334), (32, 276), (24, 276)], fill=rust)
    d.polygon([(16, 316), (40, 316), (37, 300), (19, 300)], fill=cream)


def g_galleon(d, c):
    # The Sunken Galleon: a wrecked ship's stern on the seabed, its mast
    # snapped and leaning, a torn sail, a porthole lit, fish round it.
    sand = (214, 196, 150)
    d.ellipse([-30, 262, 380, 380], fill=sand)
    wood = (104, 80, 56)
    dark = (70, 52, 38)
    # Hull: a big curved stern leaning on the sand.
    d.polygon([(60, 150), (270, 120), (310, 250), (250, 300), (90, 300), (40, 230)], fill=wood)
    d.polygon([(40, 230), (90, 300), (250, 300), (310, 250), (300, 276), (240, 320), (100, 320), (30, 262)], fill=dark)
    for y in (170, 205, 240, 275):
        d.line([(52, y), (300, y - 26)], fill=dark, width=4)
    # Cabin windows, lit.
    for x in (100, 160, 220):
        d.ellipse([x - 16, 168 - (x - 100) // 8 - 16, x + 16, 168 - (x - 100) // 8 + 16], fill=(250, 214, 120))
        d.ellipse([x - 9, 168 - (x - 100) // 8 - 9, x + 9, 168 - (x - 100) // 8 + 9], fill=(255, 240, 190))
    # The mast, snapped, with a torn sail.
    d.line([(220, 130), (276, 24)], fill=dark, width=12)
    d.polygon([(226, 112), (272, 40), (312, 72), (300, 118), (270, 100)], fill=(226, 218, 196))
    d.polygon([(300, 118), (312, 150), (290, 126)], fill=(226, 218, 196))
    # Barnacles and weed.
    for x, y in ((70, 200), (130, 246), (250, 214), (200, 280), (96, 270)):
        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(212, 216, 200))
    for x in (40, 70, 310, 330):
        d.polygon([(x, 300), (x - 10, 240), (x + 4, 200), (x + 10, 250)], fill=(64, 140, 96))
    # Fish.
    for x, y, col in ((30, 110, (255, 170, 80)), (60, 70, (255, 200, 110)), (110, 90, (92, 190, 214))):
        d.ellipse([x - 16, y - 8, x + 16, y + 8], fill=col)
        d.polygon([(x + 14, y), (x + 28, y - 10), (x + 28, y + 10)], fill=col)


def g_kelpforest(d, c):
    # The Kelp Forest: tall swaying kelp with gold bladders, a silver school
    # of fish, a starfish and a purple urchin on the sand, light from above.
    sand = (208, 196, 150)
    d.ellipse([-30, 268, 380, 380], fill=sand)
    for x0, h, w in ((40, 230, 18), (92, 270, 22), (160, 210, 16), (230, 260, 22), (296, 220, 18)):
        col = (72, 128, 54) if (x0 // 10) % 2 else (96, 150, 62)
        pts = [(x0, 290), (x0 - w, 290 - h // 3), (x0 + w // 2, 290 - h * 2 // 3), (x0 - w // 2, 290 - h), (x0 + w, 290 - h * 2 // 3), (x0 + w // 3, 290 - h // 3), (x0 + w, 290)]
        d.polygon(pts, fill=col)
        for k in range(4):
            y = 290 - h * (k + 1) // 5
            d.ellipse([x0 - 8, y - 8, x0 + 8, y + 8], fill=(214, 188, 70))
    for x, y in ((60, 80), (110, 56), (170, 96), (214, 60), (262, 100), (300, 52)):
        d.ellipse([x - 14, y - 7, x + 14, y + 7], fill=(226, 236, 238))
        d.polygon([(x + 12, y), (x + 24, y - 8), (x + 24, y + 8)], fill=(226, 236, 238))
        d.ellipse([x - 8, y - 3, x - 4, y + 1], fill=(40, 60, 70))
    # Starfish and urchin on the sand.
    import math
    sx, sy = 120, 310
    for k in range(5):
        a = k * 2 * math.pi / 5 - 0.5
        d.polygon([(sx, sy), (sx + math.cos(a - 0.35) * 22, sy + math.sin(a - 0.35) * 22), (sx + math.cos(a) * 44, sy + math.sin(a) * 44), (sx + math.cos(a + 0.35) * 22, sy + math.sin(a + 0.35) * 22)], fill=(232, 138, 74))
    ux, uy = 250, 318
    d.ellipse([ux - 22, uy - 22, ux + 22, uy + 22], fill=(74, 58, 98))
    for k in range(14):
        a = k * 2 * math.pi / 14
        d.line([(ux + math.cos(a) * 20, uy + math.sin(a) * 20), (ux + math.cos(a) * 36, uy + math.sin(a) * 36)], fill=(110, 90, 140), width=3)


def g_clocktower(d, c):
    # The Clock Tower: a big brass clock face with hands, cogs below it,
    # a bell on the side, warm light.
    import math
    d.ellipse([-30, 290, 380, 400], fill=(122, 90, 54))
    cx, cy, R = 175, 140, 110
    d.ellipse([cx - R - 10, cy - R - 10, cx + R + 10, cy + R + 10], fill=(150, 112, 56))
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(239, 230, 207))
    for k in range(12):
        a = k * math.pi / 6
        d.line([(cx + math.cos(a) * (R - 16), cy + math.sin(a) * (R - 16)), (cx + math.cos(a) * (R - 4), cy + math.sin(a) * (R - 4))], fill=(74, 50, 32), width=6)
    d.line([(cx, cy), (cx + 58, cy - 40)], fill=(74, 50, 32), width=10)
    d.line([(cx, cy), (cx - 12, cy - 78)], fill=(74, 50, 32), width=7)
    d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=(184, 115, 51))
    def cog(x, y, r, col, teeth=10):
        for k in range(teeth):
            a = k * 2 * math.pi / teeth
            d.ellipse([x + math.cos(a) * r - r * 0.22, y + math.sin(a) * r - r * 0.22, x + math.cos(a) * r + r * 0.22, y + math.sin(a) * r + r * 0.22], fill=col)
        d.ellipse([x - r, y - r, x + r, y + r], fill=col)
        d.ellipse([x - r * 0.35, y - r * 0.35, x + r * 0.35, y + r * 0.35], fill=(74, 50, 32))
    cog(80, 300, 46, (200, 164, 90), 11)
    cog(160, 330, 30, (154, 163, 168), 9)
    cog(270, 305, 50, (184, 115, 51), 12)


def g_crayonvalley(d, c):
    # Crayon Valley: a drawn hill with a house and a tree, a big sun and
    # a row of crayons standing in front, on cream paper.
    import math
    d.rectangle([0, 0, 360, 360], fill=(244, 236, 214))
    d.ellipse([-80, 190, 280, 470], fill=(122, 190, 90))
    d.ellipse([140, 230, 460, 480], fill=(96, 170, 80))
    for k in range(40):
        x = 20 + k * 8
        d.line([(x, 300 + (k % 5) * 6), (x + 14, 262 + (k % 5) * 6)], fill=(70, 150, 70), width=3)
    sx, sy = 280, 70
    for k in range(12):
        a = k * math.pi / 6
        d.line([(sx + math.cos(a) * 48, sy + math.sin(a) * 48), (sx + math.cos(a) * 72, sy + math.sin(a) * 72)], fill=(242, 190, 60), width=7)
    d.ellipse([sx - 40, sy - 40, sx + 40, sy + 40], fill=(250, 214, 80))
    d.rectangle([90, 170, 170, 240], fill=(232, 122, 170))
    d.polygon([(80, 172), (130, 120), (180, 172)], fill=(224, 82, 74))
    d.rectangle([118, 202, 142, 240], fill=(138, 90, 52))
    d.rectangle([240, 190, 252, 250], fill=(138, 90, 52))
    for ox, oy in ((228, 170), (262, 168), (246, 146)):
        d.ellipse([ox - 24, oy - 24, ox + 24, oy + 24], fill=(70, 160, 80))
    cols = [(224, 82, 74), (240, 160, 48), (242, 214, 74), (88, 184, 88), (74, 138, 216), (154, 98, 200)]
    for k, col in enumerate(cols):
        x = 40 + k * 52
        d.rectangle([x, 300, x + 26, 350], fill=col)
        d.polygon([(x, 300), (x + 26, 300), (x + 13, 276)], fill=col)
        d.rectangle([x, 318, x + 26, 328], fill=(244, 236, 214))


def g_pumpkinpatch(d, c):
    # The Pumpkin Patch: a big ribbed pumpkin, smaller ones round it, a
    # corn stalk, a fence and a low orange sun.
    import math
    d.ellipse([-30, 262, 380, 400], fill=(92, 60, 36))
    d.ellipse([240, 40, 330, 130], fill=(248, 190, 96))
    def pumpkin(x, y, r, col):
        d.ellipse([x - r, y - r * 0.8, x + r, y + r * 0.8], fill=col)
        for k in (-0.55, -0.2, 0.2, 0.55):
            d.arc([x - r * (1 - abs(k) * 0.4) + k * r * 0.3, y - r * 0.8, x + r * (1 - abs(k) * 0.4) + k * r * 0.3, y + r * 0.8], 90, 270, fill=(190, 98, 28), width=3)
        d.rectangle([x - r * 0.1, y - r * 1.15, x + r * 0.1, y - r * 0.65], fill=(90, 122, 58))
    pumpkin(175, 250, 80, (232, 135, 42))
    pumpkin(78, 292, 44, (200, 102, 30))
    pumpkin(284, 298, 40, (240, 224, 184))
    for x in (30, 90, 150, 210, 270, 330):
        d.rectangle([x, 150, x + 8, 215], fill=(138, 90, 52))
    d.rectangle([0, 164, 360, 176], fill=(138, 90, 52))
    d.rectangle([0, 190, 360, 200], fill=(138, 90, 52))
    d.line([(310, 270), (310, 110)], fill=(138, 160, 74), width=8)
    for k in range(4):
        d.polygon([(310, 250 - k * 36), (352, 222 - k * 36), (314, 238 - k * 36)], fill=(138, 160, 74))
    d.ellipse([300, 120, 322, 175], fill=(224, 188, 74))


def g_hauntedmanor(d, c):
    # The Haunted Manor: a purple house with lit windows, a big moon, a
    # smiling ghost, a bat and a pumpkin lantern.
    import math
    d.rectangle([0, 0, 360, 360], fill=(60, 44, 100))
    d.ellipse([230, 30, 320, 120], fill=(250, 236, 180))
    d.rectangle([70, 140, 290, 300], fill=(106, 90, 130))
    d.polygon([(54, 144), (180, 70), (306, 144)], fill=(70, 54, 100))
    d.rectangle([250, 90, 276, 150], fill=(90, 74, 118))
    for x, y in ((96, 170), (150, 170), (206, 170), (96, 230), (206, 230)):
        d.rectangle([x, y, x + 36, y + 42], fill=(255, 208, 90))
        d.line([(x + 18, y), (x + 18, y + 42)], fill=(106, 90, 130), width=3)
    d.rectangle([150, 232, 200, 300], fill=(60, 44, 80))
    d.ellipse([-30, 290, 390, 420], fill=(46, 36, 72))
    gx, gy = 70, 100
    d.ellipse([gx - 34, gy - 40, gx + 34, gy + 20], fill=(238, 242, 255))
    d.rectangle([gx - 34, gy - 8, gx + 34, gy + 44], fill=(238, 242, 255))
    for k in range(4):
        d.ellipse([gx - 34 + k * 17, gy + 30, gx - 17 + k * 17, gy + 56], fill=(238, 242, 255))
    d.ellipse([gx - 16, gy - 14, gx - 6, gy - 2], fill=(20, 21, 42))
    d.ellipse([gx + 6, gy - 14, gx + 16, gy - 2], fill=(20, 21, 42))
    d.arc([gx - 12, gy - 2, gx + 12, gy + 14], 10, 170, fill=(20, 21, 42), width=3)
    bx, by = 290, 190
    d.ellipse([bx - 12, by - 10, bx + 12, by + 12], fill=(138, 90, 192))
    d.polygon([(bx - 10, by), (bx - 52, by - 18), (bx - 40, by + 14)], fill=(138, 90, 192))
    d.polygon([(bx + 10, by), (bx + 52, by - 18), (bx + 40, by + 14)], fill=(138, 90, 192))
    d.ellipse([60, 288, 130, 346], fill=(232, 135, 42))
    d.rectangle([92, 276, 100, 292], fill=(90, 122, 58))


def g_goldmine(d, c):
    # The Gold Mine: a timber-framed tunnel mouth, a cart of gold on rails,
    # a lantern and amber crystals.
    import math
    d.rectangle([0, 0, 360, 360], fill=(150, 122, 92))
    d.ellipse([-40, 300, 400, 420], fill=(196, 164, 124))
    d.rectangle([70, 60, 290, 300], fill=(62, 48, 36))
    d.rectangle([54, 52, 80, 300], fill=(122, 90, 54))
    d.rectangle([280, 52, 306, 300], fill=(122, 90, 54))
    d.rectangle([54, 40, 306, 70], fill=(90, 64, 38))
    for x in (54, 60, 66):
        d.line([(x, 52), (x, 300)], fill=(90, 64, 38), width=2)
    d.rectangle([150, 70, 156, 110], fill=(74, 74, 82))
    d.ellipse([136, 100, 170, 140], fill=(255, 208, 112))
    d.rectangle([40, 292, 320, 306], fill=(90, 90, 100))
    d.rectangle([40, 322, 320, 336], fill=(90, 90, 100))
    for x in range(50, 320, 34):
        d.rectangle([x, 286, x + 14, 344], fill=(106, 74, 44))
    d.rectangle([120, 218, 240, 280], fill=(74, 74, 82))
    d.ellipse([112, 188, 248, 244], fill=(224, 176, 48))
    for ox, oy in ((140, 196), (180, 188), (216, 200), (160, 210)):
        d.ellipse([ox - 14, oy - 10, ox + 14, oy + 10], fill=(246, 216, 112))
    for wx in (140, 220):
        d.ellipse([wx - 18, 268, wx + 18, 304], fill=(42, 42, 48))
    for x, y, h in ((270, 250, 70), (292, 262, 50), (252, 266, 40)):
        d.polygon([(x - 12, 300), (x, 300 - h - 40), (x + 12, 300)], fill=(240, 168, 56))


def g_frontiertown(d, c):
    # Frontier Town: a saloon front with a false top, a cactus, a wagon
    # wheel and a barrel on a dusty street under a big blue sky.
    import math
    d.rectangle([0, 0, 360, 360], fill=(138, 208, 240))
    d.ellipse([-40, 270, 400, 420], fill=(232, 196, 130))
    d.rectangle([60, 120, 300, 290], fill=(160, 120, 72))
    d.rectangle([48, 96, 312, 130], fill=(122, 90, 52))
    d.polygon([(130, 96), (180, 52), (230, 96)], fill=(122, 90, 52))
    d.rectangle([40, 204, 320, 220], fill=(122, 90, 52))
    for x in (90, 222):
        d.rectangle([x, 150, x + 44, 196], fill=(255, 224, 150))
        d.line([(x + 22, 150), (x + 22, 196)], fill=(122, 90, 52), width=3)
    d.rectangle([150, 224, 210, 290], fill=(90, 64, 38))
    for x in range(54, 310, 30):
        d.rectangle([x, 222, x + 6, 290], fill=(122, 90, 52))
    cx = 320
    d.rectangle([cx - 14, 190, cx + 14, 300], fill=(90, 154, 74))
    d.rectangle([cx - 44, 230, cx - 14, 244], fill=(74, 128, 64))
    d.rectangle([cx - 44, 200, cx - 30, 244], fill=(74, 128, 64))
    d.rectangle([cx + 14, 214, cx + 44, 228], fill=(74, 128, 64))
    d.rectangle([cx + 30, 184, cx + 44, 228], fill=(74, 128, 64))
    d.ellipse([22, 284, 82, 344], outline=(122, 90, 52), width=6)
    d.line([(52, 284), (52, 344)], fill=(122, 90, 52), width=4)
    d.line([(22, 314), (82, 314)], fill=(122, 90, 52), width=4)
    d.rectangle([248, 290, 298, 340], fill=(160, 120, 72))
    for y in (300, 320):
        d.rectangle([246, y, 300, y + 5], fill=(58, 58, 66))


def g_firesidelodge(d, c):
    # The Fireside Lodge: a log wall, a stone fireplace with a fire, an
    # armchair, a mug of cocoa and falling snow in the window.
    d.rectangle([0, 0, 360, 360], fill=(92, 62, 44))
    for y in range(0, 360, 36):
        d.rectangle([0, y, 360, y + 32], fill=(122, 84, 52))
        d.line([(0, y + 32), (360, y + 32)], fill=(70, 46, 30), width=3)
    d.rectangle([40, 40, 150, 140], fill=(36, 44, 86))
    d.rectangle([40, 40, 150, 140], outline=(210, 170, 110), width=8)
    d.line([(95, 40), (95, 140)], fill=(210, 170, 110), width=5)
    for x, y in ((60, 60), (120, 80), (80, 110), (130, 120), (100, 70)):
        d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(255, 255, 255))
    d.rectangle([190, 90, 330, 300], fill=(150, 142, 134))
    d.rectangle([210, 170, 310, 300], fill=(30, 22, 20))
    d.polygon([(260, 200), (234, 290), (286, 290)], fill=(255, 176, 64))
    d.polygon([(260, 236), (246, 290), (274, 290)], fill=(255, 226, 112))
    d.rectangle([180, 80, 340, 98], fill=(110, 102, 96))
    d.rectangle([36, 230, 150, 300], fill=(184, 74, 58))
    d.rectangle([28, 190, 60, 300], fill=(184, 74, 58))
    d.rectangle([48, 226, 140, 250], fill=(216, 168, 96))
    d.ellipse([160, 296, 214, 330], fill=(232, 220, 200))
    d.ellipse([166, 300, 208, 312], fill=(90, 52, 32))
    d.rectangle([20, 300, 340, 330], fill=(168, 120, 74))


def g_skislope(d, c):
    # The Ski Slope: a blue sky, white mountains, pines under snow, a
    # pair of skis in the snow, a red sled and an orange fence.
    d.rectangle([0, 0, 360, 360], fill=(168, 216, 248))
    d.polygon([(0, 220), (110, 90), (200, 200), (260, 120), (360, 220), (360, 360), (0, 360)], fill=(228, 238, 250))
    d.polygon([(110, 90), (140, 130), (110, 140), (86, 126)], fill=(255, 255, 255))
    d.rectangle([0, 250, 360, 360], fill=(248, 250, 255))
    d.line([(0, 330), (360, 330)], fill=(200, 216, 236), width=3)
    for x, h in ((50, 110), (300, 130), (330, 80)):
        d.polygon([(x - 36, 290), (x, 290 - h), (x + 36, 290)], fill=(63, 122, 74))
        d.polygon([(x - 26, 262), (x, 262 - h * 0.8), (x + 26, 262)], fill=(255, 255, 255))
        d.rectangle([x - 5, 290, x + 5, 310], fill=(138, 90, 52))
    d.rectangle([0, 292, 360, 318], fill=(240, 122, 42))
    for x in range(8, 360, 24):
        d.line([(x, 292), (x, 318)], fill=(216, 216, 224), width=3)
    d.polygon([(110, 150), (124, 150), (140, 300), (126, 300)], fill=(58, 138, 216))
    d.polygon([(136, 150), (150, 150), (156, 300), (142, 300)], fill=(216, 74, 58))
    d.rectangle([190, 250, 290, 280], fill=(216, 74, 58))
    d.rectangle([184, 282, 296, 290], fill=(138, 138, 146))
    d.line([(290, 262), (330, 250)], fill=(200, 176, 120), width=3)


GLYPHS = {
    'snow': g_snow, 'desert': g_desert, 'volcano': g_volcano, 'beach': g_beach,
    'candy': g_candy, 'glade': g_glade, 'autumn': g_autumn, 'cove': g_cove,
    'farm': g_farm, 'aurora': g_aurora, 'reef': g_reef, 'cavern': g_cavern,
    'city': g_city, 'sky': g_sky, 'moon': g_moon, 'toybox': g_toybox,
    'dino': g_dino,
    'suntemple': g_suntemple, 'moongarden': g_moongarden,
    'gingerbread': g_gingerbread, 'twinklemarket': g_twinklemarket,
    'lighthouse': g_lighthouse,
    'butterflyhouse': g_butterflyhouse,
    'rainforest': g_rainforest,
    'pandagrove': g_pandagrove,
    'lotuspond': g_lotuspond,
    'joust': g_joust,
    'dragonpeak': g_dragonpeak,
    'kitehill': g_kitehill,
    'bigtop': g_bigtop,
    'seasidefair': g_seasidefair,
    'speedway': g_speedway,
    'treehouse': g_treehouse,
    'campsite': g_campsite,
    'minigolf': g_minigolf,
    'aquarium': g_aquarium,
    'bakery': g_bakery,
    'trainstation': g_trainstation,
    'skatepark': g_skatepark,
    'bowlingalley': g_bowlingalley,
    'arcade': g_arcade,
    'hedgemaze': g_hedgemaze,
    'icerink': g_icerink,
    'swimmingpool': g_swimmingpool,
    'constructionsite': g_constructionsite,
    'skislope': g_skislope,
    'firesidelodge': g_firesidelodge,
    'frontiertown': g_frontiertown,
    'goldmine': g_goldmine,
    'hauntedmanor': g_hauntedmanor,
    'pumpkinpatch': g_pumpkinpatch,
    'crayonvalley': g_crayonvalley,
    'clocktower': g_clocktower,
    'kelpforest': g_kelpforest,
    'galleon': g_galleon,
}

for tid in IDS:
    img, d, c = base_scene(tid)
    GLYPHS[tid](d, c)
    rounded(img).resize((OUT, OUT), Image.LANCZOS).save(f'{ROOT}/assets/arenas/{tid}.png')

# Contact sheet: all sixteen, big and at 58pt.
pad = 12
cols = 8
rows = math.ceil(len(IDS) / cols)
sheet = Image.new('RGB', (cols * (S // 2 + pad) + pad, rows * (S // 2 + 70) + pad), (253, 246, 236))
sd = ImageDraw.Draw(sheet)
for i, tid in enumerate(IDS):
    r, cidx = divmod(i, cols)
    x = pad + cidx * (S // 2 + pad)
    y = pad + r * (S // 2 + 70)
    art = Image.open(f'{ROOT}/assets/arenas/{tid}.png')
    half = art.resize((S // 2, S // 2), Image.LANCZOS)
    sheet.paste(half, (x, y), half)
    small = art.resize((58, 58), Image.LANCZOS)
    sheet.paste(small, (x + S // 4 - 29, y + S // 2 + 4), small)
    sd.text((x + 2, y + S // 2 + 48), tid, fill=(29, 26, 46))
sheet.save('/tmp/themed-arenas-sheet.png')
print(f'wrote {len(IDS)} thumbnails + sheet')
