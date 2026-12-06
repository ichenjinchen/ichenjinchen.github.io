/* ==========================================================================
   site.js — 站点通用交互（纯原生 JS，无第三方依赖）
   1. 明暗模式：跟随系统 / 浅色 / 深色（沿用 localStorage.theme）
   2. 配色方案：右上角配色菜单（localStorage["site-palette"]，默认 navy）
   3. 下拉菜单：点击外部或按 Esc 关闭，同一时间只展开一个
   4. 图片：/images/ 下的 png / jpg 自动改用同名 .webp（不支持时自动回退）
   页面首屏的 data-theme / data-palette 由 _includes/head.html 里的内联脚本在绘制前写好，
   这里只负责“切换”与“同步”，所以不会出现先亮后暗的闪烁。
   ========================================================================== */
(() => {
  "use strict";

  const doc = document.documentElement;
  const THEME_KEY = "theme";
  const PALETTE_KEY = "site-palette";
  const DEFAULT_PALETTE = "navy";

  const safeGet = (key) => {
    try { return window.localStorage.getItem(key); } catch { return null; }
  };
  const safeSet = (key, value) => {
    try { window.localStorage.setItem(key, value); } catch { /* 隐私模式下可能禁用 */ }
  };
  const isPalette = (value) => /^[a-z]{2,20}$/.test(value || "");

  /* ---------- 明暗模式 ---------- */
  const darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const currentThemeMode = () => {
    const saved = safeGet(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  };
  const resolveTheme = (mode) => {
    if (mode === "light" || mode === "dark") return mode;
    return darkQuery && darkQuery.matches ? "dark" : "light";
  };

  const syncThemeColor = () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const color = getComputedStyle(doc).getPropertyValue("--global-bg-color").trim();
    if (color) meta.setAttribute("content", color);
  };

  const syncMenus = () => {
    const mode = currentThemeMode();
    document.querySelectorAll("[data-theme-choice]").forEach((button) => {
      const active = button.dataset.themeChoice === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-checked", active ? "true" : "false");
    });
    const palette = doc.dataset.palette || DEFAULT_PALETTE;
    document.querySelectorAll("[data-palette-choice]").forEach((button) => {
      const active = button.dataset.paletteChoice === palette;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-checked", active ? "true" : "false");
    });
  };

  const setThemeMode = (mode, persist = true) => {
    if (persist) safeSet(THEME_KEY, mode);
    doc.setAttribute("data-theme", resolveTheme(mode));
    syncThemeColor();
    syncMenus();
    window.dispatchEvent(new CustomEvent("site-theme-change", { detail: { mode } }));
  };

  const setPalette = (name, persist = true) => {
    const palette = isPalette(name) ? name : DEFAULT_PALETTE;
    if (persist) safeSet(PALETTE_KEY, palette);
    doc.setAttribute("data-palette", palette);
    syncThemeColor();
    syncMenus();
    window.dispatchEvent(new CustomEvent("site-palette-change", { detail: { palette } }));
  };

  /* ---------- 下拉菜单 ---------- */
  const closeMenus = (except) => {
    document.querySelectorAll(".db-qmenu[open]").forEach((menu) => {
      if (menu !== except) menu.removeAttribute("open");
    });
  };

  const initMenus = () => {
    document.querySelectorAll(".db-qmenu").forEach((menu) => {
      menu.addEventListener("toggle", () => {
        if (menu.open) closeMenus(menu);
      });
    });

    document.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest(".db-qmenu")) return;
      closeMenus();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      const open = document.querySelector(".db-qmenu[open]");
      if (!open) return;
      open.removeAttribute("open");
      const summary = open.querySelector("summary");
      if (summary) summary.focus();
    });

    document.querySelectorAll("[data-theme-choice]").forEach((button) => {
      button.addEventListener("click", () => {
        setThemeMode(button.dataset.themeChoice);
        const menu = button.closest(".db-qmenu");
        if (menu) menu.removeAttribute("open");
      });
    });

    document.querySelectorAll("[data-palette-choice]").forEach((button) => {
      button.addEventListener("click", () => {
        setPalette(button.dataset.paletteChoice);
        const menu = button.closest(".db-qmenu");
        if (menu) menu.removeAttribute("open");
      });
    });

    if (darkQuery) {
      const onChange = () => {
        if (currentThemeMode() !== "system") return;
        doc.setAttribute("data-theme", resolveTheme("system"));
        syncThemeColor();
      };
      if (darkQuery.addEventListener) darkQuery.addEventListener("change", onChange);
      else darkQuery.addListener(onChange);
    }

    // 其它标签页里改了设置时同步过来
    window.addEventListener("storage", (event) => {
      if (event.key === THEME_KEY) setThemeMode(currentThemeMode(), false);
      if (event.key === PALETTE_KEY) setPalette(safeGet(PALETTE_KEY) || DEFAULT_PALETTE, false);
    });
  };

  /* ---------- 图片：同名 .webp ---------- */
  const canUseWebp = (() => {
    try {
      return document.createElement("canvas").toDataURL("image/webp").indexOf("data:image/webp") === 0;
    } catch {
      return false;
    }
  })();

  /** 把站内 /images/ 下的 png / jpg 地址换成同名 webp；其它地址原样返回。 */
  const withWebp = (src) => {
    const value = String(src || "").trim();
    if (!value || !canUseWebp) return value;
    if (/^\/images\/.+\.(png|jpe?g)$/i.test(value)) return value.replace(/\.(png|jpe?g)$/i, ".webp");
    const absolute = value.match(/^(https?:\/\/[^/]+)(\/images\/.+)\.(png|jpe?g)$/i);
    if (absolute && absolute[1] === window.location.origin) return `${absolute[1]}${absolute[2]}.webp`;
    return value;
  };

  const upgradeStaticImages = () => {
    if (!canUseWebp) return;
    document.querySelectorAll('img[src^="/images/"], img[src^="images/"]').forEach((img) => {
      if (img.dataset.webpBound) return;
      const original = img.getAttribute("src");
      const next = withWebp(original.startsWith("/") ? original : `/${original}`);
      if (next === original) return;
      img.dataset.webpBound = "1";
      img.addEventListener("error", () => {
        if (img.getAttribute("src") !== original) img.setAttribute("src", original);
      }, { once: true });
      img.setAttribute("src", next);
    });
  };

  window.SiteAssets = { withWebp };

  const init = () => {
    // 首屏内联脚本已经写好属性；这里补一次同步（例如用户清掉了 localStorage）
    setThemeMode(currentThemeMode(), false);
    setPalette(isPalette(doc.dataset.palette) ? doc.dataset.palette : (safeGet(PALETTE_KEY) || DEFAULT_PALETTE), false);
    initMenus();
    upgradeStaticImages();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncThemeColor);
    window.addEventListener("load", syncThemeColor);
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
