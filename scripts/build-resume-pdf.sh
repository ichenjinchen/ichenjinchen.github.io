#!/usr/bin/env bash
# 从已构建的 _site 生成简历 PDF（A4，白底），并写入 _site/files/。
# 依赖本机 Google Chrome 与 python3（只用标准库起静态服务器）。
#
# 用法：bash scripts/build-resume-pdf.sh            # 标准版（2 页）
#       FULL=1 bash scripts/build-resume-pdf.sh     # 完整版（标准版 + 获奖总览 + 全量明细）
# 环境变量：SITE_DIR（默认 _site）、OUT（默认按版本自动）、PORT（默认自动）、FULL（0/1）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE_DIR="${SITE_DIR:-$ROOT/_site}"
PORT="${PORT:-0}"
if [[ "$PORT" == "0" ]]; then
  # 让内核直接分配空闲端口。逐个探测 /dev/tcp 的写法在本机会一直判定"可用"，
  # PORT 停在 0，Chrome 抓不到页面，最终报"未找到 data-resume-ready"。
  PORT="$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')"
fi
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
FULL="${FULL:-0}"
if [[ "$FULL" == "1" ]]; then
  OUT="${OUT:-$SITE_DIR/files/resume-jinchen-chen-full.pdf}"
  PAGE_QUERY="print=1&full=1"
  echo "==> 生成完整版（含附件）"
else
  OUT="${OUT:-$SITE_DIR/files/resume-jinchen-chen.pdf}"
  PAGE_QUERY="print=1"
fi

if [[ ! -d "$SITE_DIR" ]]; then
  echo "找不到 $SITE_DIR，请先运行 jekyll build" >&2
  exit 1
fi
if [[ ! -x "$CHROME" ]]; then
  echo "找不到 Chrome：$CHROME" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
SERVER_LOG="$(mktemp -t resume-pdf-server.XXXXXX)"
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$SITE_DIR" >"$SERVER_LOG" 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT

for _ in $(seq 1 40); do
  if curl -sf "http://127.0.0.1:$PORT/resume/" >/dev/null; then break; fi
  sleep 0.25
done
curl -sf "http://127.0.0.1:$PORT/resume/" >/dev/null || {
  echo "静态服务器没起来（端口 $PORT），先看 $SERVER_LOG" >&2
  exit 1
}

echo "==> 等待简历渲染完成"
WORK="$(mktemp -d -t resume-pdf.XXXXXX)"
trap 'kill "$SERVER_PID" 2>/dev/null || true; rm -rf "$WORK"' EXIT

# 先把「生成时间」写进 resume-pdf.json：PDF 页脚读的就是这个值，
# 等打印完再写的话，页脚会显示上一次构建的时间。
GENERATED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
python3 - "$SITE_DIR/files/resume-pdf.json" "$GENERATED_AT" <<'PY'
import json, os, sys
path, generated = sys.argv[1:3]
data = {}
if os.path.isfile(path):
    try:
        data = json.load(open(path, encoding="utf-8"))
    except Exception:
        data = {}
if os.environ.get("FULL") == "1":
    data["fullGeneratedAt"] = generated
else:
    data["file"] = "resume-jinchen-chen.pdf"
    data["generatedAt"] = generated
json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY

# 先把渲染完成后的 DOM 抓下来，去掉脚本后再打印：
# Chrome 的 --print-to-pdf 在 load 事件就会出图，而简历数据是 load 之后异步取的，
# 直接打印会只得到“正在生成简历…”的空页。
for attempt in 1 2 3; do
  "$CHROME" --headless=old --disable-gpu --user-data-dir="$WORK/dump-profile" --virtual-time-budget=20000 \
    --dump-dom "http://127.0.0.1:$PORT/resume/?${PAGE_QUERY}&cb=$(date +%s)" >"$WORK/rendered.html" 2>/dev/null
  if grep -q "data-resume-ready" "$WORK/rendered.html"; then break; fi
  echo "第 $attempt 次抓取未完成，重试…"
  sleep 1
done

mkdir -p "$SITE_DIR/_print"
python3 - "$WORK/rendered.html" "$SITE_DIR/_print/resume.html" "$SITE_DIR/_print" <<'PY'
import os, re, sys, urllib.request
src, dst, outdir = sys.argv[1:4]
html = open(src, encoding="utf-8").read()
if "data-resume-ready" not in html:
    raise SystemExit("简历没有渲染完成：未找到 data-resume-ready")
