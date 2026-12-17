"""
Paint ONE battlefield's shop picture, without rewriting the others.

    python3 one-art.py <id> [<out-dir>]

assets/arenas/make-themed-art.py repaints every picture each time it is
run, and writes them straight into the repo. With two people building
battlefields in the same checkout that means each run rewrites the
other's files (and, with a different Pillow, every byte of all of them).
This loads the generator's own functions (everything above its final
loop), paints the one id asked for, and writes:

    <out-dir>/<id>.png        174x174, exactly what the game ships
    <out-dir>/<id>-sheet.png  the picture at 4x beside itself at 58pt,
                              the size the Inventory draws it

<out-dir> defaults to the repo's assets/arenas/ (the real place); pass a
scratch folder to look before you write.
"""
import sys
from PIL import Image

ROOT = '/home/user/Dice-battles-'
tid = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else f'{ROOT}/assets/arenas'

src = open(f'{ROOT}/assets/arenas/make-themed-art.py').read()
# The generator names the published checkout itself. Point it at the same
# copy this tool works on, or a battlefield that exists only in a second
# working copy is looked up in the published game and not found.
import re
src = re.sub(r"^ROOT = '.*'$", 'ROOT = %r' % ROOT, src, count=1, flags=re.M)
cut = src.index('\nfor tid in IDS:')
scope = {}
exec(compile(src[:cut], 'make-themed-art.py', 'exec'), scope)
if tid not in scope['GLYPHS']:
    sys.exit(f'{tid} has no glyph in GLYPHS (make-themed-art.py)')
if tid not in scope['IDS']:
    sys.exit(f'{tid} is not in IDS (make-themed-art.py)')

img, d, c = scope['base_scene'](tid)
scope['GLYPHS'][tid](d, c)
S_, OUT_ = scope['S'], scope['OUT']
art = scope['rounded'](img).resize((OUT_, OUT_), Image.LANCZOS)
art.save(f'{out}/{tid}.png')

sheet = Image.new('RGB', (OUT_ * 4 + 58 + 36, OUT_ * 4 + 24), (253, 246, 236))
big = art.resize((OUT_ * 4, OUT_ * 4), Image.LANCZOS)
sheet.paste(big, (12, 12), big)
small = art.resize((58, 58), Image.LANCZOS)
sheet.paste(small, (OUT_ * 4 + 24, 12), small)
sheet.save(f'{out}/{tid}-sheet.png')

import colorsys
raw = art.convert('RGB').resize((64, 64)).tobytes()
px = [(raw[i], raw[i + 1], raw[i + 2]) for i in range(0, len(raw), 3)]
v = [colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)[2] for r, g, b in px]
mean = sum(v) / len(v)
dark = sum(1 for x in v if x < 0.32) / len(v)
print(f'{out}/{tid}.png  {art.size[0]}x{art.size[1]}  brightness {mean:.2f} (want >= 0.42)  {dark:.0%} in shadow (want <= 45%)')
