"""The first frame of every story clip: next to public/canvas/story/clip/name.mp4 it puts name.webp.
The site shows it in place of the clip until the clip starts (src/lib/canvas/clip.ts). The frame comes from the clip itself, at the same size,
so the swap cannot be seen. Added or replaced a clip: run this again.
    python3 scripts/canvas/first_frame.py          needs ffmpeg and Pillow
The same frame goes to story (the plain page) and to ser/t (the grid next to a close-up) if it is already there.
The same for the rental clips (public/canvas/rental). For the rail clips (public/canvas/video) the first frame is the photo of the sheet: it goes to img, thumb and m.
"""
import io
import subprocess
from pathlib import Path
from PIL import Image
from webp import CELL, REST, mid, save, scaled, sheet

ROOT = Path(__file__).resolve().parents[2] / 'public/canvas'

def first(p):
    """the first frame of clip p; colour is converted the same way the browser does it (BT.709)"""
    png = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=accurate_rnd+full_chroma_int,format=rgb24',
                          '-f', 'image2pipe', '-c:v', 'png', '-'], check=True, capture_output=True).stdout
    return Image.open(io.BytesIO(png)).convert('RGB')

if __name__ == '__main__':
    files = sorted([*(ROOT / 'story/clip').glob('*.mp4'), *(ROOT / 'rental').glob('*.mp4')])
    for p in files:
        im, name = first(p), f'{p.stem}.webp'
        save(im, p.with_suffix('.webp'), REST)
        if p.parent.name != 'clip': continue
        if (ROOT / 'story' / name).exists(): save(im, ROOT / 'story' / name, REST)
        if (ROOT / 'ser/t' / name).exists(): save(scaled(im, im.width * CELL / im.height, CELL), ROOT / 'ser/t' / name, REST)
    rail = sorted((ROOT / 'video').glob('*.mp4'))
    for p in rail: im = first(p); save(im, ROOT / 'img' / f'{p.stem}.webp', REST); sheet(im, f'{p.stem}.webp')
    if rail: mid()
    print(f'first frames: {len(files) + len(rail)}')