html = re.sub(r"<script\b[^>]*>.*?</script>", "", html, flags=re.S | re.I)

# 头像等图片直接内联成 data URI：打印时不再依赖网络与图片加载时序
import base64, mimetypes
site_dir = os.path.dirname(outdir)
cache = {}
def to_data_uri(url):
    if url in cache:
        return cache[url]
    data = None
    try:
        if url.startswith(("http://", "https://")):
            with urllib.request.urlopen(url, timeout=15) as resp:
                data = resp.read()
                ctype = resp.headers.get("Content-Type", "").split(";")[0]
        else:
            path = os.path.join(site_dir, url.split("?")[0].lstrip("/"))
            if os.path.isfile(path):
                data = open(path, "rb").read()
                ctype = mimetypes.guess_type(path)[0]
    except Exception:
        data = None
    if not data:
        cache[url] = None
        return None
    ctype = ctype or "image/png"
    cache[url] = "data:%s;base64,%s" % (ctype, base64.b64encode(data).decode())
    return cache[url]

def localize(match):
    tag, url = match.group(0), match.group(1)
    uri = to_data_uri(url)
    return tag.replace(url, uri) if uri else tag

html = re.sub(r'<img\b[^>]*?src="([^"]+)"[^>]*>', localize, html, flags=re.I)
open(dst, "w", encoding="utf-8").write(html)
PY

echo "==> 输出 PDF"
# 独立 user-data-dir：紧接上一次 headless 进程运行时复用默认 profile 会偶发拿到未解码的图片
PRINT_PROFILE="$(mktemp -d -t resume-pdf-profile.XXXXXX)"
trap 'kill "$SERVER_PID" 2>/dev/null || true; rm -rf "$WORK" "$PRINT_PROFILE"' EXIT
# 等上一步 --dump-dom 的 Chrome 彻底退出：两个 headless 实例并行时，打印进程偶发拿不到已解码的图片
sleep 1
curl -sf "http://127.0.0.1:$PORT/_print/resume.html" >/dev/null || true
"$CHROME" \
  --headless=old \
  --disable-gpu \
  --user-data-dir="$PRINT_PROFILE" \
  --no-pdf-header-footer \
  --run-all-compositor-stages-before-draw \
  --virtual-time-budget=15000 \
  --print-to-pdf="$OUT" \
  "http://127.0.0.1:$PORT/_print/resume.html" 2>/dev/null
rm -rf "$SITE_DIR/_print"

if [[ ! -s "$OUT" ]]; then
  echo "PDF 生成失败" >&2
  cat "$SERVER_LOG" >&2
  exit 1
fi

# Chrome 打印会把照片原样内嵌（PNG 不压缩），按实际显示尺寸重采样成 JPEG：文字层与矢量完全不动
if python3 "$ROOT/scripts/compress-pdf.py" "$OUT" "$OUT.opt" --dpi 300 --quality 88 2>/dev/null; then
  mv "$OUT.opt" "$OUT"
else
  rm -f "$OUT.opt"
  echo "!! 体积优化失败，保留原始 PDF" >&2
fi

PAGES="$(python3 - "$OUT" <<'PY'
import re, sys
try:
    import pymupdf
    print(pymupdf.open(sys.argv[1]).page_count)
except Exception:
    raw = open(sys.argv[1], "rb").read()
    print(len(re.findall(rb"/Type\s*/Page[^s]", raw)))
PY
)"
BYTES="$(wc -c <"$OUT" | tr -d ' ')"

python3 - "$SITE_DIR/files/resume-pdf.json" "$PAGES" "$BYTES" "$GENERATED_AT" "$FULL" <<'PY'
import json, os, sys
path, pages, size, generated, full = sys.argv[1:6]
data = {}
if os.path.isfile(path):
    try:
        data = json.load(open(path, encoding="utf-8"))
    except Exception:
        data = {}
if full == "1":
    data.update({
        "fullFile": "resume-jinchen-chen-full.pdf",
        "fullPages": int(pages),
        "fullBytes": int(size),
        "fullGeneratedAt": generated,
    })
else:
    data.update({
        "file": "resume-jinchen-chen.pdf",
        "pages": int(pages),
        "bytes": int(size),
        "generatedAt": generated,
    })
json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY

echo "==> 完成：${OUT}（${PAGES} 页，$((BYTES / 1024)) KB）"
