#!/usr/bin/env python3
"""生成 assets/css/palettes.css（站点配色方案）。

新增或调整配色只需要改下面的 PALETTES 字典，然后运行：
    python3 scripts/build-palettes.py

每个配色同时给出浅色 / 深色两套 --global-* 变量（与主题 _sass/theme/*.scss 同名），
外加两个演示页 / 打印使用的辅助色：
    ink  深色调（标题、封面底色）
    hi   点缀色（数字、强调线）
脚本会自动校验关键前景/背景的对比度，不达标会打印警告并以非 0 状态退出。
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "css" / "palettes.css"

# 字段：accent / hover / visited / bg / text / text_light / border / border_dark /
#       footer_bg / masthead_link / masthead_hover / code_bg / code_text / thead / ink / hi
PALETTES: dict[str, dict] = {
    "navy": {
        "label": ("海军蓝", "Navy"),
        "light": dict(accent="#1e3a8a", hover="#172f75", visited="#6d28d9", bg="#f3f5fa", text="#15203a",
                      text_light="#56627e", border="#d9dfea", border_dark="#b7c1d6", footer_bg="#e8ecf5",
                      masthead_link="#3d4b6c", masthead_hover="#15203a", code_bg="#e8ecf5", code_text="#1e3a8a",
                      thead="#e6ebf7", ink="#0e2742", hi="#b9770a"),
        "dark": dict(accent="#93b4ff", hover="#bccfff", visited="#d2bcff", bg="#0e1524", text="#e6ebf7",
                     text_light="#a0acca", border="#26314b", border_dark="#38466a", footer_bg="#0a101c",
                     masthead_link="#a0acca", masthead_hover="#e6ebf7", code_bg="#141d33", code_text="#93b4ff",
                     thead="#1a2540", ink="#0a1e3c", hi="#e2b04a"),
    },
    "forest": {
        "label": ("森林绿", "Forest"),
        "light": dict(accent="#166534", hover="#134e2a", visited="#0f766e", bg="#f2f7f3", text="#13261c",
                      text_light="#52665a", border="#d4e3d8", border_dark="#b1c8b8", footer_bg="#e5f0e8",
                      masthead_link="#3a5443", masthead_hover="#13261c", code_bg="#e5f0e8", code_text="#166534",
                      thead="#e2efe6", ink="#0d3a26", hi="#c27a0c"),
        "dark": dict(accent="#74e9ab", hover="#adf5cf", visited="#86efac", bg="#0e1a13", text="#e6f2ea",
                     text_light="#9db6a5", border="#233a2c", border_dark="#34533f", footer_bg="#09130d",
                     masthead_link="#9db6a5", masthead_hover="#e6f2ea", code_bg="#13251a", code_text="#74e9ab",
                     thead="#1a2f22", ink="#082a1a", hi="#e6b04a"),
    },
    "sakura": {
        "label": ("樱花粉", "Sakura"),
        "light": dict(accent="#be185d", hover="#9d174d", visited="#a21caf", bg="#fdf4f7", text="#2a1620",
                      text_light="#704f5d", border="#f0d4dd", border_dark="#dcb3c1", footer_bg="#f9e6ee",
                      masthead_link="#6a4555", masthead_hover="#2a1620", code_bg="#f9e6ee", code_text="#be185d",
                      thead="#fbe6ee", ink="#4a1330", hi="#a8690f"),
        "dark": dict(accent="#ff9fc8", hover="#ffc6dd", visited="#d8b4fe", bg="#1c1118", text="#f8e9ef",
                     text_light="#c19fae", border="#3b2431", border_dark="#563647", footer_bg="#140a0f",
                     masthead_link="#c19fae", masthead_hover="#f8e9ef", code_bg="#2b1722", code_text="#ff9fc8",
                     thead="#2c1a25", ink="#3c0c25", hi="#e8b55a"),
    },
    "crimson": {
        "label": ("中国红", "Crimson"),
        "light": dict(accent="#b91c1c", hover="#991b1b", visited="#9a3412", bg="#fbf4f3", text="#2a1615",
                      text_light="#725654", border="#eed7d3", border_dark="#dab5b0", footer_bg="#f6e6e3",
                      masthead_link="#6c4643", masthead_hover="#2a1615", code_bg="#f6e6e3", code_text="#b91c1c",
                      thead="#f8e4e1", ink="#4a0f12", hi="#b9770a"),
        "dark": dict(accent="#ff8f86", hover="#ffb5ad", visited="#fdba74", bg="#1b0f0f", text="#f8ebea",
                     text_light="#c4a3a0", border="#3e2221", border_dark="#5b3230", footer_bg="#120808",
                     masthead_link="#c4a3a0", masthead_hover="#f8ebea", code_bg="#2c1615", code_text="#ff8f86",
                     thead="#2e1918", ink="#3d0a0c", hi="#e6b04a"),
    },
    "violet": {
        "label": ("紫罗兰", "Violet"),
        "light": dict(accent="#6d28d9", hover="#5b21b6", visited="#a21caf", bg="#f5f3fb", text="#1d1630",
                      text_light="#5c5575", border="#dfd9ee", border_dark="#c6bbdd", footer_bg="#ebe6f6",
                      masthead_link="#4a4268", masthead_hover="#1d1630", code_bg="#ebe6f6", code_text="#6d28d9",
                      thead="#ebe5f9", ink="#251046", hi="#b9770a"),
        "dark": dict(accent="#c6b2ff", hover="#ded2ff", visited="#f0abfc", bg="#130f20", text="#ede9f8",
                     text_light="#aca4c6", border="#2b2443", border_dark="#3f3660", footer_bg="#0d0917",
                     masthead_link="#aca4c6", masthead_hover="#ede9f8", code_bg="#1d1834", code_text="#c6b2ff",
                     thead="#211b3a", ink="#1a0a38", hi="#e6b04a"),
    },
    "amber": {
        "label": ("琥珀橙", "Amber"),
        "light": dict(accent="#9a3412", hover="#7c2d12", visited="#854d0e", bg="#fbf6f1", text="#2a1d12",
                      text_light="#71604f", border="#eeddd0", border_dark="#d9c3ae", footer_bg="#f6eadd",
                      masthead_link="#6c5140", masthead_hover="#2a1d12", code_bg="#f6eadd", code_text="#9a3412",
                      thead="#f9ecdd", ink="#3d2406", hi="#0f766e"),
        "dark": dict(accent="#ffb75d", hover="#ffd39e", visited="#fcd34d", bg="#1a120b", text="#f9efe4",
                     text_light="#c6b09a", border="#3f2e1f", border_dark="#5d4532", footer_bg="#110b06",
                     masthead_link="#c6b09a", masthead_hover="#f9efe4", code_bg="#2b1d12", code_text="#ffb75d",
                     thead="#2f2013", ink="#331b03", hi="#5eead4"),
    },
    "mint": {
        "label": ("薄荷青", "Mint"),
        "light": dict(accent="#0a6f73", hover="#085a5e", visited="#0f5f5a", bg="#f3f6f6", text="#15261f",
                      text_light="#46594f", border="#dde5e4", border_dark="#c7d3d2", footer_bg="#e4eeee",
                      masthead_link="#3c504b", masthead_hover="#0a6f73", code_bg="#ffffff", code_text="#074447",
                      thead="#e7f2f2", ink="#0b3b46", hi="#b9770a"),
        "dark": dict(accent="#4effd9", hover="#7cffdf", visited="#2bd4bd", bg="#1a2421", text="#e8f5f3",
                     text_light="#b8d5d1", border="#2e443f", border_dark="#3d5950", footer_bg="#0f1614",
                     masthead_link="#e8f5f3", masthead_hover="#4effd9", code_bg="#243430", code_text="#b8d5d1",
                     thead="#2e443f", ink="#0b3b46", hi="#f2c15b"),
    },
}

ORDER = ["navy", "forest", "sakura", "crimson", "violet", "amber", "mint"]
DEFAULT = "navy"

VARS = [
    ("--global-base-color", "accent"),
    ("--global-bg-color", "bg"),
    ("--global-footer-bg-color", "footer_bg"),
    ("--global-border-color", "border"),
    ("--global-dark-border-color", "border_dark"),
    ("--global-code-background-color", "code_bg"),
    ("--global-code-text-color", "code_text"),
    ("--global-fig-caption-color", "text_light"),
    ("--global-link-color", "accent"),
    ("--global-link-color-hover", "hover"),
    ("--global-link-color-visited", "visited"),
    ("--global-masthead-link-color", "masthead_link"),
    ("--global-masthead-link-color-hover", "masthead_hover"),
    ("--global-text-color", "text"),
    ("--global-text-color-light", "text_light"),
    ("--global-thead-color", "thead"),
    ("--palette-ink", "ink"),
    ("--palette-hi", "hi"),
    ("--palette-name", None),
]


def rgb(hex_color: str) -> tuple[float, float, float]:
    value = hex_color.lstrip("#")
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def lum(hex_color: str) -> float:
    channels = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb(hex_color)]
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]


def contrast(a: str, b: str) -> float:
    x, y = lum(a), lum(b)
    return (max(x, y) + 0.05) / (min(x, y) + 0.05)


def mix(a: str, percent: float, b: str) -> str:
    """等价于 color-mix(in srgb, a percent%, b)。"""
    return "#%02x%02x%02x" % tuple(
        round(255 * (x * percent / 100 + y * (1 - percent / 100))) for x, y in zip(rgb(a), rgb(b))
    )


def block(selector: str, values: dict, name: str) -> str:
    lines = []
    for css_var, key in VARS:
        if key is None:
            lines.append(f"  {css_var}: \"{name}\";")
        else:
            lines.append(f"  {css_var}: {values[key]};")
    return f"{selector} {{\n" + "\n".join(lines) + "\n}\n"


def main() -> int:
    problems = 0
    for name in ORDER:
        p = PALETTES[name]
        for mode in ("light", "dark"):
            v = p[mode]
            checks = [
                ("accent/bg", v["accent"], v["bg"], 4.5),
                ("hover/bg", v["hover"], v["bg"], 4.5),
                ("visited/bg", v["visited"], v["bg"], 4.5),
                ("text/bg", v["text"], v["bg"], 7.0),
                ("text_light/bg", v["text_light"], v["bg"], 4.5),
                ("masthead_link/bg", v["masthead_link"], v["bg"], 4.5),
                ("masthead_hover/bg", v["masthead_hover"], v["bg"], 4.5),
                ("code_text/code_bg", v["code_text"], v["code_bg"], 4.5),
            ]
            if mode == "light":
                checks.append(("white/accent(按钮)", "#ffffff", v["accent"], 4.5))
            for label, fg, bg, need in checks:
                ratio = contrast(fg, bg)
                flag = "" if ratio >= need else "  <-- 不达标"
                if ratio < need:
                    problems += 1
                print(f"{name:8s} {mode:5s} {label:24s} {ratio:5.2f} (需 ≥ {need}){flag}")
            # 卡片 / 表面上的文字：页面底、表面色、卡片色三种背景都要达标
            surface = mix(v["text"], 5, v["bg"])
            card = mix("#ffffff", 62, v["bg"]) if mode == "light" else mix(v["text"], 7, v["bg"])
            backgrounds = (v["bg"], surface, card)
            for label, color, need in (
                ("accent/表面", v["accent"], 4.5),
                ("text_light/表面", v["text_light"], 4.5),
                ("muted(80%)/表面", mix(v["text"], 80, v["bg"]), 4.5),
                ("subtle(68%)/表面", mix(v["text"], 68, v["bg"]), 4.5),
            ):
                ratio = min(contrast(color, bg) for bg in backgrounds)
                flag = "" if ratio >= need else "  <-- 不达标"
                if ratio < need:
                    problems += 1
                print(f"{name:8s} {mode:5s} {label:24s} {ratio:5.2f} (需 ≥ {need}){flag}")
            if mode == "light":
                hi = contrast(v["hi"], v["bg"])
                if hi < 3.0:
                    problems += 1
                    print(f"{name:8s} light  hi/bg                    {hi:5.2f}  <-- 不达标")

    css: list[str] = [
        "/* 由 scripts/build-palettes.py 生成，请勿手改；新增配色请修改脚本后重新生成。\n"
        "   每套配色覆盖主题的 --global-* 变量，浅色写在 :root，深色写在 html[data-theme=\"dark\"]。\n"
        "   选择器特异性高于主题 _sass/theme/*.scss，因此加载顺序无关紧要。 */\n",
        f"/* 默认配色：{PALETTES[DEFAULT]['label'][0]}（脚本未执行时同样生效） */\n",
        block(":root", PALETTES[DEFAULT]["light"], DEFAULT),
        block('html[data-theme="dark"]', PALETTES[DEFAULT]["dark"], DEFAULT),
    ]
    for name in ORDER:
        p = PALETTES[name]
        css.append(f"/* {p['label'][0]} {p['label'][1]} */\n")
        css.append(block(f':root[data-palette="{name}"]', p["light"], name))
        css.append(block(f'html[data-theme="dark"][data-palette="{name}"]', p["dark"], name))
        # 配色菜单里的色块预览：强调色 + 深色墨色各占一半
        css.append(
            f'[data-palette-choice="{name}"] {{\n'
            f"  --sw-accent: {p['light']['accent']};\n"
            f"  --sw-ink: {p['light']['ink']};\n"
            "}\n"
        )
    OUT.write_text("\n".join(css), encoding="utf-8")
    print(f"\n已写入 {OUT}（{len(ORDER)} 套配色）")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
