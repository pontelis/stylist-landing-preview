# Garment masks for the look breakdowns (public/canvas/mask): Segment Anything (ViT-B, quantised ONNX) with hand-placed points.
# For every frame: up to three garments, each goes into its own channel of an RGB PNG (R, G, B = channel 0, 1, 2).
# Every garment is cut on its own crop of the frame (its box plus a margin), so even a small thing gets the model's full resolution.
# Usage, from a script of your own: put the two model files in models/, then
#   run({'0047': {0: {'box': (.05, .4, .95, 1), 'pos': [(.16, .78)], 'neg': [(.5, .3)]}}})      all numbers are shares of the frame
import sys, numpy as np, onnxruntime as ort
from PIL import Image, ImageFilter, ImageOps
IMG, OUT = sys.argv[1], sys.argv[2]      # folder with .jpg frames, folder for the masks
so = ort.SessionOptions(); so.intra_op_num_threads = 4
enc = ort.InferenceSession('models/vit_b-encoder-quant.onnx', so, providers=['CPUExecutionProvider'])
dec = ort.InferenceSession('models/vit_b-decoder-quant.onnx', so, providers=['CPUExecutionProvider'])
MEAN = np.array([123.675, 116.28, 103.53], np.float32); STD = np.array([58.395, 57.12, 57.375], np.float32)
PAD = 0.18      # margin around the garment's box, in shares of the box

def embed(im):
    W, H = im.size; k = 1024 / max(W, H); w, h = round(W * k), round(H * k)
    a = (np.asarray(im.resize((w, h), Image.BICUBIC), np.float32) - MEAN) / STD
    x = np.zeros((1024, 1024, 3), np.float32); x[:h, :w] = a
    return enc.run(None, {'x': x.transpose(2, 0, 1)[None]})[0], k

def mask(emb, k, W, H, pos, neg, box):
    # points are in pixels of the crop; labels: 1 this garment, 0 not it, 2 and 3 the corners of the box
    pts = [(x, y, 1) for x, y in pos] + [(x, y, 0) for x, y in neg] + [(box[0], box[1], 2), (box[2], box[3], 3)]
    c = np.array([[p[0] * k, p[1] * k] for p in pts], np.float32)[None]; l = np.array([p[2] for p in pts], np.float32)[None]
    _, iou, low = dec.run(None, {'image_embeddings': emb, 'point_coords': c, 'point_labels': l,
                                 'mask_input': np.zeros((1, 1, 256, 256), np.float32), 'has_mask_input': np.zeros(1, np.float32),
                                 'orig_im_size': np.array([H, W], np.float32)})
    # this decoder export crops its full-size mask as if every image were 1024x684, so the full-size output is wrong for other shapes:
    # take the 256x256 logits of the padded square, upscale, cut the image part out and bring it to the crop size here
    sq = Image.fromarray(low[0, 0].astype(np.float32), 'F').resize((1024, 1024), Image.BICUBIC)
    m = np.asarray(sq.crop((0, 0, round(W * k), round(H * k))).resize((W, H), Image.BICUBIC))
    return m > 0, float(iou.ravel()[0])

def keep(b, seeds):
    # only what is connected to the points put on the garment stays: stray islands elsewhere in the frame go
    m = Image.fromarray((b * 255).astype(np.uint8)); s = Image.new('L', m.size, 0)
    for x, y in seeds: s.paste(255, (int(x) - 3, int(y) - 3, int(x) + 4, int(y) + 4))
    s = Image.fromarray(np.minimum(np.asarray(s), np.asarray(m))); n = -1
    while True:
        s = Image.fromarray(np.minimum(np.asarray(s.filter(ImageFilter.MaxFilter(7))), np.asarray(m)))
        c = int(np.asarray(s, np.uint32).sum())
        if c == n: return np.asarray(s) > 127
        n = c

