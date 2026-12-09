/* ==========================================================================
   resume.js — /resume/ 简历页
   直接读取 Supabase 的公开数据，渲染成一页到两页的 A4 简历；
   同时检查 files/resume-pdf.json（部署脚本生成的 PDF 元信息），
   决定工具条显示“已生成 / 未生成”，并提供下载与打印入口。
   渲染完成后在 <html> 上写 data-resume-ready="1"，供无头浏览器等待出图。
   ========================================================================== */
const page = document.querySelector("[data-resume-page]");
const doc = document.querySelector("[data-resume-doc]");
const config = {
  projectUrl: document.querySelector('meta[name="supabase-project-url"]')?.content || "",
  publishableKey: document.querySelector('meta[name="supabase-publishable-key"]')?.content || ""
};

const SUPABASE_URL = document.querySelector('meta[name="supabase-project-url"]')?.content || "";
// 后台现在可以把头像 / 配图传到 Supabase 存储，这里的路径要翻成公网地址
const assetUrl = (value) => {
  const path = String(value || "").trim();
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/") && !path.startsWith("//")) return path;
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return "";
  const bucket = "resume-assets";
  const relative = path.startsWith(`${bucket}/`) ? path.slice(bucket.length + 1) : path;
  if (!SUPABASE_URL) return path;
  return `${SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${relative.split("/").map(encodeURIComponent).join("/")}`;
};

const esc = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

const t = (key, fallback = "") => window.SiteI18n?.text(key, fallback) || fallback || key;
const localized = (row, field, fallback = "") => window.SiteI18n?.localized(row, field, fallback) || fallback;
const lang = () => window.SiteI18n?.language || "zh";

const CONTENT_CACHE_TTL = 60 * 1000;
function readContentCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || Date.now() - entry.t > CONTENT_CACHE_TTL) return null;
    return entry.d;
  } catch { return null; }
}
function writeContentCache(key, data) {
  try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d: data })); } catch { /* 忽略 */ }
}

async function selectRows(table, filters = {}) {
  const query = new URLSearchParams({ select: "*", ...filters });
  const url = `${config.projectUrl.replace(/\/$/, "")}/rest/v1/${table}?${query}`;
  const cacheKey = `sb:${url}`;
  const cached = readContentCache(cacheKey);
  if (cached) return cached;
  const response = await fetch(url, {
    headers: { apikey: config.publishableKey, Authorization: `Bearer ${config.publishableKey}` }
  });
  if (!response.ok) throw new Error(`Supabase ${response.status}`);
  const data = await response.json();
  writeContentCache(cacheKey, data);
  return data;
}

async function selectPublished(table, filters = {}) {
  try {
    return await selectRows(table, { ...filters, is_published: "eq.true" });
  } catch (error) {
    if (/is_published/i.test(String(error?.message || ""))) return selectRows(table, filters);
    throw error;
  }
}

function sortByDateDesc(a, b) {
  return String(b.sort_date || b.display_date || "").localeCompare(String(a.sort_date || a.display_date || ""));
}
function sortRows(a, b) {
  // 置顶优先；置顶内部按日期倒序（最新的重要奖项排最前），pin_order 仅作同月内的次序
  return (Number(b.is_pinned) - Number(a.is_pinned))
    || sortByDateDesc(a, b)
    || (Number(a.pin_order || 1000) - Number(b.pin_order || 1000))
    || (Number(a.sort_order || 1000) - Number(b.sort_order || 1000));
}

