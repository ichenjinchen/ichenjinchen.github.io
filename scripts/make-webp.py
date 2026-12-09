"""为 images/ 下的 png/jpg 生成同名 .webp（站内 site.js 会把 /images/*.png|jpg 改写成 .webp）。

- 只新增 .webp，原始图片字节不动，质量无损回退。
- 长边上限 1400px，quality=80，method=6（压缩率与速度平衡）。
- 已存在且比原图新的 .webp 跳过。
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
IMG_DIR = os.path.join(os.path.dirname(ROOT), "images")
MAX_EDGE = 1400
QUALITY = 80

created = skipped = 0
saved_bytes = 0
for dirpath, _dirnames, filenames in os.walk(IMG_DIR):
    for name in filenames:
        ext = os.path.splitext(name)[1].lower()
        if ext not in (".png", ".jpg", ".jpeg"):
            continue
        src = os.path.join(dirpath, name)
        dst = os.path.splitext(src)[0] + ".webp"
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            skipped += 1
            continue
        try:
            im = Image.open(src)
            im = im.convert("RGBA") if im.mode in ("RGBA", "LA", "P") else im.convert("RGB")
            im.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
            if im.mode == "RGBA":
                bg = Image.new("RGB", im.size, (255, 255, 255))
                bg.paste(im, mask=im.getchannel("A"))
                im = bg
            im.save(dst, "WEBP", quality=QUALITY, method=6)
            created += 1
            saved_bytes += os.path.getsize(src) - os.path.getsize(dst)
        except Exception as exc:  # noqa: BLE001
            print("skip", src, exc)

print(f"生成 {created} 个 webp，跳过 {skipped} 个，节省约 {saved_bytes/1048576:.1f} MB 传输")
