"""Your own photos as WebP: from a folder of source .jpg files into public/canvas, in place of the placeholders.
    python3 scripts/canvas/webp.py photos          needs Pillow
The photos folder has the same subfolders and names as public/canvas: photos/img/0027.jpg, photos/story/0012.jpg. The folder itself is not in git.
Every sheet frame (img) also gets a thumbnail (thumb) and an 800 px wide copy for phones (m); which frames have one is written in src/lib/canvas/mid.ts.
Every series frame (ser) gets a small copy for the grid next to the close-up (ser/t).
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageOps

REPO = Path(__file__).resolve().parents[2]
ROOT = REPO / 'public/canvas'
# depth maps, masks and breakdown layers (depth, mask, fig, vol) are numbers per pixel, they are not handled here
DIRS = ['img', 'story', 'ser', 'rental', 'xl', 'close', 'piece']
# close-ups fill the whole screen and show skin texture: they get higher quality
QUALITY = {'close': 92, 'xl': 88}
REST = 84
# a sheet on a phone is at most 720 canvas pixels wide; frames that are no wider than MID get no copy
MID, THUMB, CELL = 800, 400, 320

def save(im, q, quality):
    q.parent.mkdir(parents=True, exist_ok=True)
    im.save(q, 'WEBP', quality=quality, method=6, icc_profile=im.info.get('icc_profile'))

def scaled(im, w, h):
    return im.resize((round(w), round(h)), Image.LANCZOS)

def sheet(im, name):
    """the thumbnail and the phone copy of a sheet frame"""
    save(scaled(im, im.width * THUMB / im.height, THUMB), ROOT / 'thumb' / name, REST)
    if im.width > MID: save(scaled(im, MID, im.height * MID / im.width), ROOT / 'm' / name, 88)
    else: (ROOT / 'm' / name).unlink(missing_ok=True)      # left from an earlier frame with this name

def one(job):
    src, p = job
    im, name = Image.open(p), p.relative_to(src).with_suffix('.webp')
    # cameras and phones store a photo sideways and note it in EXIF; the note does not survive into WebP, so we rotate it ourselves
    icc, im = im.info.get('icc_profile'), ImageOps.exif_transpose(im).convert('RGB')
    im.info['icc_profile'] = icc
    save(im, ROOT / name, QUALITY.get(name.parts[0], REST))
    if name.parts[0] == 'img': sheet(im, name.name)
    if name.parts[0] == 'ser': save(scaled(im, im.width * CELL / im.height, CELL), ROOT / 'ser/t' / name.name, REST)

def mid():
    """rewrites mid.ts from what is in the m folder"""
    ids = sorted(p.stem for p in (ROOT / 'm').glob('*.webp'))
    (REPO / 'src/lib/canvas/mid.ts').write_text(
        '// This list is written by scripts/canvas/webp.py: these frames have a phone copy, public/canvas/m, %d px wide.\nconst MID = new Set(%r.split(\' \'))\n' % (MID, ' '.join(ids))
        + '/** photo file for a rail sheet: small means a small screen, a smaller copy is enough for it */\n'
        + 'export const photo = (id: string, small: boolean) => `/canvas/${small && MID.has(id) ? \'m\' : \'img\'}/${id}.webp`\n', encoding='utf-8')
    return len(ids)

if __name__ == '__main__':
    src = Path(sys.argv[1])
    files = [p for d in DIRS for p in sorted((src / d).rglob('*.jpg'))]
    with ThreadPoolExecutor(os.cpu_count()) as t: list(t.map(one, [(src, p) for p in files]))
    print(f'photos {len(files)}, phone copies {mid()}')