/** 极简 Markdown：段落、加粗、行内代码、链接、列表、表格。 */
function renderMarkdown(value) {
  const lines = String(value || "").split(/\r?\n/);
  const inline = (text) => esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`(.+?)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>');
  let html = "";
  let listOpen = false;
  let tableOpen = false;
  let tableHead = false;
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      if (listOpen) { html += "</ul>"; listOpen = false; }
      if (tableOpen) { html += "</tbody></table>"; tableOpen = false; }
      return;
    }
    if (/^\|.*\|$/.test(trimmed)) {
      const cells = trimmed.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
      if (/^:?-{2,}:?$/.test(cells[0])) return;
      if (listOpen) { html += "</ul>"; listOpen = false; }
      if (!tableOpen) { html += '<table class="resume-table"><thead>'; tableOpen = true; tableHead = true; }
      const tag = tableHead ? "th" : "td";
      html += `<tr>${cells.map((cell) => `<${tag}>${inline(cell)}</${tag}>`).join("")}</tr>`;
      if (tableHead) { html += "</thead><tbody>"; tableHead = false; }
      return;
    }
    if (tableOpen) { html += "</tbody></table>"; tableOpen = false; }
    if (/^[-*]\s+/.test(trimmed)) {
      if (!listOpen) { html += "<ul>"; listOpen = true; }
      html += `<li>${inline(trimmed.replace(/^[-*]\s+/, ""))}</li>`;
      return;
    }
    if (listOpen) { html += "</ul>"; listOpen = false; }
    const heading = trimmed.match(/^#{2,6}\s+(.+)$/);
    if (heading) { html += `<p><strong>${inline(heading[1])}</strong></p>`; return; }
    html += `<p>${inline(trimmed)}</p>`;
  });
  if (listOpen) html += "</ul>";
  if (tableOpen) html += "</tbody></table>";
  return html;
}

const sectionOf = (sections, ...keys) => sections.find((section) => keys.some((key) =>
  `${section.section_key} ${section.title}`.toLowerCase().includes(key.toLowerCase())));

function levelKey(value) {
  const raw = String(value || "");
  if (/国际|international/i.test(raw)) return "international";
  if (/全国|national/i.test(raw)) return "national";
  if (/市|city|municipal/i.test(raw)) return "city";
  if (/区|district/i.test(raw)) return "district";
  if (/校|school/i.test(raw)) return "school";
  return "";
}

// 简历里的“金标”：由后台 awards.highlight 决定，不再靠等级文字猜。
// 字段还没在库里建好时（undefined），退回旧的“国际 / 全国”关键词判断，避免整页金标消失。
function isGoldAward(row) {
  if (typeof row.highlight === "boolean") return row.highlight;
  return /国际|全国|international|national/i.test(String(localized(row, "level") || ""));
}

function formatDate(value, withTime = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric", month: "2-digit", day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {})
  }).formatToParts(date).reduce((result, part) => {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});
  return withTime ? `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}` : `${parts.year}.${parts.month}`;
}

/* -------------------------------------------------------------------------- */

// 抬头里的“出生年月 / 学生职务”不写死在模板里：生日读 site_profile.birthday_label，
// 职务从各区块正文里识别（中队长、班长……），在后台改文字抬头就会跟着变。
function headTags(profile, sections) {
  const birthday = String(profile.birthday_label || "").trim();
  const corpus = (sections || []).map((row) => localized(row, "body_markdown")).join(" ");
  const role = corpus.match(/(中队长|大队长|班长|学习委员|文艺委员|体育委员|课代表)/);
  return [
    birthday ? `${birthday}生` : "",
    role ? role[1] : ""
  ].filter(Boolean);
}

function renderHead(profile, sections) {
  const name = lang() === "en" ? (profile.english_name || profile.name) : profile.name;
  const english = lang() === "en" ? "陈瑾辰" : (profile.english_name || "");
  const meta = [localized(profile, "school"), localized(profile, "grade"), localized(profile, "class_name"), localized(profile, "location")]
    .filter(Boolean).join(" · ");
  const tags = headTags(profile, sections);
  const avatar = assetUrl(profile.avatar_url) || "/images/portrait.png";
  const contact = [
    `<a class="resume-contact-home" href="https://ichenjinchen.ai2x.site/">${lang() === "en" ? "Portfolio" : "个人主页"} · ichenjinchen.ai2x.site</a>`,
    profile.email ? `<a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a>` : "",
    profile.phone ? `<a href="tel:${esc(profile.phone)}">${esc(profile.phone)}</a>` : ""
  ].filter(Boolean);
  return `
    <header class="resume-head">
      <img class="resume-avatar" src="${esc(avatar)}" alt="${esc(name)}" decoding="async">
      <div>
        <p class="resume-eyebrow">2027 届小升初 · ${lang() === "en" ? "Résumé" : "个人简历"}</p>
        <h1 class="resume-name">${esc(name)}${english ? `<span>${esc(english)}</span>` : ""}</h1>
        <p class="resume-role">${esc(meta)}${tags.map((tag) => `<span class="resume-head-tag">${esc(tag)}</span>`).join("")}</p>
        <ul class="resume-contact">${contact.map((item) => `<li>${item}</li>`).join("")}</ul>
      </div>
      <div class="resume-head-qr">
        <img src="/images/qr-home.png" alt="${lang() === "en" ? "Scan for latest version" : "扫码查看最新版"}" decoding="async">
        <span>${lang() === "en" ? "Scan for latest" : "扫码查看最新版"}</span>
      </div>
    </header>`;
}

/* 个人概览：一段自我介绍 + 1.2.3.4 编号要点（家庭背景不再单列，作为第 1 条并入） */
const SUMMARY_ORDER = [
  ["academic", "学科全优 · 班级第一"],
  ["mathematics", "数学与算法特长突出"],
  ["english", "英语能力优异"],
  ["programming", "编程持续进阶"],
  ["well-rounded", "全面发展 · 热心实践"],
  ["family", "成长环境"]
];

function plainText(value) {
  return String(value || "")
    .split(/\r?\n/).filter((line) => !/^\s*\|/.test(line)).join(" ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/`(.+?)`/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\s*([“”‘’《》])\s*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// 按句子边界截到 max 字，避免把半句话截断
function digestText(value, max) {
  const text = plainText(value);
  if (!text) return "";
  const parts = text.split(/(?<=[。！？；])/).filter(Boolean);
  let out = "";
  for (const part of parts) {
    if (out.length + part.length > max) break;
    out += part;
  }
  // 首句就超长时硬截到 max，保证每条概览只占一行
  if (!out) out = text.slice(0, max - 1) + "…";
  if (out.length > max) out = out.slice(0, max - 1) + "…";
  return out;
}

// 个人概览的“手写优先”通道：
// 在 Supabase 的 profile_sections 里加一条 section_key = "resume_summary" 的记录，
// 一行一条，写成「标题｜内容」；没有竖线的行会被当作开头简介。
// 这样概览文案可以在后台直接改，页面与 PDF 都原样使用，不再被摘要规则截断。
function summaryOverride(sections) {
  const row = sections.find((section) => section.section_key === "resume_summary");
  const raw = row ? localized(row, "body_markdown") : "";
  if (!raw.trim()) return null;
  const items = [];
  String(raw).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).forEach((line) => {
    const text = line.replace(/^[-*·]\s*/, "");
    const at = text.search(/[｜|]/);
    if (at > 0 && at <= 20) items.push({ title: text.slice(0, at).trim(), body: text.slice(at + 1).trim() });
  });
  return items.length ? items : null;
}

function renderSummary(sections, profile) {
  const override = summaryOverride(sections);
  const items = override || SUMMARY_ORDER.map(([key, title]) => {
    const section = sections.find((row) => row.section_key === key);
    if (!section) return null;
    // 每条控制在单行：可用字数 ≈ 50 减去标题长度，尽量保留关键数字与奖项
    const raw = localized(section, "body_markdown");
    let body;
    if (key === "family") {
      // 成长环境放最后，且父母双方都保留，压缩成单行
      const both = plainText(raw).match(/父亲[\s\S]*?母亲[\s\S]*?。/);
      body = (both ? both[0] : digestText(raw, Math.max(20, 50 - title.length)))
        .replace(/创办\s*AI\s*企业/, "创办 AI“独角兽”企业");
      body = body.replace(/创办\s*AI\s*企业/, "创办 AI “独角兽” 企业");
    } else if (key === "well-rounded") {
      // 综合素质到「绘画二等奖等」即收尾，不再拖出 OM 等后续奖项
      const t = plainText(raw);
      const i = t.indexOf("二等奖");
      body = i >= 0 ? t.slice(0, i + 3) + "等。" : digestText(raw, Math.max(20, 50 - title.length));
    } else {
      body = digestText(raw, Math.max(20, 50 - title.length));
    }
    return body ? { title, body } : null;
  }).filter(Boolean);
  if (!items.length) return "";
  return `
    <section class="resume-section">
      <h2>个人概览<small>Profile</small></h2>
      <ol class="resume-overview-list">${items.map((item, index) => `
        <li class="resume-overview-item"><span class="resume-overview-no">${index + 1}</span><p class="resume-overview-text"><strong>${esc(item.title)}</strong>${esc(item.body)}</p></li>`).join("")}</ol>
    </section>`;
}

function renderAcademic(sections, profile) {
  const academic = sectionOf(sections, "academic", "学业", "校内");
  const body = academic ? localized(academic, "body_markdown") : "";
  const tags = [
    localized(profile, "grade"),
    lang() === "en" ? "Cohort 2027" : "2027 届小升初",
    lang() === "en" ? "Rank 1 / 40" : "综合排名 1 / 40"
  ].filter(Boolean);
  return `
    <section class="resume-section">
      <h2>学业表现<small>Academics</small></h2>
      <div class="resume-rank">${tags.map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>
      ${body ? renderMarkdown(body) : ""}
    </section>`;
}

const HONOR_CAP = 10;

function renderHonors(categories, awards) {
  if (!awards.length) return "";
  // 第 2 层「主简历推荐」：只有置顶（is_pinned）的那几条才进标准版 A4；
  // 整类一条都没推荐时兜底取最新 3 条，免得某一类整块消失。
  const byCategory = categories
    .map((category) => {
      const all = awards.filter((row) => row.category_id === category.id);
      const recommended = all.filter((row) => row.is_pinned);
      const pool = recommended.length ? recommended : all.slice(0, 3);
      return { category, rows: pool.sort(sortRows).slice(0, HONOR_CAP), total: all.length };
    })
    .filter((group) => group.rows.length);
  const groups = byCategory.map(({ category, rows, total }) => {
    return `
      <div class="resume-honor-group" data-gtotal="${total}">
        <p class="resume-honor-title">${esc(localized(category, "name"))}<em>${rows.length} 项 · 共 ${total}</em></p>
        ${rows.map((row) => `
          <div class="resume-row">
            <span class="resume-row-date">${esc(row.display_date || "")}</span>
            <span class="resume-row-main">${esc(localized(row, "title"))}${localized(row, "description") ? `<small>${esc(localized(row, "description"))}</small>` : ""}</span>
            <span class="resume-row-tag" data-level="${levelKey(localized(row, "level"))}" data-gold="${isGoldAward(row) ? "true" : "false"}">${esc([localized(row, "result"), localized(row, "level")].filter(Boolean).join(" · "))}</span>
          </div>`).join("")}
      </div>`;
  }).join("");
  return `
    <section class="resume-section">
      <h2>荣誉与奖项<small>Honors</small></h2>
      ${groups}
      <p class="resume-note">共 ${awards.length} 项荣誉。标准版只列每个分类里「主简历推荐」的（每类最多 ${HONOR_CAP} 条，整类未推荐时取最新 3 条）；其余见“完整版 PDF”，获奖证明见站点“荣誉”页。</p>
    </section>`;
}

function renderActivities(categories, activities) {
  if (!activities.length) return "";
  const rows = activities.filter((row) => row.is_pinned).sort(sortRows);
  const list = (rows.length ? rows : activities.slice().sort(sortRows)).slice(0, 6);
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  return `
    <section class="resume-section">
      <h2>研学与实践<small>Activities</small></h2>
      ${list.map((row) => `
        <div class="resume-row">
          <span class="resume-row-date">${esc(row.display_date || "")}</span>
          <span class="resume-row-main">${esc(localized(row, "title"))}${localized(row, "description") ? `<small>${esc(localized(row, "description"))}</small>` : ""}</span>
          <span class="resume-row-tag">${esc(localized(categoryById.get(row.category_id), "name"))}</span>
        </div>`).join("")}
    </section>`;
}

function renderWellRounded(sections) {
  const section = sectionOf(sections, "well-rounded", "综合", "艺术");
  if (!section) return "";
  const body = localized(section, "body_markdown");
  if (!body) return "";
  return `<section class="resume-section"><h2>综合素质<small>Well-rounded</small></h2>${renderMarkdown(body)}</section>`;
}

// 完整版附件（从新一页开始）：获奖统计图 + 全量获奖明细，rows 紧凑排列
const APPENDIX_COLORS = ["#173A5E", "#D99A36", "#3D6194", "#2F7F73", "#7A5AA8", "#8A94A6"];

/* 环形图 + 引线标签：颜色直接贴着类别写，不用再去右边图例里对 */
function appendixPie(groups, total) {
  const W = 660, H = 214, CX = W / 2, CY = 106, R = 76, RIN = 47;
  const pt = (angle, radius) => [CX + radius * Math.cos(angle), CY + radius * Math.sin(angle)];
  let acc = -Math.PI / 2;
  const slices = groups.map((group, index) => {
    const frac = group.rows.length / total;
    const startAngle = acc;
    const endAngle = acc + frac * Math.PI * 2;
    acc = endAngle;
    return {
      index,
      frac,
      start: startAngle,
      end: endAngle,
      mid: (startAngle + endAngle) / 2,
      color: APPENDIX_COLORS[index % APPENDIX_COLORS.length],
      label: localized(group.category, "name"),
      count: group.rows.length
    };
  });

  const sectorPath = (slice) => {
    const [x0, y0] = pt(slice.start, R);
    const [x1, y1] = pt(slice.end, R);
    const [x2, y2] = pt(slice.end, RIN);
    const [x3, y3] = pt(slice.start, RIN);
    const large = slice.end - slice.start > Math.PI ? 1 : 0;
    return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${R} ${R} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`
      + `L${x2.toFixed(1)} ${y2.toFixed(1)}A${RIN} ${RIN} 0 ${large} 0 ${x3.toFixed(1)} ${y3.toFixed(1)}Z`;
  };

  const body = slices.map((slice) => {
    if (slice.frac > 0.999) {
      return `<circle cx="${CX}" cy="${CY}" r="${R}" fill="${slice.color}"/>`
        + `<circle cx="${CX}" cy="${CY}" r="${RIN}" fill="var(--paper)"/>`;
    }
    return `<path d="${sectorPath(slice)}" fill="${slice.color}"/>`;
  }).join("");

  // 标签分左右两列，同一列里按 y 排开，避免重叠
  const groupsBySide = { left: [], right: [] };
  slices.forEach((slice) => {
    const [ax, ay] = pt(slice.mid, R + 3);
    const side = Math.cos(slice.mid) >= 0 ? "right" : "left";
    groupsBySide[side].push({ slice, ax, ay, y: ay });
  });

  const GAP = 28, TOP = 15, BOTTOM = H - 17;
  const leaders = [];
  ["left", "right"].forEach((side) => {
    const list = groupsBySide[side].sort((a, b) => a.y - b.y);
    if (!list.length) return;
    let prev = TOP - GAP;
    list.forEach((item) => {
      item.ly = Math.max(item.y, prev + GAP);
      prev = item.ly;
    });
    const overflow = list[list.length - 1].ly - BOTTOM;
    if (overflow > 0) list.forEach((item) => { item.ly -= overflow; });
    const under = TOP - list[0].ly;
    if (under > 0) list.forEach((item) => { item.ly += under; });

    list.forEach((item) => {
      const sign = side === "right" ? 1 : -1;
      const elbowX = CX + sign * (R + 30);
      const textX = side === "right" ? CX + R + 46 : CX - R - 46;
      const lineX = side === "right" ? textX - 8 : textX + 8;
      const anchor = side === "right" ? "start" : "end";
      leaders.push(`
        <polyline points="${item.ax.toFixed(1)},${item.ay.toFixed(1)} ${elbowX.toFixed(1)},${item.ly.toFixed(1)} ${lineX.toFixed(1)},${item.ly.toFixed(1)}"
          fill="none" stroke="${item.slice.color}" stroke-width="1.3" stroke-linejoin="round" opacity=".85"/>
        <circle cx="${item.ax.toFixed(1)}" cy="${item.ay.toFixed(1)}" r="2.6" fill="${item.slice.color}"/>
        <text x="${textX.toFixed(1)}" y="${(item.ly - 1).toFixed(1)}" text-anchor="${anchor}"
          class="pie-name" fill="${item.slice.color}">${esc(item.slice.label)}</text>
        <text x="${textX.toFixed(1)}" y="${(item.ly + 13).toFixed(1)}" text-anchor="${anchor}"
          class="pie-num">${item.slice.count} 项 · ${Math.round(item.slice.frac * 100)}%</text>`);
    });
  });

  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="获奖分类占比">`
    + body
    + `<text x="${CX}" y="${CY - 2}" text-anchor="middle" class="pie-total">${total}</text>`
    + `<text x="${CX}" y="${CY + 15}" text-anchor="middle" class="pie-total-unit">项</text>`
    + leaders.join("")
    + `</svg>`;
}

function renderAppendix(awardCategories, awards, tailNote = "") {
  if (!awards.length) return "";
  const groups = awardCategories
    .map((category) => ({ category, rows: awards.filter((row) => row.category_id === category.id).sort(sortRows) }))
    .filter((group) => group.rows.length);
  if (!groups.length) return "";

  const total = awards.length;

  // 数字卡片按类别走，和饼图颜色一一对应
  const stats = groups.map((group, index) => {
    const color = APPENDIX_COLORS[index % APPENDIX_COLORS.length];
    return `<div class="resume-stat" style="--cat-color:${color}"><b>${group.rows.length}</b><span>${esc(localized(group.category, "name"))}</span></div>`;
  }).join("");

  let seq = 0;
  const detail = groups.map(({ category, rows }) => `
    <div class="resume-honor-group">
      <p class="resume-honor-title">${esc(localized(category, "name"))}<em>${rows.length} 项</em></p>
      ${rows.map((row) => {
        seq += 1;
        return `
        <div class="resume-row">
          <span class="resume-row-no">${seq}</span>
          <span class="resume-row-date">${esc(row.display_date || "")}</span>
          <span class="resume-row-main">${esc(localized(row, "title"))}${localized(row, "description") ? `<small>${esc(localized(row, "description"))}</small>` : ""}</span>
          <span class="resume-row-tag" data-level="${levelKey(localized(row, "level"))}" data-gold="${isGoldAward(row) ? "true" : "false"}">${esc([localized(row, "result"), localized(row, "level")].filter(Boolean).join(" · "))}</span>
        </div>`;
      }).join("")}
    </div>`).join("");

  return `
    <section class="resume-section resume-appendix" data-page-break="before">
      <h2>附件 · 获奖统计与全量明细<small>Awards</small></h2>
      <div class="resume-stat-grid" style="grid-template-columns:repeat(${groups.length},minmax(0,1fr))">${stats}</div>
      <div class="resume-chart">${appendixPie(groups, total)}</div>
      ${detail}
      <p class="resume-note">统计与明细均覆盖上简历的全部 ${total} 项荣誉，按分类与时间排列；获奖证明可在站点“荣誉”页查看。${tailNote ? `<span class="resume-note-tail">${tailNote}</span>` : ""}</p>
    </section>`;
}

/* 完整版尾注里的更新时间，不再单独占一块/一页 */
function appendixTailNote(rows, pdfMeta) {
  const latest = rows.flatMap((row) => Array.isArray(row) ? row : [row])
    .map((row) => row?.updated_at).filter(Boolean)
    .map((value) => ({ value, time: Date.parse(value) }))
    .filter(({ time }) => !Number.isNaN(time))
    .sort((a, b) => b.time - a.time)[0];
  const updated = latest ? formatDate(latest.value) : "";
  const generated = pdfMeta?.generatedAt ? formatDate(pdfMeta.generatedAt, true) : "";
  return [
    updated ? `${t("resumeUpdated", "内容更新于")} ${updated}` : "",
    generated ? `${t("resumeGenerated", "PDF 生成于")} ${generated}` : ""
  ].filter(Boolean).join(" · ");
}

function renderFoot(rows, pdfMeta) {
  const latest = rows.flatMap((row) => Array.isArray(row) ? row : [row])
    .map((row) => row?.updated_at).filter(Boolean)
    .map((value) => ({ value, time: Date.parse(value) }))
    .filter(({ time }) => !Number.isNaN(time))
    .sort((a, b) => b.time - a.time)[0];
  const updated = latest ? formatDate(latest.value) : "";
  const generated = pdfMeta?.generatedAt ? formatDate(pdfMeta.generatedAt, true) : "";
  const profile = Array.isArray(rows[0]) ? rows[0][0] : rows[0];
  const fname = profile ? (lang() === "en" ? (profile.english_name || profile.name) : profile.name) : "";
  const fschool = profile ? [localized(profile, "school"), localized(profile, "grade")].filter(Boolean).join(" · ") : "";
  const fcontact = profile ? [profile.email, profile.phone].filter(Boolean).join(" · ") : "";
  return `
    <footer class="resume-foot">
      <div class="resume-foot-copy">
        <p class="resume-foot-title">${esc(fname)}<small>${esc(fschool)}</small></p>
        <p class="resume-foot-meta">${[fcontact, updated ? `${t("resumeUpdated", "内容更新于")} ${esc(updated)}` : ""].filter(Boolean).join(" · ")}</p>
        <p class="resume-foot-meta">${lang() === "en" ? "Portfolio" : "个人主页"} <a href="https://ichenjinchen.ai2x.site">https://ichenjinchen.ai2x.site</a>${generated ? ` · ${t("resumeGenerated", "PDF 生成于")} ${esc(generated)}` : ""}</p>
      </div>
      <figure class="resume-foot-qr">
        <img src="/images/qr-home.png" alt="${lang() === "en" ? "QR code to homepage" : "个人主页二维码"}" decoding="async">
        <figcaption>${lang() === "en" ? "Scan" : "扫码打开"}</figcaption>
      </figure>
    </footer>`;
}

/* -------------------------------------------------------------------------- */

async function loadPdfMeta() {
  try {
    const response = await fetch(`/files/resume-pdf.json?ts=${Date.now()}`, { cache: "no-store" });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function shortStamp(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  // 统一按北京时间显示，和站内其它时间一致（不跟随访客本地时区）
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false
  }).formatToParts(date).reduce((result, part) => {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

function stampText(pages, generatedAt, sizeBytes) {
  return [
    pages ? `${pages} 页` : "",
    sizeBytes
      ? (sizeBytes >= 1048576 ? `${(sizeBytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`)
      : "",
    shortStamp(generatedAt) ? shortStamp(generatedAt) : ""
  ].filter(Boolean).join(" · ");
}

function renderPdfCard(meta) {
  const metaNode = document.querySelector("[data-resume-pdf-meta]");
  const download = document.querySelector("[data-resume-pdf-download]");
  const slidesMeta = document.querySelector("[data-resume-slides-meta]");
  const slidesDownload = document.querySelector("[data-resume-slides-download]");

  // 预览哪个版本，下载的就是哪个版本
  const pack = previewFull
    ? { file: meta?.fullFile, pages: meta?.fullPages, bytes: meta?.fullBytes, generatedAt: meta?.fullGeneratedAt, label: "完整版" }
    : { file: meta?.file, pages: meta?.pages, bytes: meta?.bytes, generatedAt: meta?.generatedAt, label: "标准版" };

  if (pack.file) {
    if (metaNode) {
      metaNode.textContent = stampText(pack.pages, pack.generatedAt, pack.bytes) || `A4 ${pack.label} PDF 已生成`;
      metaNode.title = `${pack.label} · ${pack.pages || "?"} 页 · 生成于 ${pack.generatedAt || "未知"}`;
      metaNode.hidden = false;
    }
    if (download) {
      download.href = `/files/${pack.file}`;
      download.dataset.resumeVersion = previewFull ? "full" : "standard";
      download.dataset.pages = String(pack.pages || "");
      download.textContent = previewFull ? "下载完整版 PDF" : "下载 A4 PDF";
      download.setAttribute("download", previewFull ? "陈瑾辰-简历-完整版.pdf" : "陈瑾辰-简历.pdf");
    }
  } else if (metaNode) {
    metaNode.textContent = "PDF 待下次部署生成";
    metaNode.hidden = false;
  }

  document.querySelectorAll("[data-resume-version]").forEach((button) => {
    const active = (button.dataset.resumeVersion === "full") === previewFull;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });

  // 幻灯片那一组：build-slides-pdf.sh 会把页数写进同一个 json
  if (slidesMeta) {
    if (meta?.slidesPages) {
      slidesMeta.textContent = stampText(meta.slidesPages, meta.slidesGeneratedAt, meta.slidesBytes);
      slidesMeta.hidden = false;
    } else {
      slidesMeta.textContent = "16:9 横版 · 投屏演示用";
      slidesMeta.hidden = false;
    }
  }
  if (slidesDownload && meta?.slidesFile) {
    slidesDownload.href = `/files/${meta.slidesFile}`;
    slidesDownload.setAttribute("download", "陈瑾辰-简历-幻灯片.pdf");
  }
}

/* --------------------------------------------------------------------------
   屏幕 / 打印分页
   把渲染结果按 A4 纸张的可用高度切成多张 .resume-sheet：
   屏幕上是一叠纸（页与页之间有间距），打印 / 导出 PDF 时每张纸正好一页。
   不满足分页条件（窄屏）时回退成原来的一张连续长纸。
   -------------------------------------------------------------------------- */
const SHEET_MIN_WIDTH = 800;

function canPaginate() {
  return document.documentElement.dataset.print === "1"
    || window.matchMedia(`(min-width: ${SHEET_MIN_WIDTH}px)`).matches;
}

const SITE_HOME = "https://ichenjinchen.ai2x.site";

/* 每页页脚：身份信息 +「个人主页」标签 + 可点击链接（打印出来也能顺着网址找回来） */
function fillPageFoot(foot, text) {
  foot.textContent = "";
  foot.appendChild(document.createTextNode(`${text} · `));
  const chip = document.createElement("span");
  chip.className = "resume-foot-chip";
  chip.textContent = lang() === "en" ? "HOME" : "个人主页";
  foot.appendChild(chip);
  const link = document.createElement("a");
  link.href = SITE_HOME;
  link.textContent = "https://ichenjinchen.ai2x.site";
  foot.appendChild(link);
}

function paginateResume() {
  if (!doc) return;

  if (!canPaginate()) {
    if (doc.__flatHtml) {
      doc.innerHTML = doc.__flatHtml;
      doc.__flatHtml = null;
      doc.classList.remove("is-paginated");
    }
    return;
  }

  const sourceHtml = doc.__flatHtml || doc.innerHTML;
  doc.__flatHtml = sourceHtml;

  const template = document.createElement("div");
  template.innerHTML = sourceHtml;
  const blocks = Array.from(template.children);

  // 给每个荣誉分组打上稳定编号，跨页后还能认出是同一组
  let groupSeq = 0;
  blocks.forEach((block) => {
    if (!block.classList || !block.classList.contains("resume-section")) return;
    Array.from(block.querySelectorAll(".resume-honor-group")).forEach((group) => {
      groupSeq += 1;
      group.dataset.gkey = `g${groupSeq}`;
    });
  });

  doc.innerHTML = "";
  doc.classList.add("is-paginated");

  let page = null;
  let sectionShell = null;
  let groupShell = null;

  const openPage = () => {
    const sheet = document.createElement("article");
    sheet.className = "resume-sheet";
    sheet.innerHTML = '<span class="resume-sheet-num" aria-hidden="true"></span>'
      + '<div class="resume-sheet-body"></div>'
      + '<footer class="resume-page-foot" aria-hidden="true"></footer>';
    doc.appendChild(sheet);
    page = { sheet, body: sheet.querySelector(".resume-sheet-body") };
    // 页脚现在就把文字填进去，否则量高度时页脚是空的，最后一行会压到页脚上
    const foot = sheet.querySelector(".resume-page-foot");
    if (foot) {
      if (doc.dataset.pageFoot) {
        fillPageFoot(foot, doc.dataset.pageFoot);
      } else {
        foot.remove();
      }
    }
    sectionShell = null;
    groupShell = null;
    return page;
  };

  // 溢出判断：除了 scrollHeight，还要拿最后一个块的底边和正文内容区底边比一次。
  // 只比 scrollHeight 会漏掉末块的 margin-bottom（浏览器不计入），
  // 结果就是最后一行"量着放得下、实际被页脚压住"。
  const overflow = () => {
    const body = page.body;
    if (body.scrollHeight > body.clientHeight + 1) return true;
    const kids = body.children;
    if (!kids.length) return false;
    const cs = window.getComputedStyle(body);
    const padBottom = parseFloat(cs.paddingBottom) || 0;
    const limit = body.getBoundingClientRect().bottom - padBottom;
    const last = kids[kids.length - 1].getBoundingClientRect();
    return last.bottom > limit + 0.5;
  };

  const contBadge = () => {
    const badge = document.createElement("span");
    badge.className = "resume-cont";
    badge.textContent = lang() === "en" ? "cont." : "续";
    return badge;
  };

  const headingClone = (heading, continued) => {
    const clone = heading.cloneNode(true);
    if (!continued) return clone;
    const small = clone.querySelector("small");
    if (small) clone.insertBefore(contBadge(), small); else clone.appendChild(contBadge());
    return clone;
  };

  const openSection = (block, continued) => {
    const shell = block.cloneNode(false);
    page.body.appendChild(shell);
    const heading = block.querySelector("h2");
    if (heading) shell.appendChild(headingClone(heading, continued));
    sectionShell = shell;
    groupShell = null;
    return shell;
  };

  const openGroup = (group, continued) => {
    if (!sectionShell) {
      const shell = document.createElement("section");
      shell.className = "resume-section";
      page.body.appendChild(shell);
      sectionShell = shell;
    }
    const node = group.cloneNode(false);
    const title = group.querySelector(".resume-honor-title");
    if (title) {
      const titleClone = title.cloneNode(true);
      if (continued) titleClone.insertBefore(contBadge(), titleClone.firstChild);
      node.appendChild(titleClone);
    }
    sectionShell.appendChild(node);
    groupShell = node;
    return node;
  };

  blocks.forEach((block) => {
    if (!page) openPage();
    if (block.dataset.pageBreak === "before" && page.body.childElementCount) openPage();

    if (!block.classList.contains("resume-section")) {
      const clone = block.cloneNode(true);
      page.body.appendChild(clone);
      if (overflow()) {
        page.body.removeChild(clone);
        openPage();
        page.body.appendChild(clone);
      }
      return;
    }

    openSection(block, false);
    if (overflow()) {
      page.body.removeChild(sectionShell);
      openPage();
      openSection(block, false);
    }

    const heading = block.querySelector("h2");
    const children = Array.from(block.children).filter((child) => child !== heading);

    children.forEach((child) => {
      if (!sectionShell) openSection(block, true);

      if (!child.classList.contains("resume-honor-group")) {
        const clone = child.cloneNode(true);
        sectionShell.appendChild(clone);
        if (overflow()) {
          sectionShell.removeChild(clone);
          openPage();
          openSection(block, true);
          sectionShell.appendChild(clone);
        }
        return;
      }

      // 荣誉分组：标题跟着第一行走，行放不下就换页并把标题带过去
      const rows = Array.from(child.querySelectorAll(".resume-row"));
      openGroup(child, false);
      if (overflow()) {
        sectionShell.removeChild(groupShell);
        openPage();
        openSection(block, true);
        openGroup(child, false);
      }

      rows.forEach((row) => {
        const clone = row.cloneNode(true);
        groupShell.appendChild(clone);
        if (!overflow()) return;
        groupShell.removeChild(clone);
        openPage();
        openSection(block, true);
        openGroup(child, true);
        groupShell.appendChild(clone);
      });
    });

    if (sectionShell && !sectionShell.children.length) sectionShell.remove();
  });

  const sheets = Array.from(doc.querySelectorAll(".resume-sheet"));

  // 同一分组被拆到多页时，每段标题标明「第几–第几 / 共几项」，续页带「续」
  const segments = new Map();
  sheets.forEach((sheet) => {
    sheet.querySelectorAll(".resume-honor-group").forEach((group) => {
      const key = group.dataset.gkey;
      if (!key) return;
      if (!segments.has(key)) segments.set(key, []);
      segments.get(key).push({ group, count: group.querySelectorAll(".resume-row").length });
    });
  });
  segments.forEach((list) => {
    if (list.length < 2) return;
    // “共 N”是该分类的真实总数（可能大于本页实际排入的行数），别用本页行数去顶替
    const rendered = list.reduce((sum, item) => sum + item.count, 0);
    const declared = Number(list[0].group.dataset.gtotal);
    const total = Number.isFinite(declared) && declared > 0 ? declared : rendered;
    let start = 0;
    list.forEach(({ group, count }) => {
      const em = group.querySelector(".resume-honor-title em");
      if (em) {
        em.textContent = count > 1
          ? `${start + 1}–${start + count} · 共 ${total}`
          : `${start + 1} · 共 ${total}`;
      }
      start += count;
    });
  });

  const footText = doc.dataset.pageFoot || "";
  sheets.forEach((sheet, index) => {
    const num = sheet.querySelector(".resume-sheet-num");
    if (num) num.textContent = `${index + 1} / ${sheets.length}`;
    // 每页留一行身份信息：单页被单独转发出去也能看出这是谁的简历
    const foot = sheet.querySelector(".resume-page-foot");
    if (!foot) return;
    if (!footText || sheet.querySelector(".resume-foot, .resume-foot-mini")) {
      foot.remove();
      return;
    }
    fillPageFoot(foot, footText);
  });
}

let paginateResizeTimer = 0;
window.addEventListener("resize", () => {
  if (!doc) return;
  window.clearTimeout(paginateResizeTimer);
  paginateResizeTimer = window.setTimeout(paginateResume, 180);
});

let resumeCache = null;
let previewFull = new URLSearchParams(location.search).get("full") === "1";

function setPreviewFull(flag, { updateUrl = true } = {}) {
  previewFull = Boolean(flag);
  if (updateUrl) {
    const url = new URL(location.href);
    if (previewFull) url.searchParams.set("full", "1"); else url.searchParams.delete("full");
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
  if (resumeCache) paintPreview().catch(() => {});
}

async function paintPreview() {
  if (!doc || !resumeCache) return;
  const { profile, rSections, categories, awardCategories, rAwards, rActivities, pdfMeta } = resumeCache;

  doc.innerHTML = [
    renderHead(profile, rSections),
    renderSummary(rSections, profile),
    renderAcademic(rSections, profile),
    renderHonors(awardCategories, rAwards),
    renderActivities(categories, rActivities),
    renderWellRounded(rSections),
    previewFull ? renderAppendix(awardCategories, rAwards, appendixTailNote([profile, rSections, rAwards, rActivities], pdfMeta)) : "",
    previewFull ? "" : renderFoot([profile, rSections, rAwards, rActivities], pdfMeta)
  ].join("");
  // 重新渲染后旧的扁平快照必须作废，否则分页器会继续用上一版内容
  doc.__flatHtml = null;
  doc.classList.remove("is-paginated");
  doc.setAttribute("aria-busy", "false");
  doc.dataset.pageFoot = [
    profile ? (lang() === "en" ? (profile.english_name || profile.name) : profile.name) : "",
    profile ? [localized(profile, "school"), localized(profile, "grade")].filter(Boolean).join(" ") : "",
    profile?.email,
    profile?.phone
  ].filter(Boolean).join(" · ");
  renderPdfCard(pdfMeta);

  // 等字体就位再量高度，避免切页位置抖动
  try { await document.fonts.ready; } catch { /* 忽略 */ }
  paginateResume();

  const avatar = doc.querySelector(".resume-avatar");
  const markReady = () => document.documentElement.setAttribute("data-resume-ready", "1");
  // 分页完成即可打印；头像另外等一等，加载完成后补一个标记
  markReady();
  if (avatar && !avatar.complete) {
    const markImage = () => document.documentElement.setAttribute("data-resume-image", "1");
    avatar.addEventListener("load", markImage, { once: true });
    avatar.addEventListener("error", markImage, { once: true });
  } else {
    document.documentElement.setAttribute("data-resume-image", "1");
  }
}

async function render() {
  if (!page || !doc) return;
  if (!config.projectUrl || !config.publishableKey) {
    doc.innerHTML = '<p class="resume-loading">未配置 Supabase，无法生成简历。</p>';
    return;
  }
  const [profile, sections, awards, activities, categories, awardCategories, pdfMeta] = await Promise.all([
    selectRows("site_profile", { id: "eq.1", limit: "1" }).then((rows) => rows[0]),
    selectRows("profile_sections", { is_visible: "eq.true", order: "sort_order.asc" }),
    selectPublished("awards", { is_visible: "eq.true" }),
    selectPublished("activities", { is_visible: "eq.true" }),
    selectRows("categories", { content_type: "eq.activity", is_visible: "eq.true", order: "sort_order.asc" }),
    selectRows("categories", { content_type: "eq.award", is_visible: "eq.true", order: "sort_order.asc" }),
    loadPdfMeta()
  ]);
  awards.sort(sortByDateDesc);
  activities.sort(sortByDateDesc);

  // 「上简历」开关：数据库有 show_in_resume 字段时以它为准；没有这个字段（值为 undefined）时一律当作要上
  const onResume = (row) => row.show_in_resume !== false;
  resumeCache = {
    profile,
    sections,
    categories,
    awardCategories,
    rSections: sections.filter(onResume),
    rAwards: awards.filter(onResume),
    rActivities: activities.filter(onResume),
    pdfMeta
  };

  await paintPreview();
  window.dispatchEvent(new CustomEvent("site-data-updated"));
}

function initVersionSwitch() {
  document.querySelectorAll("[data-resume-version]").forEach((button) => {
    button.addEventListener("click", () => {
      const next = button.dataset.resumeVersion === "full";
      if (next === previewFull) return;
      setPreviewFull(next);
    });
  });
}

function initPrintMode() {
  const params = new URLSearchParams(location.search);
  if (params.get("print") === "1") document.documentElement.setAttribute("data-print", "1");
  document.querySelectorAll("[data-resume-print]").forEach((button) => {
    button.addEventListener("click", () => window.print());
  });
  document.querySelectorAll("[data-resume-print-slides]").forEach((button) => {
    button.addEventListener("click", () => {
      const frame = document.querySelector("[data-resume-slides]");
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch {
        // 跨域或被拦截时退回新窗口，用户仍能自己点打印
        const opened = window.open(frame?.dataset.src || "/files/resume-slides.html", "_blank");
        if (opened) opened.addEventListener("load", () => opened.focus(), { once: true });
      }
    });
  });
}

window.addEventListener("site-language-change", () => { if (paperRendered) render().catch(() => {}); });

// —— 视图切换：A4 版简历 / 幻灯片 ——
// 纸质版要拉数据并分页，比较重；如果直接打开 #slides，就等用户切回来再渲染。
let paperRendered = false;
function ensurePaper() {
  if (paperRendered) return;
  paperRendered = true;
  render().catch((error) => {
    if (!doc) return;
    doc.innerHTML = `<p class="resume-loading">简历加载失败：${esc(error.message)}</p>`;
    const meta = document.querySelector("[data-resume-pdf-meta]");
    if (meta) { meta.textContent = "数据加载失败"; meta.hidden = false; }
  });
}

const viewButtons = [...document.querySelectorAll("[data-resume-view]")];
const viewPanels = {
  paper: document.querySelector('[data-resume-panel="paper"]'),
  slides: document.querySelector('[data-resume-panel="slides"]')
};
const slidesFrame = document.querySelector("[data-resume-slides]");

function setResumeView(view, { updateHash = true } = {}) {
  const target = view === "slides" ? "slides" : "paper";
  viewButtons.forEach((button) => {
    const active = button.dataset.resumeView === target;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
  });
  Object.entries(viewPanels).forEach(([key, panel]) => { if (panel) panel.hidden = key !== target; });
  document.querySelectorAll("[data-resume-actions]").forEach((group) => {
    group.hidden = group.dataset.resumeActions !== target;
  });
  if (target === "slides") {
    if (slidesFrame && !slidesFrame.getAttribute("src")) slidesFrame.src = slidesFrame.dataset.src;
  } else {
    ensurePaper();
  }
  if (updateHash) {
    const url = target === "slides" ? `${location.pathname}${location.search}#slides` : `${location.pathname}${location.search}`;
    history.replaceState(null, "", url);
  }
}

