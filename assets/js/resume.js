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

function renderHead(profile) {
  const name = lang() === "en" ? (profile.english_name || profile.name) : profile.name;
  const english = lang() === "en" ? "陈瑾辰" : (profile.english_name || "");
  const meta = [localized(profile, "school"), localized(profile, "grade"), localized(profile, "class_name")]
    .filter(Boolean).join(" · ");
  const avatar = profile.avatar_url || "/images/portrait.png";
  const contact = [
    `<a class="resume-contact-home" href="https://ichenjinchen.ai2x.site/">${lang() === "en" ? "Portfolio" : "个人主页"} · ichenjinchen.ai2x.site</a>`,
    profile.email ? `<a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a>` : "",
    profile.phone ? `<a href="tel:${esc(profile.phone)}">${esc(profile.phone)}</a>` : "",
    localized(profile, "location")
  ].filter(Boolean);
  return `
    <header class="resume-head">
      <div>
        <p class="resume-eyebrow">2027 届小升初 · ${lang() === "en" ? "Résumé" : "个人简历"}</p>
        <h1 class="resume-name">${esc(name)}${english ? `<span>${esc(english)}</span>` : ""}</h1>
        <p class="resume-role">${esc(meta)}</p>
        <ul class="resume-contact">${contact.map((item) => `<li>${item}</li>`).join("")}</ul>
      </div>
      <img class="resume-avatar" src="${esc(avatar)}" alt="${esc(name)}" decoding="async">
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
  const lead = [];
  const items = [];
  String(raw).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).forEach((line) => {
    const text = line.replace(/^[-*·]\s*/, "");
    const at = text.search(/[｜|]/);
    if (at > 0 && at <= 20) {
      items.push({ title: text.slice(0, at).trim(), body: text.slice(at + 1).trim() });
    } else {
      lead.push(text);
    }
  });
  return items.length ? { lead: lead.join(" "), items } : null;
}

function renderSummary(sections, profile) {
  const override = summaryOverride(sections);
  const overview = sectionOf(sections, "overview", "概览", "介绍");
  const leadRaw = overview ? localized(overview, "body_markdown") : localized(profile, "short_tagline");
  const lead = override ? override.lead : digestText(leadRaw, 58);
  const items = override ? override.items : SUMMARY_ORDER.map(([key, title]) => {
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
  if (!lead && !items.length) return "";
  return `
    <section class="resume-section">
      <h2>个人概览<small>Profile</small></h2>
      ${lead ? `<p class="resume-overview-lead">${esc(lead)}</p>` : ""}
      ${items.length ? `<ol class="resume-overview-list">${items.map((item, index) => `
        <li class="resume-overview-item"><span class="resume-overview-no">${index + 1}</span><p class="resume-overview-text"><strong>${esc(item.title)}</strong>${esc(item.body)}</p></li>`).join("")}</ol>` : ""}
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
            <span class="resume-row-tag" data-level="${levelKey(localized(row, "level"))}">${esc([localized(row, "result"), localized(row, "level")].filter(Boolean).join(" · "))}</span>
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

function renderPdfCard(meta) {
  const card = document.querySelector("[data-resume-pdf-card]");
  if (!card) return;
  const state = card.querySelector("[data-resume-pdf-state]");
  const metaNode = card.querySelector("[data-resume-pdf-meta]");
  const download = card.querySelector("[data-resume-pdf-download]");
  const pages = meta?.pages ? `${meta.pages} 页` : "";
  const size = meta?.bytes ? `${(meta.bytes / 1024 / 1024).toFixed(1)} MB` : "";
  if (meta?.file) {
    state.textContent = "已生成";
    state.className = "db-pdf-state is-ok";
    metaNode.textContent = [pages, size, meta.generatedAt ? `更新于 ${formatDate(meta.generatedAt, true)}` : ""].filter(Boolean).join(" · ");
    metaNode.hidden = false;
    if (download) {
      download.href = `/files/${meta.file}`;
      download.setAttribute("download", "陈瑾辰-简历.pdf");
      download.hidden = false;
    }
  } else {
    state.textContent = "尚未生成";
    state.className = "db-pdf-state is-stale";
    metaNode.textContent = "可先用“打印 / 另存为 PDF”导出；下次部署会自动生成。";
    metaNode.hidden = false;
    if (download) download.hidden = true;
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

  doc.innerHTML = [
    renderHead(profile),
    renderSummary(sections, profile),
    renderAcademic(sections, profile),
    renderHonors(awardCategories, awards),
    renderActivities(categories, activities),
    renderWellRounded(sections),
    renderFoot([profile, sections, awards, activities], pdfMeta)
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
  document.querySelector("[data-resume-print]")?.addEventListener("click", () => window.print());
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
    const state = document.querySelector("[data-resume-pdf-state]");
    if (state) { state.textContent = "加载失败"; state.className = "db-pdf-state is-error"; }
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

initPrintMode();
const wantsSlides = location.hash === "#slides" || new URLSearchParams(location.search).get("view") === "slides";
setResumeView(wantsSlides ? "slides" : "paper", { updateHash: false });
