# python3 compose.py in.rgba W H out.webp  -> colour bled under the transparent parts, WebP with alpha
import sys, numpy as np
from PIL import Image, ImageFilter
src, W, H, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
a = np.fromfile(src, np.uint8).reshape(H, W, 4)
al = a[..., 3:].astype(np.float32) / 255
rgb = a[..., :3].astype(np.float32)
num = np.asarray(Image.fromarray((rgb * al).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), np.float32)
den = np.asarray(Image.fromarray((al[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), np.float32)[..., None] / 255
fill = np.where(den > 0.02, num / np.maximum(den, 0.02), 225)
res = np.where(al > 0.02, rgb, np.clip(fill, 0, 255)).astype(np.uint8)
Image.fromarray(np.dstack([res, a[..., 3]]), 'RGBA').save(out, quality=88, alpha_quality=90, method=6, exact=True)
