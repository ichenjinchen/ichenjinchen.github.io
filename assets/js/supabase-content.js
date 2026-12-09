const status = document.querySelector("[data-db-status]");
const page = document.querySelector("[data-db-page]");
const config = {
  projectUrl: document.querySelector('meta[name="supabase-project-url"]')?.content || "",
  publishableKey: document.querySelector('meta[name="supabase-publishable-key"]')?.content || ""
};
let siteProfileRequest;
let renderedContent;

const currentLanguage = () => window.SiteI18n?.language || "zh";
const text = (key, fallback = "") => window.SiteI18n?.text(key, fallback) || fallback || key;
const localized = (row, field, fallback = "") => window.SiteI18n?.localized(row, field, fallback) || fallback;

function renderAllContent() {
  if (!renderedContent) return;
  const { profile, sections, awards, activities, awardCategories, activityCategories } = renderedContent;
  renderSidebarProfile(profile);
  renderSiteFooter(profile);
  renderProfileSummary(profile, sections);
  renderProfileSections(sections);
  renderFeaturedAwards(awardCategories, awards);
  renderFeaturedActivities(activityCategories, activities);
  const mergedActivities = mergeStudyTourCategories(activityCategories, activities);
  renderCategoryNav([...awardCategories, ...mergedActivities.categories], page.dataset.pageType === "activities", page.dataset.pageType === "activities" ? mergedActivities.activities : awards);
  renderAwards(awardCategories, awards);
  renderActivities(mergedActivities.categories, mergedActivities.activities);
}

window.addEventListener("site-language-change", renderAllContent);

function levelClass(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (/国际|international/i.test(raw)) return "is-international";
  if (/全国|national/i.test(raw)) return "is-national";
  if (/区|district/i.test(raw)) return "is-district";
  if (/市|city|municipal/i.test(raw)) return "is-city";
  if (/校|school/i.test(raw)) return "is-school";
  return "";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// 同一次浏览会话里缓存公开数据，来回切页不再重复跨洋请求（后台保存时会清空）
// 数据缓存：localStorage 存一周，进站先用缓存立刻渲染，网络数据回来后静默替换。
// 原来是 sessionStorage + 60 秒，超过一分钟再切页就要重新等一次跨洋请求，这就是“卡顿”的来源。
const CONTENT_CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
// 缓存只用来「先把内容画出来」，超过这个时间就必定回源校验一次。
// 原来是 5 分钟：后台改完刷新页面还可能读到旧值，所以压到 20 秒。
const CONTENT_CACHE_FRESH = 20 * 1000;
// 缓存前缀带版本号：改了数据结构或想强制所有访客重新拉一次数据时，升版本号即可。
const CACHE_PREFIX = "sb:v2:";
function readCacheEntry(key) {
  try {
    const store = window.localStorage;
    const raw = store.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || Date.now() - entry.t > CONTENT_CACHE_TTL) return null;
    return entry;
  } catch { return null; }
}
function readContentCache(key) {
  const entry = readCacheEntry(key);
  return entry ? entry.d : null;
}
function writeContentCache(key, data) {
  try { window.localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: data })); } catch { /* 配额满就算了 */ }
}
function clearContentCache() {
  try {
    // 只清自己的数据缓存（sb:v2:…）。Supabase 的登录态键是 "sb-<ref>-auth-token"，
    // 用 "sb" 当条件会连登录态一起删掉。
    Object.keys(window.localStorage).filter((key) => key.startsWith(CACHE_PREFIX)).forEach((key) => window.localStorage.removeItem(key));
    Object.keys(sessionStorage).filter((key) => key.startsWith(CACHE_PREFIX)).forEach((key) => sessionStorage.removeItem(key));
  } catch { /* 忽略 */ }
}

function rowsUrl(table, filters = {}) {
  const query = new URLSearchParams({ select: "*", ...filters });
  return `${config.projectUrl.replace(/\/$/, "")}/rest/v1/${table}?${query}`;
}

async function fetchRows(url) {
  const response = await fetch(url, {
    headers: {
      apikey: config.publishableKey,
      Authorization: `Bearer ${config.publishableKey}`
    }
  });
  if (!response.ok) throw new Error(`Supabase 请求失败（${response.status}）：${await response.text()}`);
  const data = await response.json();
  writeContentCache(`${CACHE_PREFIX}${url}`, data);
  return data;
}

async function selectRows(table, filters = {}) {
  const url = rowsUrl(table, filters);
  const cached = readContentCache(`${CACHE_PREFIX}${url}`);
  if (cached) return cached;
  return fetchRows(url);
}

// 只取“已发布”的内容。迁移 SQL 尚未执行时（is_published 列还不存在）自动回退，
// 保证老库也能正常渲染，不会因为一次前端升级把站点弄挂。
async function selectPublished(table, filters = {}) {
  try {
    return await selectRows(table, { ...filters, is_published: "eq.true" });
  } catch (error) {
    if (/is_published/i.test(String(error?.message || ""))) return selectRows(table, filters);
    throw error;
  }
}

