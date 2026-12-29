# Depth maps for the sheets (public/canvas/depth): Depth Anything V2 Small, 518x518 input, normalised by the 1..99.5 percentile, blur 1.2.
#   python3 scripts/canvas/depth.py photos/img public/canvas/depth [frame ...]
# Needs numpy, Pillow, onnxruntime and the model exported to ONNX as models/da2s.onnx.
import sys, os, numpy as np, onnxruntime as ort
from PIL import Image, ImageFilter, ImageOps
src_dir, out_dir = sys.argv[1], sys.argv[2]
so = ort.SessionOptions(); so.intra_op_num_threads = 4
sess = ort.InferenceSession('models/da2s.onnx', so, providers=['CPUExecutionProvider'])
name = sess.get_inputs()[0].name
mean = np.array([0.485, 0.456, 0.406], np.float32); std = np.array([0.229, 0.224, 0.225], np.float32)
for f in sorted(os.listdir(src_dir)):
    if not f.endswith('.jpg') or (len(sys.argv) > 3 and f[:-4] not in sys.argv[3:]): continue
    im = ImageOps.exif_transpose(Image.open(os.path.join(src_dir, f))).convert('RGB'); W, H = im.size
    a = np.asarray(im.resize((518, 518), Image.BICUBIC), np.float32) / 255.
    d = sess.run(None, {name: ((a - mean) / std).transpose(2, 0, 1)[None]})[0][0].astype(np.float32)
    lo, hi = np.percentile(d, 1), np.percentile(d, 99.5)
    d = np.clip((d - lo) / (hi - lo), 0, 1)
    out = Image.fromarray((d * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.2))
    out.save(os.path.join(out_dir, f), quality=88); print(f, out.size, flush=True)
