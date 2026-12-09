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

function renderHonors(categories, awards) {
  if (!awards.length) return "";
  const byCategory = categories
    .map((category) => ({ category, rows: awards.filter((row) => row.category_id === category.id).sort(sortRows).slice(0, 5) }))
    .filter((group) => group.rows.length);
  const groups = byCategory.map(({ category, rows }) => {
    const total = awards.filter((row) => row.category_id === category.id).length;
    return `
      <div class="resume-honor-group">
        <p class="resume-honor-title">${esc(localized(category, "name"))}<em>${total} 项</em></p>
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
      <p class="resume-note">共 ${awards.length} 项荣誉，完整清单与获奖证明见站点“荣誉”页。</p>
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

function renderAppendix(awardCategories, awards) {
  if (!awards.length) return "";
  const groups = awardCategories
    .map((category) => ({ category, rows: awards.filter((row) => row.category_id === category.id).sort(sortRows) }))
    .filter((group) => group.rows.length);
  if (!groups.length) return "";

  const total = awards.length;
  const gold = awards.filter((row) => isGoldAward(row)).length;
  const topResult = awards.filter((row) => /特等奖|超级金奖|金奖|一等奖|第一名|冠军|晋级/.test(
    [localized(row, "result"), localized(row, "level"), localized(row, "title")].join(" ")
  )).length;
  const national = awards.filter((row) => ["international", "national"].includes(levelKey(localized(row, "level")))).length;

  const stats = [
    [total, "获奖总数"],
    [gold, "重点（金标）"],
    [topResult, "一等奖及以上"],
    [national, "国家级 / 国际级"]
  ].map(([value, label]) => `
    <div class="resume-stat"><b>${value}</b><span>${esc(label)}</span></div>`).join("");

  // 饼图用 conic-gradient 画，完全不依赖外部库，打印也不会掉
  let cursor = 0;
  const slices = groups.map((group, index) => {
    const color = APPENDIX_COLORS[index % APPENDIX_COLORS.length];
    const from = (cursor / total) * 100;
    cursor += group.rows.length;
    const to = (cursor / total) * 100;
    return `${color} ${from.toFixed(2)}% ${to.toFixed(2)}%`;
  }).join(", ");

  const legend = groups.map((group, index) => {
    const color = APPENDIX_COLORS[index % APPENDIX_COLORS.length];
    const pct = Math.round((group.rows.length / total) * 100);
    return `<li><i style="background:${color}"></i><span class="lg-name">${esc(localized(group.category, "name"))}</span>
      <span class="lg-num">${group.rows.length} 项 · ${pct}%</span></li>`;
  }).join("");

  const detail = groups.map(({ category, rows }) => `
    <div class="resume-honor-group">
      <p class="resume-honor-title">${esc(localized(category, "name"))}<em>${rows.length} 项</em></p>
      ${rows.map((row) => `
        <div class="resume-row">
          <span class="resume-row-date">${esc(row.display_date || "")}</span>
          <span class="resume-row-main">${esc(localized(row, "title"))}${localized(row, "description") ? `<small>${esc(localized(row, "description"))}</small>` : ""}</span>
          <span class="resume-row-tag" data-level="${levelKey(localized(row, "level"))}" data-gold="${isGoldAward(row) ? "true" : "false"}">${esc([localized(row, "result"), localized(row, "level")].filter(Boolean).join(" · "))}</span>
        </div>`).join("")}
    </div>`).join("");

  return `
    <section class="resume-section resume-appendix" data-page-break="before">
      <h2>附件 · 获奖统计与全量明细<small>Awards</small></h2>
      <div class="resume-stat-grid">${stats}</div>
      <div class="resume-chart">
        <div class="resume-pie" style="background:conic-gradient(${slices})">
          <span class="resume-pie-center"><b>${total}</b><em>项</em></span>
        </div>
        <ul class="resume-legend">${legend}</ul>
      </div>
      ${detail}
      <p class="resume-note">统计与明细均覆盖上简历的全部 ${total} 项荣誉，按分类与时间排列；获奖证明可在站点“荣誉”页查看。</p>
    </section>`;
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
        <p class="resume-foot-meta">${lang() === "en" ? "Portfolio" : "个人主页"} ichenjinchen.ai2x.site${generated ? ` · ${t("resumeGenerated", "PDF 生成于")} ${esc(generated)}` : ""}</p>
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
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function stampText(pages, generatedAt, sizeBytes) {
  return [
    pages ? `${pages} 页` : "",
    sizeBytes
      ? (sizeBytes >= 1048576 ? `${(sizeBytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`)
      : "",
    shortStamp(generatedAt) ? `更新于 ${shortStamp(generatedAt)}` : ""
  ].filter(Boolean).join(" · ");
}

function renderPdfCard(meta) {
  const metaNode = document.querySelector("[data-resume-pdf-meta]");
  const download = document.querySelector("[data-resume-pdf-download]");
  const fullDownload = document.querySelector("[data-resume-full-download]");
  const slidesMeta = document.querySelector("[data-resume-slides-meta]");
  const slidesDownload = document.querySelector("[data-resume-slides-download]");

  if (meta?.file) {
    if (metaNode) {
      metaNode.textContent = stampText(meta.pages, meta.generatedAt, meta.bytes) || "A4 PDF 已生成";
      metaNode.hidden = false;
    }
    if (download) {
      download.href = `/files/${meta.file}`;
      download.setAttribute("download", "陈瑾辰-简历.pdf");
    }
  } else if (metaNode) {
    metaNode.textContent = "PDF 待下次部署生成";
    metaNode.hidden = false;
  }

  // 完整版：标准 2 页 + 获奖统计与全量明细
  if (fullDownload && meta?.fullFile) {
    fullDownload.href = `/files/${meta.fullFile}`;
    fullDownload.setAttribute("download", "陈瑾辰-简历-完整版.pdf");
    if (meta.fullPages) {
      fullDownload.dataset.pages = String(meta.fullPages);
      fullDownload.title = `共 ${meta.fullPages} 页：前两页同标准版，另附获奖统计与全部奖项明细`;
    }
  }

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
  doc.innerHTML = "";
  doc.classList.add("is-paginated");

  const makeSheet = () => {
    const sheet = document.createElement("article");
    sheet.className = "resume-sheet";
    sheet.innerHTML = '<span class="resume-sheet-num" aria-hidden="true"></span><div class="resume-sheet-body"></div>';
    doc.appendChild(sheet);
    return { sheet, body: sheet.querySelector(".resume-sheet-body") };
  };

  let page = makeSheet();
  const overflow = () => page.body.scrollHeight > page.body.clientHeight + 1;
  const newPage = () => { page = makeSheet(); };

  const appendHeading = (shell, heading) => {
    if (!heading) return;
    const clone = heading.cloneNode(true);
    clone.classList.add("is-continued");
    const badge = document.createElement("span");
    badge.className = "resume-cont";
    badge.textContent = lang() === "en" ? "cont." : "续";
    clone.insertBefore(badge, clone.querySelector("small"));
    shell.appendChild(clone);
  };

  const openHonorGroup = (shell, group, title) => {
    const node = group.cloneNode(false);
    if (title) node.appendChild(title.cloneNode(true));
    shell.appendChild(node);
    return node;
  };

  const splitHonorGroup = (group, shell, section, heading) => {
    const title = group.querySelector(".resume-honor-title");
    const rows = Array.from(group.querySelectorAll(".resume-row"));
    let holder = openHonorGroup(shell, group, title);
    if (overflow()) {
      shell.removeChild(holder);
      newPage();
      shell = section.cloneNode(false);
      page.body.appendChild(shell);
      appendHeading(shell, heading);
      holder = openHonorGroup(shell, group, title);
    }
    rows.forEach((row) => {
      const clone = row.cloneNode(true);
      holder.appendChild(clone);
      if (!overflow()) return;
      holder.removeChild(clone);
      newPage();
      shell = section.cloneNode(false);
      page.body.appendChild(shell);
      appendHeading(shell, heading);
      holder = openHonorGroup(shell, group, title);
      holder.appendChild(clone);
    });
    return shell;
  };

  blocks.forEach((block) => {
    if (block.dataset.pageBreak === "before" && page.body.childElementCount) newPage();
    if (!block.classList.contains("resume-section")) {
      if (!page.body.appendChild(block.cloneNode(true)) || overflow()) {
        page.body.removeChild(page.body.lastElementChild);
        newPage();
        page.body.appendChild(block.cloneNode(true));
      }
      return;
    }

    let shell = block.cloneNode(false);
    page.body.appendChild(shell);
    if (overflow()) {
      page.body.removeChild(shell);
      newPage();
      shell = block.cloneNode(false);
      page.body.appendChild(shell);
    }

    const heading = block.querySelector("h2");
    if (heading) shell.appendChild(heading.cloneNode(true));

    const children = Array.from(block.children).filter((node) => node !== heading);
    children.forEach((child) => {
      const clone = child.cloneNode(true);
      shell.appendChild(clone);
      if (!overflow()) return;

      shell.removeChild(clone);
      if (child.classList.contains("resume-honor-group")) {
        shell = splitHonorGroup(child, shell, block, heading);
        return;
      }

      newPage();
      shell = block.cloneNode(false);
      page.body.appendChild(shell);
      appendHeading(shell, heading);
      shell.appendChild(clone);
    });

    if (!shell.children.length) shell.remove();
  });

  const sheets = Array.from(doc.querySelectorAll(".resume-sheet"));
  sheets.forEach((sheet, index) => {
    const num = sheet.querySelector(".resume-sheet-num");
    if (num) num.textContent = `${index + 1} / ${sheets.length}`;
  });
}

let paginateResizeTimer = 0;
window.addEventListener("resize", () => {
  if (!doc) return;
  window.clearTimeout(paginateResizeTimer);
  paginateResizeTimer = window.setTimeout(paginateResume, 180);
});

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
  const rSections = sections.filter(onResume);
  const rAwards = awards.filter(onResume);
  const rActivities = activities.filter(onResume);

  const fullVersion = new URLSearchParams(location.search).get("full") === "1";

  doc.innerHTML = [
    renderHead(profile, rSections),
    renderSummary(rSections, profile),
    renderAcademic(rSections, profile),
    renderHonors(awardCategories, rAwards),
    renderActivities(categories, rActivities),
    renderWellRounded(rSections),
    fullVersion ? renderAppendix(awardCategories, rAwards) : "",
    renderFoot([profile, rSections, rAwards, rActivities], pdfMeta)
  ].join("");
  doc.setAttribute("aria-busy", "false");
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
  window.dispatchEvent(new CustomEvent("site-data-updated"));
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
    const isFull = link.hasAttribute("data-resume-full-download");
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
    const trigger = event.target.closest("[data-resume-pdf-download],[data-resume-full-download],[data-resume-download]");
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
// 工具条的两组元信息（2 页 / 9 页、更新时间）与当前看哪一版无关，先拉一次填好
loadPdfMeta().then((meta) => { if (meta) renderPdfCard(meta); }).catch(() => {});
const wantsSlides = location.hash === "#slides" || new URLSearchParams(location.search).get("view") === "slides";
setResumeView(wantsSlides ? "slides" : "paper", { updateHash: false });