function getSiteProfile() {
  if (!siteProfileRequest) {
    siteProfileRequest = selectRows("site_profile", { "id": "eq.1", limit: "1" }).then((rows) => rows[0] || null);
  }
  return siteProfileRequest;
}

// 存储桶里存的是相对路径（如 awards/202611/xxx.webp），历史数据里可能是完整网址或站内路径。
// 三种情况都统一转成可直接渲染的地址。
function assetUrl(value) {
  const path = String(value || "").trim();
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/") && !path.startsWith("//")) return path;
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return "";
  const bucket = "resume-assets";
  const relative = path.startsWith(`${bucket}/`) ? path.slice(bucket.length + 1) : path;
  return `${config.projectUrl.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${relative.split("/").map(encodeURIComponent).join("/")}`;
}

const isPdfPath = (url) => /\.pdf(?:$|[?#])/i.test(String(url || ""));

// 简历页等其它脚本也要把 storage 路径翻成公网地址
window.siteAssetUrl = assetUrl;

function proofItems(row) {
  const stored = Array.isArray(row.certificate_paths) ? row.certificate_paths : [];
  const legacy = String(row.certificate_url || "").trim();
  return [...stored, ...(legacy ? [legacy] : [])].map(assetUrl).filter(Boolean);
}

function proofGallery(row) {
  const items = proofItems(row);
  if (!items.length) return "";
  const title = localized(row, "title");
  return `
        <div class="db-award-proofs">${items.map((url, index) => isPdfPath(url)
    ? `<a class="db-award-proof db-award-proof-file" href="${escapeHtml(url)}" target="_blank" rel="noopener">PDF 证明</a>`
    : `<a class="db-award-proof" href="${escapeHtml(url)}" target="_blank" rel="noopener"><img src="${escapeHtml(url)}" alt="${escapeHtml(title ? `${title} ` : "")}证明 ${index + 1}" loading="lazy" decoding="async"></a>`).join("")}</div>`;
}

function sidebarAvatarUrl(value) {
  const path = String(value || "").trim();
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/") && !path.startsWith("//")) return path;
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return "";
  return `/images/${path.replace(/^\/+/, "").replace(/^images\//, "")}`;
}

function sidebarExternalUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function renderSidebarProfile(profile) {
  const target = document.querySelector("[data-sidebar-profile]");
  if (!target || !profile) return;

  const setText = (key, value, fallback = "") => {
    const element = target.querySelector(`[data-sidebar-field="${key}"]`);
    if (!element) return;
    const text = String(value || fallback || "").trim();
    if (["location", "employer"].includes(key)) {
      const valueElement = target.querySelector(`[data-sidebar-value="${key}"]`);
      if (valueElement) valueElement.textContent = text;
    } else {
      element.textContent = text;
    }
    element.hidden = !text;
  };

  setText("name", currentLanguage() === "en"
    ? (profile.sidebar_name_en || profile.english_name)
    : profile.sidebar_name, profile.name);
  if ("sidebar_pronouns" in profile) setText("pronouns", localized(profile, "sidebar_pronouns"));
  if ("sidebar_bio" in profile) setText("bio", localized(profile, "sidebar_bio"));
  setText("location", localized(profile, "location"));
  setText("employer", localized(profile, "school"));

  const avatar = target.querySelector('[data-sidebar-field="avatar"]');
  const avatarUrl = "sidebar_avatar_url" in profile ? sidebarAvatarUrl(profile.sidebar_avatar_url) : "";
  if (avatar && avatarUrl) {
    avatar.src = avatarUrl;
    avatar.alt = String(profile.sidebar_name_en || profile.sidebar_name || profile.english_name || profile.name || "个人头像");
  }

  const email = String(profile.email || "").trim();
  const emailItem = target.querySelector('[data-sidebar-field="email"]');
  const emailLink = target.querySelector('[data-sidebar-link="email"]');
  if (emailItem && emailLink) {
    emailItem.hidden = !email;
    if (email) emailLink.href = `mailto:${email}`;
  }

  const websiteUrl = sidebarExternalUrl(profile.sidebar_website_url);
  const websiteItem = target.querySelector('[data-sidebar-field="website"]');
  const websiteLink = target.querySelector('[data-sidebar-link="website"]');
  if (websiteItem && websiteLink && "sidebar_website_url" in profile) {
    websiteItem.hidden = !websiteUrl;
    if (websiteUrl) websiteLink.href = websiteUrl;
  }

  const githubUrl = "sidebar_github_url" in profile ? sidebarExternalUrl(profile.sidebar_github_url) : "";
  const githubItem = target.querySelector('[data-sidebar-field="github"]');
  const githubLink = target.querySelector('[data-sidebar-link="github"]');
  if (githubItem && githubLink && "sidebar_github_url" in profile) {
    githubItem.hidden = !githubUrl;
    if (githubUrl) githubLink.href = githubUrl;
  }
}

// 全站页脚：姓名 / 学校 / 邮箱 / 手机，数据来自 Supabase 的 profile
function renderSiteFooter(profile) {
  if (!profile) return;
  const name = document.querySelector("[data-footer-name]");
  if (name && profile.name) name.textContent = profile.name;

  const english = document.querySelector("[data-footer-english]");
  if (english && profile.english_name) english.textContent = profile.english_name;

  const school = document.querySelector("[data-footer-school]");
  if (school) {
    const parts = [
      localized(profile, "school"),
      localized(profile, "grade"),
      localized(profile, "class_name"),
      localized(profile, "location")
    ].filter(Boolean);
    if (parts.length) school.textContent = parts.join(" · ");
  }

  const email = document.querySelector("[data-footer-email]");
  if (email && profile.email) {
    email.textContent = profile.email;
    email.href = `mailto:${profile.email}`;
  }

  const phone = document.querySelector("[data-footer-phone]");
  if (phone && profile.phone) {
    phone.textContent = profile.phone;
    phone.href = `tel:${String(profile.phone).replace(/[^\d+]/g, "")}`;
  }

  const updated = document.querySelector("[data-data-updated]");
  if (updated && !updated.dataset.timestamp && profile.updated_at) {
    updated.dataset.timestamp = formatDataUpdatedAt(profile.updated_at);
    updated.hidden = !updated.dataset.timestamp;
    window.dispatchEvent(new CustomEvent("site-data-updated"));
  }
}

// 侧栏（如果页面有）与页脚共用同一次 profile 请求
async function loadSiteProfile() {
  const hasSidebar = Boolean(document.querySelector("[data-sidebar-profile]"));
  const hasFooter = Boolean(document.querySelector("[data-footer-name]"));
  if ((!hasSidebar && !hasFooter) || !config.projectUrl || !config.publishableKey) return;
  try {
    const profile = await getSiteProfile();
    if (hasSidebar) renderSidebarProfile(profile);
    renderSiteFooter(profile);
  } catch {
    // 接口不可用时保留 Jekyll 渲染的静态文案
  }
}

function setStatus(message, type = "info") {
  if (!status) return;
  status.textContent = message;
  status.dataset.statusType = type;
  status.hidden = !message;
}

function formatDataUpdatedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(date).reduce((result, part) => {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

function setDataUpdatedAt(rows) {
  const target = document.querySelector("[data-data-updated]");
  if (!target) return;
  const timestamps = rows
    .flatMap((row) => Array.isArray(row) ? row : [row])
    .map((row) => row?.updated_at)
    .filter(Boolean)
    .map((value) => ({ value, time: Date.parse(value) }))
    .filter(({ time }) => !Number.isNaN(time));
  const latest = timestamps.sort((a, b) => b.time - a.time)[0];
  target.dataset.timestamp = latest ? formatDataUpdatedAt(latest.value) : "";
  target.hidden = !target.dataset.timestamp;
  window.dispatchEvent(new CustomEvent("site-data-updated"));
}

function sortByDateDesc(a, b) {
  return String(b.sort_date || b.display_date || "").localeCompare(String(a.sort_date || a.display_date || ""));
}

function sortRows(a, b) {
  return (Number(b.is_pinned) - Number(a.is_pinned))
    || (Number(a.pin_order || 1000) - Number(b.pin_order || 1000))
    || sortByDateDesc(a, b)
    || (Number(a.sort_order || 1000) - Number(b.sort_order || 1000));
}

function categoryClass(category) {
  return `db-accent-${category?.accent_color || "gray"}`;
}

function renderMarkdown(value) {
  const lines = String(value || "").split(/\r?\n/);
  const inline = (text) => escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`(.+?)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
  let html = "";
  let listOpen = false;
  let tableOpen = false;
  let tableHead = false;
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (/^\|.*\|$/.test(trimmed)) {
      const cells = trimmed.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
      if (/^\s*:?[-]+:?\s*$/.test(cells[0])) return;
      if (listOpen) { html += "</ul>"; listOpen = false; }
      if (!tableOpen) { html += "<table><thead>"; tableOpen = true; tableHead = true; }
      const tag = tableHead ? "th" : "td";
      html += `<tr>${cells.map((cell) => `<${tag}>${inline(cell)}</${tag}>`).join("")}</tr>`;
      if (tableHead) { html += "</thead><tbody>"; tableHead = false; }
      return;
    }
    if (tableOpen) { html += "</tbody></table>"; tableOpen = false; }
    if (/^\s*[-*]\s+/.test(trimmed)) {
      if (!listOpen) { html += "<ul>"; listOpen = true; }
      html += `<li>${inline(trimmed.replace(/^\s*[-*]\s+/, ""))}</li>`;
      return;
    }
    if (listOpen) { html += "</ul>"; listOpen = false; }
    if (!trimmed) return;
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    html += heading ? `<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>` : `<p>${inline(trimmed)}</p>`;
  });
  if (listOpen) html += "</ul>";
  if (tableOpen) html += "</tbody></table>";
  return html;
}

function findSection(sections, ...keys) {
  // 先按 section_key 精确匹配：模糊匹配会把「review/简历概览」之类的行抢走
  // （sort_order 更小的 resume_summary 标题里也含「概览」，曾经因此取错区块）。
  const exact = sections.find((section) => keys.some(
    (key) => String(section.section_key || "").toLowerCase() === key.toLowerCase()
  ));
  if (exact) return exact;
  return sections.find((section) => keys.some((key) => {
    const value = `${section.section_key} ${section.title}`.toLowerCase();
    return value.includes(key.toLowerCase());
  }));
}

function groupedCategories(categories, rows) {
  const byId = new Map(categories.map((category) => [category.id, { category, rows: [] }]));
  rows.forEach((row) => {
    const group = byId.get(row.category_id);
    if (group) group.rows.push(row);
  });
  return categories.map((category) => byId.get(category.id)).filter((group) => group && group.rows.length);
}

function mergeStudyTourCategories(categories, activities) {
  const study = categories.find((category) => category.slug === "study-tour");
  const technology = categories.find((category) => category.slug === "technology");
  if (!study) return { categories, activities };
  const mergedStudy = {
    ...study,
    name: "研学实践",
    name_en: study.name_en || "Study & practice",
    description: study.description || "科技、校园与社会实践的研学记录。",
    description_en: study.description_en || "Experiences in technology, school and community activities."
  };
  if (technology) {
    activities.forEach((row) => {
      if (row.category_id === technology.id) row.category_id = study.id;
    });
  }
  return {
    categories: categories.filter((category) => category.id !== technology?.id).map((category) => category.id === study.id ? mergedStudy : category),
    activities
  };
}

// 后台 Markdown 编辑器复用同一套渲染，保证预览和线上显示一致
window.renderSiteMarkdown = renderMarkdown;

// 首页姓名下方的图标链接（GitHub / Google Scholar / 个人网站），
// 数据来自 site_profile.header_links：{github:{url,visible}, scholar:{...}, website:{...}}
const HEADER_LINK_DEFS = [
  {
    key: "github",
    label: "GitHub",
    icon: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.4 7.4 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" fill="currentColor"/></svg>'
  },
  {
    key: "scholar",
    label: "Google Scholar",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3 1.5 8.5 12 14l10.5-5.5L12 3Z" fill="currentColor"/><path d="M5.5 11.2v4.3c0 2 2.9 3.6 6.5 3.6s6.5-1.6 6.5-3.6v-4.3L12 14.6l-6.5-3.4Z" fill="currentColor" opacity=".72"/><path d="M21.6 9v5.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 10.4V17M8 7.3v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M11.8 17v-4.2c0-1.3 1-2.3 2.2-2.3s2.2 1 2.2 2.3V17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  },
  {
    key: "x",
    label: "X",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 4l14 16M19 4 13.5 10.6M5 20l5.6-6.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  },
  {
    key: "codeforces",
    label: "Codeforces",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="12.5" width="4.2" height="7.5" rx="1" fill="currentColor"/><rect x="9.9" y="7" width="4.2" height="13" rx="1" fill="currentColor"/><rect x="15.8" y="9.8" width="4.2" height="10.2" rx="1" fill="currentColor"/></svg>'
  },
  {
    key: "luogu",
    label: "洛谷",
    labelEn: "Luogu",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.6 18.4 8.4 8.6l4.2 6.2 2.4-3.8 6.4 7.4H2.6Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="17" cy="6.4" r="1.7" fill="currentColor"/></svg>'
  },
  {
    key: "leetcode",
    label: "LeetCode",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.4 6.6 3.8 12.2l5.6 5.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M14.6 6.6l3.4 3.4c1 1 1 2.6 0 3.6l-2 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M9.6 18.4h6.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
  },
  {
    key: "zhihu",
    label: "知乎",
    labelEn: "Zhihu",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.5 4.5h15a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-6.6l-4.4 3v-3H4.5A1.5 1.5 0 0 1 3 14.5V6a1.5 1.5 0 0 1 1.5-1.5Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7.6 9h8.2M7.6 12.2h5.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
  },
  {
    key: "bilibili",
    label: "哔哩哔哩",
    labelEn: "Bilibili",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="7.2" width="18" height="12.6" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8.2 7.2 5.8 4M15.8 7.2 18.2 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9 12.4v3.4M15 12.4v3.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
  },
  {
    key: "xiaohongshu",
    label: "小红书",
    labelEn: "Xiaohongshu",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4.6" y="3.6" width="14.8" height="16.8" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M9.2 3.6v16.8" stroke="currentColor" stroke-width="1.4"/><path d="M12.6 9.4c.6-1 1.9-1.2 2.6-.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M12.6 14.2c.6-1 1.9-1.2 2.6-.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
  },
  {
    key: "weibo",
    label: "微博",
    labelEn: "Weibo",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.6 12.3c0-3.3 4.2-6.2 9.4-6.2s9.4 2.9 9.4 6.2-4.2 6.2-9.4 6.2-9.4-2.9-9.4-6.2Z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12.3" r="3.1" fill="currentColor"/></svg>'
  },
  {
    key: "website",
    label: "个人网站",
    labelEn: "Website",
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.4 12h17.2M12 3c2.4 2.4 3.6 5.4 3.6 9s-1.2 6.6-3.6 9c-2.4-2.4-3.6-5.4-3.6-9S9.6 5.4 12 3Z" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>'
  }
];

function headerLinkChips(profile) {
  let links = profile?.header_links;
  if (!links) return "";
  if (typeof links === "string") {
    try { links = JSON.parse(links); } catch { return ""; }
  }
  if (!links || typeof links !== "object") return "";
  const chips = HEADER_LINK_DEFS.map((def) => {
    const item = links[def.key] || {};
    const url = String(item.url || "").trim();
    if (!item.visible || !url) return "";
    const label = currentLanguage() === "en" ? (def.labelEn || def.label) : def.label;
    return `<a class="db-link-chip" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${def.icon}<span>${escapeHtml(label)}</span></a>`;
  }).filter(Boolean);
  return chips.length ? `<p class="db-link-chips">${chips.join("")}</p>` : "";
}

// 通用图片灯箱：点背景、右上角叉、Esc 都能关；打开时锁住页面滚动
function openImageLightbox(src, alt = "") {
  if (!src) return;
  const overlay = document.createElement("div");
  overlay.className = "db-image-lightbox";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", alt || "放大查看图片");
  overlay.innerHTML = `
    <button type="button" class="db-image-lightbox-close" aria-label="关闭（Esc）">✕</button>
    <img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" decoding="async">
  `;
  const previous = document.activeElement;
  const onKey = (event) => {
    if (event.key === "Escape") close();
  };
  function close() {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
    document.body.classList.remove("is-lightbox-open");
    if (previous && typeof previous.focus === "function") previous.focus();
  }
  // 只有点在背景（不是图片、也不是关闭键）时才关
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });
  overlay.querySelector(".db-image-lightbox-close").addEventListener("click", close);
  document.addEventListener("keydown", onKey);
  document.body.classList.add("is-lightbox-open");
  document.body.appendChild(overlay);
  overlay.querySelector(".db-image-lightbox-close").focus({ preventScroll: true });
}

// 事件委托：任何带 data-zoom-src 的缩略图都能点开
document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-zoom-src]");
  if (!trigger) return;
  event.preventDefault();
  openImageLightbox(trigger.dataset.zoomSrc, trigger.querySelector("img")?.alt || "");
});

function renderProfileSummary(profile, sections = []) {
  const target = document.querySelector("[data-profile-summary]");
  if (!target || !profile) return;
  const overview = findSection(sections, "overview", "概览", "介绍");
  const overviewImage = overview?.image_url ? assetUrl(overview.image_url) : "/images/gitar1.png";
  const displayName = currentLanguage() === "en"
    ? (profile.english_name || profile.name)
    : profile.name;
  const avatar = assetUrl(profile.avatar_url) || "/images/portrait.png";
  const metaBits = [localized(profile, "school"), localized(profile, "grade"), localized(profile, "class_name"), localized(profile, "location")].filter(Boolean);
  target.innerHTML = `
    <div class="db-overview-identity">
      <img class="db-overview-avatar" src="${escapeHtml(avatar)}" alt="${escapeHtml(displayName || "陈瑾辰")}" width="68" height="68">
      <div class="db-overview-identity-copy">
        <h1>${escapeHtml(displayName || "陈瑾辰")}${profile.english_name && currentLanguage() !== "en" ? `<small>${escapeHtml(profile.english_name)}</small>` : ""}</h1>
        <p class="db-overview-meta">${metaBits.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</p>
        ${localized(profile, "short_tagline") ? `<p class="db-overview-tagline">${escapeHtml(localized(profile, "short_tagline"))}</p>` : ""}
        ${headerLinkChips(profile)}
      </div>
      <img class="db-overview-feature-image" src="${escapeHtml(overviewImage)}" alt="${escapeHtml(text("guitarAlt", "弹吉他"))}">
    </div>
  `;
  const image = target.querySelector(".db-overview-feature-image");
  image?.addEventListener("click", () => openImageLightbox(image.src, image.alt || text("guitarAlt", "弹吉他")));
  target.hidden = false;
}

function renderProfileSections(sections) {
  const target = document.querySelector("[data-profile-sections]");
  const fallback = document.querySelector("[data-profile-fallback]");
  if (!target || !sections.length) return;
  // resume_summary 是 A4 / PDF 简历专用的 6 条概览，站点首页不重复展示
  // 首页显示哪些区块只由后台「个人描述」列表里的显示/隐藏（is_visible）决定，不再有数量上限
  const visibleSections = sections.filter((section) => section.section_key !== "resume_summary");
  target.innerHTML = visibleSections.map((section) => {
    const sectionImage = section.section_key === "overview" ? "" : section.image_url;
    return `
    <section class="db-profile-section ${sectionImage ? "db-profile-section-with-image" : ""}" data-section-key="${escapeHtml(section.section_key)}">
      <div class="db-profile-section-copy">
        <h2>${escapeHtml(localized(section, "title"))}</h2>
        ${localized(section, "subtitle") ? `<p class="db-section-subtitle">${escapeHtml(localized(section, "subtitle"))}</p>` : ""}
        <div class="db-markdown">${renderMarkdown(localized(section, "body_markdown"))}</div>
      </div>
      ${sectionImage ? `<img class="db-section-image" src="${escapeHtml(sectionImage)}" alt="">` : ""}
    </section>
  `;
  }).join("");
  target.hidden = false;
  if (fallback) fallback.hidden = true;
}

function categoryHref(category) {
  const hrefs = {
    school: "/school/",
    mathematics: "/mathematics/",
    english: "/english/",
    programming: "/programming/",
    "arts-and-well-rounded": "/comprehensive/"
  };
  return hrefs[category?.slug] || (category?.slug ? `/honors/?category=${encodeURIComponent(category.slug)}` : "/honors/");
}

function categoryLabel(category, activities = false) {
  if (currentLanguage() === "en" && category?.name_en?.trim()) return category.name_en.trim();
  if (category?.slug === "study-tour" && activities) return text("studyPractice");
  if (category?.slug === "other") return activities ? text("additionalActivities") : text("additionalHonors");
  if (currentLanguage() === "en") {
    const standardLabels = {
      school: "School",
      mathematics: "Mathematics",
      english: "English",
      programming: "Coding & CS",
      "arts-and-well-rounded": "Well-rounded"
    };
    if (standardLabels[category?.slug]) return standardLabels[category.slug];
  }
  return localized(category, "name", text("uncategorized"));
}

function awardCard(row, category) {
  const result = [localized(row, "result"), localized(row, "level")].filter(Boolean).join(" · ");
  return `
    <a class="db-feature-card ${row.is_pinned ? "db-feature-card-pinned" : ""} ${categoryClass(category)}" href="${categoryHref(category)}">
      <p class="db-feature-card-date">${escapeHtml(row.display_date)}</p>
      <h3>${escapeHtml(localized(row, "title"))}</h3>
      <p class="db-feature-card-result${row.highlight ? " is-gold" : ""}">${escapeHtml(result)}</p>
      ${localized(row, "description") ? `<div class="db-feature-card-description">${escapeHtml(localized(row, "description"))}</div>` : ""}
    </a>
  `;
}

function activityCard(row, category) {
  return `
    <a class="db-feature-card ${row.is_pinned ? "db-feature-card-pinned" : ""} ${categoryClass(category)}" href="/activities/">
      <p class="db-feature-card-date">${escapeHtml(row.display_date)}</p>
      <h3>${escapeHtml(localized(row, "title"))}</h3>
      ${localized(row, "description") ? `<div class="db-feature-card-description">${escapeHtml(localized(row, "description"))}</div>` : ""}
      ${row.image_paths?.[0] ? `<img class="db-feature-card-image" src="${escapeHtml(assetUrl(row.image_paths[0]))}" alt="" loading="lazy" decoding="async">` : ""}
    </a>
  `;
}

function renderFeaturedAwards(categories, awards) {
  const target = document.querySelector("[data-featured-awards]");
  if (!target) return;
  const limit = Number(target.dataset.featuredLimit || 9);
  const essential = [
    awards.filter((row) => /TOEFL|小托福/i.test(row.title)).sort(sortRows)[0],
    awards.filter((row) => /CSP/i.test(row.title)).sort(sortRows)[0],
    awards.filter((row) => /信息素养/i.test(row.title)).sort(sortRows)[0]
  ].filter(Boolean);
  const essentialIds = new Set(essential.map((row) => row.id));
  const pinned = awards.filter((row) => row.is_pinned && !essentialIds.has(row.id)).sort(sortRows);
  const featured = [...pinned.slice(0, Math.max(0, limit - essential.length)), ...essential].slice(0, limit);
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  if (!featured.length) return;
  target.innerHTML = `
    <div class="db-section-heading"><div><p class="db-overview-eyebrow">${escapeHtml(text("featuredResults"))}</p><h2>${escapeHtml(text("importantHonors"))}</h2></div><a class="db-text-link" href="${target.dataset.allHref || "/honors/"}">${escapeHtml(text("viewAllHonors"))}</a></div>
    <div class="db-feature-grid">${featured.map((row) => awardCard(row, categoryById.get(row.category_id))).join("")}</div>
  `;
  target.hidden = false;
}

function renderFeaturedActivities(categories, activities) {
  const target = document.querySelector("[data-featured-activities]");
  if (!target) return;
  const featured = activities.filter((row) => row.is_pinned).sort(sortRows).slice(0, Number(target.dataset.featuredLimit || 3));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  if (!featured.length) return;
  target.innerHTML = `
    <div class="db-section-heading"><div><p class="db-overview-eyebrow">${escapeHtml(text("featuredExperiences"))}</p><h2>${escapeHtml(text("studyPractice"))}</h2></div><a class="db-text-link" href="${target.dataset.allHref || "/activities/"}">${escapeHtml(text("viewAllActivities"))}</a></div>
    <div class="db-feature-grid db-feature-grid-activities">${featured.map((row) => activityCard(row, categoryById.get(row.category_id))).join("")}</div>
  `;
  target.hidden = false;
}

function renderCategoryNav(categories, activities = false, rows = []) {
  const target = document.querySelector("[data-category-nav]");
  if (!target) return;
  const type = activities ? "activity" : "award";
  const hrefs = activities ? { "study-tour": "/activities/" } : {
    school: "/school/",
    mathematics: "/mathematics/",
    english: "/english/",
    programming: "/programming/",
    "arts-and-well-rounded": "/comprehensive/"
  };
  const selectedSlug = page?.dataset.categorySlug || new URLSearchParams(window.location.search).get("category") || "";
  const allHref = activities ? "/activities/" : "/honors/";
  const typedCategories = categories.filter((category) => category.content_type === type);
  const visibleCategories = rows.length
    ? groupedCategories(typedCategories, rows).map(({ category }) => category)
    : typedCategories;
  const counts = new Map();
  rows.forEach((row) => counts.set(row.category_id, (counts.get(row.category_id) || 0) + 1));
  const countLabel = (count) => currentLanguage() === "en" ? count + " items" : count + "项";
  const categoryLinks = visibleCategories.map((category) => `
    <a class="db-category-link ${category.slug === selectedSlug ? "is-active" : ""}" href="${hrefs[category.slug] || `/honors/?category=${encodeURIComponent(category.slug)}`}" data-category-slug="${escapeHtml(category.slug)}"><span>${escapeHtml(categoryLabel(category, activities))}</span><small>${escapeHtml(countLabel(counts.get(category.id) || 0))}</small></a>
  `).join("");
  // 只有一个分类时，“全部 + 唯一分类”两颗药丸纯属噪音，直接不显示
  if (visibleCategories.length <= 1) {
    target.innerHTML = "";
    target.hidden = true;
    return;
  }
  target.hidden = false;
  target.innerHTML = `<a class="db-category-link ${selectedSlug ? "" : "is-active"}" href="${allHref}"><span>${escapeHtml(text("all"))}</span><small>${escapeHtml(countLabel(rows.length))}</small></a>${categoryLinks}`;
}

function renderAwards(categories, awards) {
  const target = document.querySelector("[data-awards-content]");
  const fallback = document.querySelector("[data-awards-fallback]");
  if (!target || !awards.length) return;
  const selectedSlug = page?.dataset.categorySlug || new URLSearchParams(window.location.search).get("category") || "";
  const selectedCategories = selectedSlug ? categories.filter((category) => category.slug === selectedSlug) : categories;
  const selectedIds = new Set(selectedCategories.map((category) => category.id));
  const selectedAwards = awards.filter((row) => selectedIds.has(row.category_id));
  if (!selectedAwards.length) return;
  target.innerHTML = groupedCategories(selectedCategories, selectedAwards).map(({ category, rows }) => `
    <section class="db-category ${categoryClass(category)}">
      <div class="db-category-heading"><h2>${escapeHtml(categoryLabel(category))}<small>${escapeHtml(currentLanguage() === "en" ? rows.length + " items" : rows.length + "项")}</small></h2></div>
      ${localized(category, "description") ? `<p class="db-category-description">${escapeHtml(localized(category, "description"))}</p>` : ""}
      <div class="db-table-wrap">
      <table class="db-awards-table">
        <thead><tr><th>${escapeHtml(text("date"))}</th><th>${escapeHtml(text("event"))}</th><th>${escapeHtml(text("award"))}</th><th>${escapeHtml(text("level"))}</th></tr></thead>
        <tbody>${rows.slice().sort(sortByDateDesc).map((row) => `
          <tr class="${row.is_pinned ? "db-award-pinned" : ""}">
            <td>${escapeHtml(row.display_date)}</td>
            <td>${escapeHtml(localized(row, "title"))}${row.is_offline ? `<span class="db-offline-label">${escapeHtml(text("offline"))}</span>` : ""}${localized(row, "description") ? `<div class="db-award-description">${escapeHtml(localized(row, "description"))}</div>` : ""}${proofGallery(row)}</td>
            <td>${escapeHtml(localized(row, "result"))}</td>
            <td>${localized(row, "level") ? `<span class="db-level ${levelClass(localized(row, "level"))}">${escapeHtml(localized(row, "level"))}</span>` : '<span class="db-level-empty">—</span>'}</td>
          </tr>
        `).join("")}</tbody>
      </table>
      </div>
    </section>
  `).join("");
  target.hidden = false;
  if (fallback) fallback.hidden = true;
}

function renderActivities(categories, activities) {
  const target = document.querySelector("[data-activities-content]");
  const fallback = document.querySelector("[data-activities-fallback]");
  if (!target || !activities.length) return;
  const groups = groupedCategories(categories, activities);
  const singleGroup = groups.length === 1;
  target.innerHTML = groups.map(({ category, rows }) => `
    <section class="db-category ${categoryClass(category)}">
      ${singleGroup ? "" : `<div class="db-category-heading"><h2>${escapeHtml(categoryLabel(category, true))}<small>${escapeHtml(currentLanguage() === "en" ? rows.length + " items" : rows.length + "项")}</small></h2></div>`}
      <div class="timeline-container">${rows.slice().sort(sortByDateDesc).map((row) => `
        <article class="timeline-item ${row.is_pinned ? "db-activity-pinned" : ""}">
          <div class="timeline-time">${escapeHtml(row.display_date)}</div>
          <div class="timeline-title">${escapeHtml(localized(row, "title"))}${row.is_offline ? `<span class="db-offline-label">${escapeHtml(text("offline"))}</span>` : ""}</div>
          ${localized(row, "description") ? `<div class="db-activity-description">${escapeHtml(localized(row, "description"))}</div>` : ""}
          ${row.image_paths?.length ? `<div class="timeline-img-container">${row.image_paths.map((image, index) => {
    const url = assetUrl(image);
    const alt = `${localized(row, "title")} 照片 ${index + 1}`;
    return `<button type="button" class="timeline-img-shot" data-zoom-src="${escapeHtml(url)}" aria-label="放大查看：${escapeHtml(alt)}"><img class="pub-img-content" src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async"><span class="timeline-img-hint" aria-hidden="true">点击放大</span></button>`;
  }).join("")}</div>` : ""}
        </article>
      `).join("")}</div>
    </section>
  `).join("");
  target.hidden = false;
  if (fallback) fallback.hidden = true;
}

const CONTENT_SPECS = [
  { key: "profile", table: "site_profile", filters: { "id": "eq.1", limit: "1" } },
  { key: "sections", table: "profile_sections", filters: { "is_visible": "eq.true", order: "sort_order.asc" } },
  { key: "awards", table: "awards", filters: { "is_visible": "eq.true", is_published: "eq.true" } },
  { key: "activities", table: "activities", filters: { "is_visible": "eq.true", is_published: "eq.true" } },
  { key: "awardCategories", table: "categories", filters: { "content_type": "eq.award", "is_visible": "eq.true", order: "sort_order.asc" } },
  { key: "activityCategories", table: "categories", filters: { "content_type": "eq.activity", "is_visible": "eq.true", order: "sort_order.asc" } }
];

// 从 localStorage 拼出完整数据包；任一张表缺失就当作没有缓存。
function readBundleFromCache() {
  const data = {};
  let oldest = Infinity;
  for (const spec of CONTENT_SPECS) {
    const entry = readCacheEntry(`${CACHE_PREFIX}${rowsUrl(spec.table, spec.filters)}`);
    if (!entry) return null;
    data[spec.key] = entry.d;
    oldest = Math.min(oldest, entry.t);
  }
  return { data, fresh: Date.now() - oldest < CONTENT_CACHE_FRESH };
}

function applyBundle(bundle) {
  const profile = Array.isArray(bundle.profile) ? bundle.profile[0] || null : bundle.profile;
  const awards = (bundle.awards || []).slice().sort(sortByDateDesc);
  const activities = (bundle.activities || []).slice().sort(sortByDateDesc);
  renderedContent = {
    profile,
    sections: bundle.sections || [],
    awards,
    activities,
    awardCategories: bundle.awardCategories || [],
    activityCategories: bundle.activityCategories || []
  };
  setDataUpdatedAt([profile, bundle.sections, awards, activities, bundle.awardCategories, bundle.activityCategories]);
  renderAllContent();
}

// 后台刷新必须绕过缓存直连 Supabase，否则新增/修改的内容会被 7 天缓存挡住
async function fetchPublishedRows(table, filters = {}) {
  try {
    return await fetchRows(rowsUrl(table, { ...filters, is_published: "eq.true" }));
  } catch (error) {
    if (/is_published/i.test(String(error?.message || ""))) return fetchRows(rowsUrl(table, filters));
    throw error;
  }
}

async function fetchBundle() {
  const [profileRows, sections, awards, activities, awardCategories, activityCategories] = await Promise.all([
    fetchRows(rowsUrl("site_profile", { "id": "eq.1", limit: "1" })),
    fetchRows(rowsUrl("profile_sections", { "is_visible": "eq.true", order: "sort_order.asc" })),
    fetchPublishedRows("awards", { "is_visible": "eq.true" }),
    fetchPublishedRows("activities", { "is_visible": "eq.true" }),
    fetchRows(rowsUrl("categories", { "content_type": "eq.award", "is_visible": "eq.true", order: "sort_order.asc" })),
    fetchRows(rowsUrl("categories", { "content_type": "eq.activity", "is_visible": "eq.true", order: "sort_order.asc" }))
  ]);
  return { profile: profileRows, sections, awards, activities, awardCategories, activityCategories };
}

async function loadContent() {
  if (!page) return;
  if (!config.projectUrl || !config.publishableKey) return;
  const cached = readBundleFromCache();
  if (cached) {
    applyBundle(cached.data);
    setStatus("");
    if (cached.fresh) return;
  }
  try {
    const fresh = await fetchBundle();
    if (!cached || JSON.stringify(fresh) !== JSON.stringify(cached.data)) applyBundle(fresh);
    setStatus("");
  } catch (error) {
    if (!cached) throw error;
  }
}

loadSiteProfile();
loadContent().catch((error) => setStatus(error.message || text("unknownError"), "error"));
