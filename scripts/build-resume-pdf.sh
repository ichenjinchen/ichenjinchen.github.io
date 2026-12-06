#!/usr/bin/env bash
# 从已构建的 _site 生成简历 PDF（A4，白底），并写入 _site/files/。
# 依赖本机 Google Chrome 与 python3（只用标准库起静态服务器）。
#
# 用法：bash scripts/build-resume-pdf.sh
# 环境变量：SITE_DIR（默认 _site）、OUT（默认 _site/files/resume-jinchen-chen.pdf）、PORT（默认 4123）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE_DIR="${SITE_DIR:-$ROOT/_site}"
PORT="${PORT:-0}"
if [[ "$PORT" == "0" ]]; then
  for candidate in $(seq 4500 4600); do
    if ! lsof -iTCP:"$candidate" -sTCP:LISTEN >/dev/null 2>&1; then PORT="$candidate"; break; fi
  done
fi
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUT="${OUT:-$SITE_DIR/files/resume-jinchen-chen.pdf}"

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

echo "==> 等待简历渲染完成"
WORK="$(mktemp -d -t resume-pdf.XXXXXX)"
trap 'kill "$SERVER_PID" 2>/dev/null || true; rm -rf "$WORK"' EXIT

# 先把渲染完成后的 DOM 抓下来，去掉脚本后再打印：
# Chrome 的 --print-to-pdf 在 load 事件就会出图，而简历数据是 load 之后异步取的，
# 直接打印会只得到“正在生成简历…”的空页。
for attempt in 1 2 3; do
  "$CHROME" --headless=old --disable-gpu --virtual-time-budget=20000 \
    --dump-dom "http://127.0.0.1:$PORT/resume/?print=1" >"$WORK/rendered.html" 2>/dev/null
  if grep -q "data-resume-ready" "$WORK/rendered.html"; then break; fi
  echo "第 $attempt 次抓取未完成，重试…"
  sleep 1
done

mkdir -p "$SITE_DIR/_print"
python3 - "$WORK/rendered.html" "$SITE_DIR/_print/resume.html" <<'PY'
import re, sys
src, dst = sys.argv[1:3]
html = open(src, encoding="utf-8").read()
if "data-resume-ready" not in html:
    raise SystemExit("简历没有渲染完成：未找到 data-resume-ready")
html = re.sub(r"<script\b[^>]*>.*?</script>", "", html, flags=re.S | re.I)
open(dst, "w", encoding="utf-8").write(html)
PY

echo "==> 输出 PDF"
"$CHROME" \
  --headless=old \
  --disable-gpu \
  --no-pdf-header-footer \
  --run-all-compositor-stages-before-draw \
  --virtual-time-budget=6000 \
  --print-to-pdf="$OUT" \
  "http://127.0.0.1:$PORT/_print/resume.html" 2>/dev/null
rm -rf "$SITE_DIR/_print"

if [[ ! -s "$OUT" ]]; then
  echo "PDF 生成失败" >&2
  cat "$SERVER_LOG" >&2
  exit 1
fi

PAGES="$(python3 - "$OUT" <<'PY'
import re, sys
raw = open(sys.argv[1], "rb").read()
counts = [int(m) for m in re.findall(rb"/Count\s+(\d+)", raw)]
print(max(counts) if counts else 0)
PY
)"
BYTES="$(wc -c <"$OUT" | tr -d ' ')"
GENERATED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

python3 - "$SITE_DIR/files/resume-pdf.json" "$PAGES" "$BYTES" "$GENERATED_AT" <<'PY'
import json, sys
path, pages, size, generated = sys.argv[1:5]
json.dump({
    "file": "resume-jinchen-chen.pdf",
    "pages": int(pages),
    "bytes": int(size),
    "generatedAt": generated,
}, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY

echo "==> 完成：${OUT}（${PAGES} 页，$((BYTES / 1024)) KB）"