viewButtons.forEach((button) => button.addEventListener("click", () => setResumeView(button.dataset.resumeView)));
// 幻灯片 iframe 首次加载时，浏览器可能还没算好高度，补发一次 resize 让内部重新适配
slidesFrame?.addEventListener("load", () => {
  try { slidesFrame.contentWindow.dispatchEvent(new Event("resize")); } catch { /* 跨域就算了 */ }
});
document.querySelector("[data-resume-slides-full]")?.addEventListener("click", () => {
  if (slidesFrame?.requestFullscreen) slidesFrame.requestFullscreen().catch(() => {});
});
window.addEventListener("hashchange", () => setResumeView(location.hash === "#slides" ? "slides" : "paper", { updateHash: false }));

/* —— 下载二次确认：点下载先弹窗说明文件信息，确认后才真正触发下载 —— */
function initDownloadConfirm() {
  const modal = document.querySelector("[data-resume-modal]");
  if (!modal) return;
  const titleNode = modal.querySelector("[data-resume-modal-title]");
  const metaNode = modal.querySelector("[data-resume-modal-meta]");
  const okNode = modal.querySelector("[data-resume-modal-ok]");
  const tips = modal.querySelectorAll(".resume-modal-tips li");
  let current = null;
  let lastFocus = null;

  const open = (link) => {
    current = { href: link.getAttribute("href"), name: link.getAttribute("download") || "" };
    const isSlides = link.dataset.resumeDownload === "slides";
    const isFull = link.dataset.resumeVersion === "full";
    const fullPages = link.dataset.pages || "";
    titleNode.textContent = isSlides ? "下载幻灯片版 PDF" : isFull ? "下载完整版 A4 PDF" : "下载 A4 版简历 PDF";
    if (tips[0]) {
      tips[0].textContent = isSlides
        ? "16:9 横版共 9 页，适合投屏演示或线上转发。"
        : isFull
          ? `A4 版式共 ${fullPages || "若干"} 页：前两页同标准版，第三页起是获奖统计与全部奖项明细。`
          : "A4 版式共 2 页，可直接打印或作为附件发送。";
    }
    const stamp = document.querySelector("[data-resume-pdf-meta]");
    const detail = stamp && !stamp.hidden ? stamp.textContent.trim() : "";
    metaNode.textContent = isSlides
      ? `幻灯片 PDF · ${detail || "演示版简历"}`
      : isFull
        ? "A4 完整版 · 含获奖统计与全量明细"
        : `A4 PDF · ${detail || "简历正文"}`;
    okNode.setAttribute("href", current.href);
    if (current.name) okNode.setAttribute("download", current.name); else okNode.removeAttribute("download");
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.documentElement.setAttribute("data-resume-modal-open", "1");
    okNode.focus({ preventScroll: true });
  };

  const close = () => {
    modal.hidden = true;
    document.documentElement.removeAttribute("data-resume-modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };

  document.addEventListener("click", (event) => {
    const cancel = event.target.closest("[data-resume-modal-cancel]");
    if (cancel) { event.preventDefault(); close(); return; }
    const trigger = event.target.closest("[data-resume-pdf-download],[data-resume-download]");
    if (!trigger) return;
    event.preventDefault();
    open(trigger);
  });

  okNode.addEventListener("click", (event) => {
    // 交给浏览器原生下载；这里只负责关窗，避免弹窗挡住进度提示
    event.stopPropagation();
    setTimeout(close, 0);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) { event.preventDefault(); close(); }
  });

  // 弹窗里的「复制链接」：优先用剪贴板 API，不行退回 selection + execCommand
  modal.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-resume-modal-copy]");
    if (!button) return;
    const urlNode = modal.querySelector("[data-resume-modal-url]");
    const text = (urlNode?.getAttribute("href") || urlNode?.textContent || "").trim();
    if (!text) return;
    // 剪贴板 API 在某些浏览器/无焦点状态下会一直挂着，加个 700ms 竞速，超时就退回 execCommand
    let ok = false;
    if (navigator.clipboard?.writeText) {
      ok = await Promise.race([
        navigator.clipboard.writeText(text).then(() => true).catch(() => false),
        new Promise((resolve) => window.setTimeout(() => resolve(false), 700))
      ]);
    }
    if (!ok) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.cssText = "position:absolute;left:-9999px;top:0";
      document.body.appendChild(area);
      area.focus();
      area.select();
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      area.remove();
    }
    button.textContent = ok ? "已复制" : "复制失败";
    button.classList.toggle("is-done", ok);
    window.clearTimeout(button._timer);
    button._timer = window.setTimeout(() => {
      button.textContent = "复制";
      button.classList.remove("is-done");
    }, 1800);
  });
}

initPrintMode();
initDownloadConfirm();
initVersionSwitch();
// 工具条的两组元信息（2 页 / 9 页、更新时间）与当前看哪一版无关，先拉一次填好
loadPdfMeta().then((meta) => { if (meta) renderPdfCard(meta); }).catch(() => {});
const wantsSlides = location.hash === "#slides" || new URLSearchParams(location.search).get("view") === "slides";
setResumeView(wantsSlides ? "slides" : "paper", { updateHash: false });
