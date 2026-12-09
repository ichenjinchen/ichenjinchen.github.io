#!/usr/bin/env bash
# 从已构建的 _site 生成幻灯片版 PDF（16:9，9 页），写入 _site/files/。
# 依赖本机 Google Chrome 与 python3（只用标准库起静态服务器）。
#
# 用法：bash scripts/build-slides-pdf.sh
# 环境变量：SITE_DIR（默认 _site）、OUT（默认 _site/files/resume-slides.pdf）、PORT（默认自动）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE_DIR="${SITE_DIR:-$ROOT/_site}"
PORT="${PORT:-0}"
if [[ "$PORT" == "0" ]]; then
  for candidate in $(seq 4600 4700); do
    if ! lsof -iTCP:"$candidate" -sTCP:LISTEN >/dev/null 2>&1; then PORT="$candidate"; break; fi
  done
fi
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUT="${OUT:-$SITE_DIR/files/resume-slides.pdf}"
SRC_PAGE="files/resume-slides.html"

if [[ ! -d "$SITE_DIR" ]]; then
  echo "找不到 $SITE_DIR，请先运行 jekyll build" >&2
  exit 1
fi
if [[ ! -x "$CHROME" ]]; then
  echo "找不到 Chrome：$CHROME" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
SERVER_LOG="$(mktemp -t slides-pdf-server.XXXXXX)"
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$SITE_DIR" >"$SERVER_LOG" 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT

for _ in $(seq 1 40); do
  if curl -sf "http://127.0.0.1:$PORT/$SRC_PAGE" >/dev/null; then break; fi
  sleep 0.25
done

echo "==> 等待幻灯片渲染完成"
WORK="$(mktemp -d -t slides-pdf.XXXXXX)"
trap 'kill "$SERVER_PID" 2>/dev/null || true; rm -rf "$WORK"' EXIT

# 幻灯片数据是 load 之后异步取 Supabase 渲染的，必须先抓到渲染完成的 DOM 再打印。
for attempt in 1 2 3; do
  "$CHROME" --headless=old --disable-gpu --user-data-dir="$WORK/dump-profile" --virtual-time-budget=20000 \
    --dump-dom "http://127.0.0.1:$PORT/$SRC_PAGE?cb=$(date +%s)" >"$WORK/rendered.html" 2>/dev/null
  if grep -q 'data-slides-settled' "$WORK/rendered.html"; then break; fi
  echo "第 $attempt 次抓取未完成，重试…"
  sleep 1
done

mkdir -p "$SITE_DIR/_print"
python3 - "$WORK/rendered.html" "$SITE_DIR/_print/slides.html" "$SITE_DIR/_print" <<'PY'
import base64, mimetypes, os, re, sys, urllib.request

src, dst, outdir = sys.argv[1:4]
html = open(src, encoding="utf-8").read()
if "data-slides-settled" not in html:
    raise SystemExit("幻灯片没有渲染完成：未找到 data-slides-settled")
html = re.sub(r"<script\b[^>]*>.*?</script>", "", html, flags=re.S | re.I)

site_dir = os.path.dirname(outdir)
cache = {}

def to_data_uri(url):
    if url in cache:
        return cache[url]
    data = None
    ctype = ""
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
PRINT_PROFILE="$(mktemp -d -t slides-pdf-profile.XXXXXX)"
trap 'kill "$SERVER_PID" 2>/dev/null || true; rm -rf "$WORK" "$PRINT_PROFILE"' EXIT
sleep 1
"$CHROME" \
  --headless=old \
  --disable-gpu \
  --user-data-dir="$PRINT_PROFILE" \
  --no-pdf-header-footer \
  --run-all-compositor-stages-before-draw \
  --virtual-time-budget=15000 \
  --print-to-pdf="$OUT" \
  "http://127.0.0.1:$PORT/_print/slides.html" 2>/dev/null
rm -rf "$SITE_DIR/_print"

if [[ ! -s "$OUT" ]]; then
  echo "幻灯片 PDF 生成失败" >&2
  cat "$SERVER_LOG" >&2
  exit 1
fi

# 幻灯片里的配图是整页大图，Chrome 会存成超大 PNG；按显示尺寸重采样成 JPEG，肉眼无差
if python3 "$ROOT/scripts/compress-pdf.py" "$OUT" "$OUT.opt" --dpi 220 --quality 86 2>/dev/null; then
  mv "$OUT.opt" "$OUT"
else
  rm -f "$OUT.opt"
  echo "!! 体积优化失败，保留原始 PDF" >&2
fi

PAGES="$(python3 - "$OUT" <<'PY'
import sys
try:
    import pymupdf
    print(pymupdf.open(sys.argv[1]).page_count)
except Exception:
    print(0)
PY
)"
BYTES="$(wc -c <"$OUT" | tr -d ' ')"
GENERATED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# 把幻灯片的页数/体积/生成时间并进 resume-pdf.json，页面上的「9 页 · 更新于 …」读的就是这里
python3 - "$SITE_DIR/files/resume-pdf.json" "$(basename "$OUT")" "$PAGES" "$BYTES" "$GENERATED_AT" <<'PYMETA'
import json, os, sys
path, name, pages, size, generated = sys.argv[1:6]
data = {}
if os.path.exists(path):
    try:
        data = json.load(open(path, encoding="utf-8"))
    except Exception:
        data = {}
data.update({
    "slidesFile": name,
    "slidesPages": int(pages),
    "slidesBytes": int(size),
    "slidesGeneratedAt": generated,
})
json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PYMETA

echo "==> 完成：${OUT}（${PAGES} 页，$((BYTES / 1024)) KB）"
