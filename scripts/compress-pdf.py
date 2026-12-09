#!/usr/bin/env python3
"""PDF 体积优化：把内嵌的位图按"看到多大"重新采样并转 JPEG，文字与矢量保持原样。

用法：
  python3 scripts/compress-pdf.py in.pdf out.pdf [--dpi 200] [--quality 82]

原则：
  * 只动位图，文字/矢量/链接/书签不碰，打印分辨率按实际显示尺寸算，肉眼看不出差别；
  * 转 JPEG 后仍保留原有 SMask（透明蒙版），圆头像不会被改成方块；
  * 只有变小的图才替换，否则保留原图。
"""
from __future__ import annotations

import argparse
import sys

import pymupdf

MIN_BYTES = 24 * 1024  # 小于这个体积的图（二维码、小图标）不值得动


def image_boxes(doc, xref):
    """这张图在所有页面上的显示尺寸（pt），取最大的一处。"""
    best = 0.0
    for page in doc:
        for info in page.get_image_info(xrefs=True):
            if info.get("xref") == xref:
                r = pymupdf.Rect(info["bbox"])
                best = max(best, max(r.width, r.height))
    return best


def compress(src, dst, max_dpi, quality, verbose=True):
    doc = pymupdf.open(src)
    before = len(open(src, "rb").read())
    touched = []

    for page in doc:
        for img in page.get_images(full=True):
            xref, smask = img[0], img[1]
            try:
                raw = doc.xref_stream_raw(xref) or b""
            except Exception:
                continue
            if len(raw) < MIN_BYTES:
                continue

            try:
                pix = pymupdf.Pixmap(doc, xref)
            except Exception:
                continue
            if pix.alpha or pix.n not in (1, 3):  # 带 alpha 的交给 SMask 处理，避免糊掉蒙版
                if pix.n not in (1, 3):
                    continue

            width_pt = image_boxes(doc, xref)
            scale = 1.0
            if width_pt > 1 and pix.width / (width_pt / 72.0) > max_dpi:
                scale = (max_dpi * width_pt / 72.0) / pix.width
                target_w = max(24, round(pix.width * scale))
                target_h = max(24, round(pix.height * scale))
                pix = pymupdf.Pixmap(pix, target_w, target_h)

            jpeg = pix.tobytes("jpeg", jpg_quality=quality)
            if len(jpeg) >= len(raw) * 0.9:
                continue

            doc.update_stream(xref, jpeg, compress=False)
            doc.xref_set_key(xref, "Filter", "/DCTDecode")
            doc.xref_set_key(xref, "Width", str(pix.width))
            doc.xref_set_key(xref, "Height", str(pix.height))
            doc.xref_set_key(xref, "BitsPerComponent", "8")
            doc.xref_set_key(xref, "ColorSpace", "/DeviceGray" if pix.n == 1 else "/DeviceRGB")
            if doc.xref_get_key(xref, "DecodeParms")[0] != "null":
                doc.xref_set_key(xref, "DecodeParms", "null")
            if smask:
                doc.xref_set_key(xref, "SMask", f"{smask} 0 R")
            touched.append((xref, len(raw), len(jpeg), pix.width, pix.height))

    doc.save(dst, garbage=4, deflate=True, clean=True)
    doc.close()
    after = len(open(dst, "rb").read())
    if verbose:
        for xref, b, a, w, h in touched:
            print(f"  xref {xref}: {b / 1024:.0f} KB -> {a / 1024:.0f} KB ({w}x{h})")
        print(f"{src}: {before / 1048576:.2f} MB -> {after / 1048576:.2f} MB")
    return before, after


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--dpi", type=int, default=200)
    ap.add_argument("--quality", type=int, default=82)
    a = ap.parse_args()
    compress(a.src, a.dst, a.dpi, a.quality)
    return 0


if __name__ == "__main__":
    sys.exit(main())