def step(b, grow, plus):
    # one pixel of growing or shrinking; a plus-shaped and a square neighbourhood take turns, so the reach is an octagon, not a square with its blocky corners
    a = np.pad(b if grow else ~b, 1)
    o = a[1:-1, 1:-1] | a[:-2, 1:-1] | a[2:, 1:-1] | a[1:-1, :-2] | a[1:-1, 2:]
    if not plus: o = o | a[:-2, :-2] | a[:-2, 2:] | a[2:, :-2] | a[2:, 2:]
    return o if grow else ~o

def clean(b, seeds, close):
    # close slits (a braid or a strap lying over the garment) and pinholes, drop islands, round the stair-steps of the model's grid, soften the edge by a pixel
    for grow in (True, False) if close else ():
        for i in range(close // 2): b = step(b, grow, i % 2)
    im = Image.fromarray((b * 255).astype(np.uint8))
    im = im.filter(ImageFilter.GaussianBlur(2.2)).point(lambda v: 255 if v > 127 else 0)
    im = Image.fromarray((keep(np.asarray(im) > 127, seeds) * 255).astype(np.uint8))
    return im.filter(ImageFilter.GaussianBlur(1.0))

def run(jobs, only=None):
    for name, chans in jobs.items():
        if only and name not in only: continue
        im = ImageOps.exif_transpose(Image.open(f'{IMG}/{name}.jpg')).convert('RGB'); W, H = im.size
        out = [Image.new('L', (W, H), 0)] * 3; info = []
        for ch, spec in chans.items():
            px = lambda p: [(u * W, v * H) for u, v in p]
            bx = px([spec['box'][:2], spec['box'][2:]]); bw, bh = bx[1][0] - bx[0][0], bx[1][1] - bx[0][1]
            X0, Y0 = max(0, round(bx[0][0] - bw * PAD)), max(0, round(bx[0][1] - bh * PAD)); X1, Y1 = min(W, round(bx[1][0] + bw * PAD)), min(H, round(bx[1][1] + bh * PAD))
            part = im.crop((X0, Y0, X1, Y1)); w, h = part.size; emb, k = embed(part)
            loc = lambda p: [(x - X0, y - Y0) for x, y in px(p)]
            b, iou = mask(emb, k, w, h, loc(spec['pos']), loc(spec.get('neg', ())), (*loc([spec['box'][:2]])[0], *loc([spec['box'][2:]])[0]))
            # 'cut': rectangles (shares of the frame) that are never this garment, for a neighbour the model keeps gluing to it
            full = np.zeros((H, W), bool); full[Y0:Y1, X0:X1] = b
            for c in spec.get('cut', ()): full[round(c[1] * H):round(c[3] * H), round(c[0] * W):round(c[2] * W)] = False
            out[ch] = clean(full, px(spec['pos']), spec.get('close', 9)); info.append(f'ch{ch} {np.asarray(out[ch]).mean() / 2.55:.1f}% iou {iou:.2f}')
        Image.merge('RGB', out).save(f'{OUT}/{name}.png')
        # check pictures: the frame with each garment tinted, and each garment alone on paper, as the page lifts it
        a = np.asarray(im, np.float32); tint = [(255, 60, 60), (60, 220, 60), (70, 110, 255)]; t = a.copy(); cuts = []
        for ch in chans:
            m = np.asarray(out[ch], np.float32)[..., None] / 255; t = t * (1 - 0.55 * m) + np.array(tint[ch], np.float32) * 0.55 * m
            cuts.append(Image.fromarray((a * m + np.array([243, 241, 236], np.float32) * (1 - m)).astype(np.uint8)))
        hh = 900; row = [Image.fromarray(t.astype(np.uint8))] + cuts
        sheet = Image.new('RGB', (sum(W * hh // H + 8 for _ in row), hh), 'white')
        for i, r in enumerate(row): sheet.paste(r.resize((W * hh // H, hh), Image.LANCZOS), (i * (W * hh // H + 8), 0))
        sheet.save(f'{OUT}/check-{name}.jpg', quality=88)
        print(name, (W, H), '; '.join(info), flush=True)
