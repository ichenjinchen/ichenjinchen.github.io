import {
  escapeHtml,
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  supabaseProjectUrl
} from "./supabase-client.js";

const BUCKET = "resume-assets";
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const isPdfPath = (value) => /\.pdf(?:$|[?#])/i.test(String(value || ""));

// 库里存相对路径（awards/202611/xxx.webp），渲染时要拼成存储桶的公开地址；
// 历史数据里的完整网址、站内绝对路径原样使用。
function assetUrl(value) {
  const path = String(value || "").trim();
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/") && !path.startsWith("//")) return path;
  const relative = path.startsWith(`${BUCKET}/`) ? path.slice(BUCKET.length + 1) : path;
  return `${supabaseProjectUrl}/storage/v1/object/public/${BUCKET}/${relative.split("/").map(encodeURIComponent).join("/")}`;
}

const app = document.querySelector("[data-admin-app]");
if (app) {
  let statusFadeTimer;
  let statusHideTimer;
  const state = {
    tab: "profile",
    editing: {},
    siteProfile: {},
    profileSections: [],
    categories: [],
    awards: [],
    activities: [],
    awardFilter: "all",
    awardCollapsed: {},
    activityFilter: "all",
    activityCollapsed: {},
    featuredFlag: false
  };

  const status = (message, type = "info") => {
    const node = document.querySelector("[data-admin-status]");
    if (!node) return;
    window.clearTimeout(statusFadeTimer);
    window.clearTimeout(statusHideTimer);
    node.classList.remove("is-leaving");
    if (!message) {
      node.hidden = true;
      return;
    }
    if (node.parentElement !== document.body) document.body.append(node);
    node.textContent = message;
    node.className = `db-content-status db-admin-toast db-admin-${type}`;
    node.setAttribute("role", type === "error" ? "alert" : "status");
    node.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
    node.hidden = false;
    // 重新触发从顶部滑入的动画（同一提示连续出现时也要有反馈）
    node.classList.remove("is-visible", "is-leaving");
    void node.offsetWidth;
    node.classList.add("is-visible");
    const stay = type === "error" ? 5600 : type === "info" ? 3600 : 2600;
    statusFadeTimer = window.setTimeout(() => node.classList.add("is-leaving"), stay);
    statusHideTimer = window.setTimeout(() => {
      node.hidden = true;
      node.classList.remove("is-visible", "is-leaving");
    }, stay + 420);
  };

  const setButtonLoading = (button, loading) => {
    if (!button) return;
    if (loading) {
      if (button.classList.contains("is-loading")) return;
      button.classList.add("is-loading");
      button.setAttribute("aria-busy", "true");
      button.disabled = true;
    } else {
      button.classList.remove("is-loading");
      button.removeAttribute("aria-busy");
      button.disabled = false;
    }
  };

  const field = (label, name, value = "", type = "text", extra = "") => `
    <label>${label}<input name="${name}" type="${type}" value="${escapeHtml(value)}" ${extra}></label>
  `;

  const textarea = (label, name, value = "", extra = "") => `
    <label class="db-field-full">${label}<textarea name="${name}" ${extra}>${escapeHtml(value)}</textarea></label>
  `;

  const checkbox = (label, name, checked) => `
    <label class="db-check"><span class="db-check-label"><input name="${name}" type="checkbox" ${checked ? "checked" : ""}>${label}</span></label>
  `;

  // 顶部图标链接：名称 + 网址 + 是否在首页显示。
  // 列在这里的平台会预先出现在后台，没填网址的自动忽略，所以可以一次列全。
  const LINK_PLATFORMS = [
    ["github", "GitHub", "https://github.com/用户名"],
    ["scholar", "Google Scholar", "https://scholar.google.com/citations?user=…"],
    ["linkedin", "LinkedIn（领英）", "https://www.linkedin.com/in/用户名"],
    ["x", "X（推特）", "https://x.com/用户名"],
    ["codeforces", "Codeforces", "https://codeforces.com/profile/用户名"],
    ["luogu", "洛谷", "https://www.luogu.com.cn/user/数字ID"],
    ["leetcode", "力扣 LeetCode", "https://leetcode.cn/u/用户名"],
    ["zhihu", "知乎", "https://www.zhihu.com/people/用户名"],
    ["bilibili", "哔哩哔哩", "https://space.bilibili.com/数字UID"],
    ["xiaohongshu", "小红书", "https://www.xiaohongshu.com/user/profile/用户ID"],
    ["weibo", "微博", "https://weibo.com/u/数字UID"],
    ["website", "个人网站", "https://example.com"]
  ];

  const linkRow = (label, key, url, visible, placeholder) => `
    <div class="db-link-item">
      <div class="db-link-item-head">
        <span class="db-link-name">${label}</span>
        <label class="db-check"><span class="db-check-label"><input name="link_${key}_visible" type="checkbox" ${visible ? "checked" : ""}>首页显示</span></label>
      </div>
      <input name="link_${key}_url" type="url" value="${escapeHtml(url || "")}" placeholder="${escapeHtml(placeholder)}">
    </div>
  `;

  // header_links 是 jsonb：{github:{url,visible}, scholar:{...}, website:{...}}
  // PostgREST 通常直接返回对象，个别情况下是字符串，这里都兜住。
  function parseHeaderLinks(value) {
    if (!value) return {};
    if (typeof value === "object") return value;
    try { return JSON.parse(value) || {}; } catch { return {}; }
  }

  // 带说明文字的勾选项：说明直接挂在框下面，省得用户猜这个勾是干什么的
  const checkboxHinted = (label, name, checked, hint) => `
    <label class="db-check db-field-full">
      <span class="db-check-label"><input name="${name}" type="checkbox" ${checked ? "checked" : ""}>${label}</span>
      <small class="db-check-hint">${hint}</small>
    </label>
  `;

  // 文件上传区：真正的值仍然放在隐藏的 textarea 里（每行一个路径），
  // 这样表单提交和原有的 saveRecord 逻辑都不用改。
  function uploader({ name, label, values = [], kind, accept = "image/*", hint = "", multiple = true }) {
    return `
      <div class="db-upload db-field-full" data-uploader data-kind="${kind}" ${multiple ? "" : 'data-single="1"'}>
        <div class="db-upload-head"><span>${label}</span><small>${hint}</small></div>
        <label class="db-upload-drop">
          <input type="file" accept="${accept}" ${multiple ? "multiple" : ""} data-upload-input>
          <span>选择文件，或把文件拖到这里</span>
        </label>
        <div class="db-upload-thumbs" data-upload-thumbs></div>
        <textarea name="${name}" data-upload-value hidden>${escapeHtml(values.join("\n"))}</textarea>
      </div>
    `;
  }

  const uploaderValues = (node) => node.querySelector("[data-upload-value]").value
    .split("\n").map((value) => value.trim()).filter(Boolean);

  function refreshUploader(node) {
    const thumbs = node.querySelector("[data-upload-thumbs]");
    if (!thumbs) return;
    const values = uploaderValues(node);
    thumbs.innerHTML = values.length
      ? values.map((value, index) => `
          <figure class="db-upload-thumb">
            <a href="${escapeHtml(assetUrl(value))}" target="_blank" rel="noopener">${isPdfPath(value)
        ? '<span class="db-upload-file">PDF</span>'
        : `<img src="${escapeHtml(assetUrl(value))}" alt="" loading="lazy">`}</a>
            <button type="button" class="db-upload-remove" data-remove-asset="${index}" title="移除">×</button>
          </figure>`).join("")
      : '<span class="db-upload-empty">还没有文件</span>';
  }

  function refreshUploaders(root = app) {
    root.querySelectorAll("[data-uploader]").forEach(refreshUploader);
  }

  function setUploaderValues(node, values) {
    node.querySelector("[data-upload-value]").value = values.join("\n");
    refreshUploader(node);
  }

  // 手机拍的证书照动辄 3–5MB，压到长边 1600 的 WebP，站点加载才不难受。
  async function prepareFile(file) {
    const originalExt = (file.name.split(".").pop() || "bin").toLowerCase();
    if (!/^image\//.test(file.type) || file.type === "image/gif") {
      return { blob: file, ext: originalExt, type: file.type || "application/octet-stream" };
    }
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return { blob: file, ext: originalExt, type: file.type };
    const max = 1600;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
    if (!blob) return { blob: file, ext: originalExt, type: file.type };
    return { blob, ext: "webp", type: "image/webp" };
  }

  async function uploadAsset(kind, file) {
    if (file.size > 50 * MAX_UPLOAD_BYTES) throw new Error(`${file.name} 太大（超过 50MB），请先裁切。`);
    const prepared = await prepareFile(file);
    if (prepared.blob.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name} 压缩后仍有 ${(prepared.blob.size / 1048576).toFixed(1)}MB，超过 10MB 上限。`);
    const month = new Date().toISOString().slice(0, 7);
    const id = (crypto.randomUUID?.() || `${Date.now()}${Math.random().toString(16).slice(2, 8)}`)
      .replace(/-/g, "").slice(0, 16);
    const path = `${kind || "misc"}/${month}/${id}.${prepared.ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, prepared.blob, {
      cacheControl: "31536000",
      contentType: prepared.type,
      upsert: false
    });
    if (error) throw error;
    return path;
  }

  async function handleUploadInput(input) {
    const node = input.closest("[data-uploader]");
    const files = [...(input.files || [])];
    input.value = "";
    if (!node || !files.length) return;
    status(`正在上传 ${files.length} 个文件……`, "info");
    try {
      const uploaded = [];
      for (const file of files) uploaded.push(await uploadAsset(node.dataset.kind, file));
      setUploaderValues(node, node.dataset.single === "1" ? [uploaded[uploaded.length - 1]] : [...uploaderValues(node), ...uploaded]);
      status("上传完成，记得点保存生效。", "success");
    } catch (error) {
      status(formatSupabaseError(error), "error");
    }
  }

  function categoryOptions(type, selected = "") {
    return state.categories
      .filter((category) => category.content_type === type)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((category) => `<option value="${category.id}" ${category.id === selected ? "selected" : ""}>${escapeHtml(category.name)}</option>`)
      .join("");
  }

  function categoryName(id) {
    return state.categories.find((category) => category.id === id)?.name || "未分类";
  }

  function proofCount(row) {
    const count = (Array.isArray(row.certificate_paths) ? row.certificate_paths.length : 0)
      + (String(row.certificate_url || "").trim() ? 1 : 0);
    return count ? `${count} 张` : "";
  }

  function publishBadge(row) {
    return row.is_published === false
      ? '<span class="db-admin-badge is-draft">草稿</span>'
      : '<span class="db-admin-badge">已发布</span>';
  }

  function editorHeader(type, label) {
    return `<div class="db-admin-toolbar"><h2>${label}</h2><button type="button" class="btn btn--inverse" data-new="${type}">新增</button></div>`;
  }

  // 「上简历」勾选依赖数据库字段，先探测一次；字段不存在就隐藏勾选并给出 SQL 提示
  const RESUME_FLAG_TABLES = { award: "awards", activity: "activities", profile: "profile_sections" };
  function hasResumeFlag(type) {
    return Boolean(state.showInResume && state.showInResume[type]);
  }
  function resumeFlagHint(type) {
    const table = RESUME_FLAG_TABLES[type];
    return `<p class="db-form-hint db-field-full">「上简历」勾选需要在数据库加一个字段：到 Supabase 的 SQL Editor 执行
      <code>alter table public.${table} add column if not exists show_in_resume boolean not null default true;</code>
      再刷新本页，这里就会出现勾选项。</p>`;
  }

  // 「简历金标」同样依赖数据库字段：awards.highlight
  function hasGoldFlag() {
    return Boolean(state.goldFlag);
  }
  function goldFlagHint() {
    return `<p class="db-form-hint db-field-full">「简历金标」需要在数据库加一个字段：到 Supabase 的 SQL Editor 执行
      <code>alter table public.awards add column if not exists highlight boolean not null default false;</code>
      再刷新本页，这里就会出现勾选项。</p>`;
  }

  function hasFeaturedFlag() {
    return Boolean(state.featuredFlag);
  }
  function featuredFlagHint() {
    return `<p class="db-form-hint db-field-full">「封面精选」需要在数据库加一个字段：到 Supabase 的 SQL Editor 执行
      <code>alter table public.awards add column if not exists is_featured boolean not null default false;</code>
      再刷新本页，这里就会出现勾选项。</p>`;
  }

  function resumeSummaryRow() {
    return state.profileSections.find((row) => row.section_key === "resume_summary") || null;
  }

  // 按当前各区块内容拼一份“简历概览”草稿，格式与 assets/js/resume.js 的 summaryOverride 一致
  const SUMMARY_ORDER = [
    ["academic", "学业全优"],
    ["mathematics", "数学拔尖"],
    ["english", "英语扎实"],
    ["programming", "编程突出"],
    ["well-rounded", "素质全面"],
    ["family", "成长环境"]
  ];

  function plainText(value) {
    return String(value || "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[#>*_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function firstSentence(value, limit) {
    const text = plainText(value);
    const sentence = text.split(/[。；;！!？?]/)[0] || text;
    const out = sentence.length > limit ? `${sentence.slice(0, limit)}…` : sentence;
    return out.replace(/[，,、\s]+$/, "");
  }

  function summaryDraft() {
    const section = (key) => state.profileSections.find((row) => row.section_key === key);
    const lines = [];
    const lead = section("overview");
    const leadText = lead ? firstSentence(lead.body_markdown, 90) : "";
    if (leadText) lines.push(leadText);
    SUMMARY_ORDER.forEach(([key, label]) => {
      const row = section(key);
      if (!row || row.is_visible === false) return;
      const body = firstSentence(row.body_markdown, 64);
      if (!body) return;
      lines.push(`${label}｜${body}。`);
    });
    return lines.join("\n");
  }

  function resumeSummaryPanel() {
    const row = resumeSummaryRow();
    const body = row?.body_markdown || "";
    return `
      <div class="db-admin-toolbar">
        <h2>简历概览（只在 A4 简历 / PDF 用）</h2>
        <button type="button" class="btn btn--inverse" data-summary-draft>按现有内容生成草稿</button>
      </div>
      <form data-form="resume_summary">
        <p class="db-form-hint">这条只影响 A4 简历和下载版 PDF，和首页的「个人概览」区块是两条独立内容，写法可以不一样（首页铺开讲、简历压缩成几条）。一行一条，写成「标题｜内容」，例：<code>数学与算法特长突出｜热爱数学与算法……</code>；不带竖线的行会被忽略（姓名、学校已在抬头）。留空保存 = 恢复自动压缩。</p>
        <textarea class="db-summary-input" name="body_markdown" rows="10" spellcheck="false" placeholder="以数学与编程为主线的五年级学生……&#10;学业全优｜校内成绩长期保持全优……">${escapeHtml(body)}</textarea>
        <div class="db-form-actions">
          <button class="btn btn--primary" type="submit">保存概览</button>
          <button class="btn btn--inverse" type="button" data-summary-auto>清空并恢复自动生成</button>
          <span class="db-form-note">${row ? `当前：手写版（${body.split("\n").filter(Boolean).length} 行）` : "当前：自动压缩生成"}</span>
        </div>
      </form>
    `;
  }

  // 带左右预览的 Markdown 编辑区：左边写，右边实时看效果
  const markdownField = (label, name, value = "") => `
    <div class="db-md db-field-full" data-md-editor data-md-mode="split">
      <div class="db-md-head">
        <span class="db-md-label">${label}</span>
        <span class="db-md-tabs">
          <button type="button" data-md-mode-set="edit">编辑</button>
          <button type="button" class="is-active" data-md-mode-set="split">分栏</button>
          <button type="button" data-md-mode-set="preview">预览</button>
        </span>
      </div>
      <div class="db-md-body">
        <textarea name="${name}" rows="10" spellcheck="false">${escapeHtml(value)}</textarea>
        <div class="db-md-preview db-markdown" data-md-preview aria-live="polite"></div>
      </div>
    </div>
  `;

  const renderMd = (value) => (typeof window.renderSiteMarkdown === "function"
    ? window.renderSiteMarkdown(value)
    : `<p>${escapeHtml(value || "")}</p>`);

  const mdTimers = new WeakMap();
  function schedulePreview(editor) {
    const textarea = editor.querySelector("textarea");
    const preview = editor.querySelector("[data-md-preview]");
    if (!textarea || !preview) return;
    window.clearTimeout(mdTimers.get(editor));
    mdTimers.set(editor, window.setTimeout(() => {
      preview.innerHTML = renderMd(textarea.value);
    }, 180));
  }

  function profileForm(record = {}) {
    return `
      <form data-form="profile">
        <div class="db-form-grid">
    ${field("区块 key", "section_key", record.section_key || "")}
    ${field("标题", "title", record.title || "")}
    ${field("标题（英文）", "title_en", record.title_en || "")}
    ${field("副标题", "subtitle", record.subtitle || "")}
    ${field("副标题（英文）", "subtitle_en", record.subtitle_en || "")}
    ${field("排序", "sort_order", record.sort_order ?? 100, "number")}
    ${uploader({ name: "image_url", label: "右侧配图（首页身份卡照片）", kind: "sections", values: record.image_url ? [record.image_url] : [], hint: "只保留一张；上传到 Supabase 存储后点保存生效", multiple: false })}
    ${field("或粘贴图片链接（可选）", "image_url_text", /^https?:\/\//i.test(record.image_url || "") ? record.image_url : "", "text", 'placeholder="https://..."')}
    ${checkbox("显示", "is_visible", record.is_visible !== false)}
    ${hasResumeFlag("profile") ? checkboxHinted("激活（进简历 / 幻灯片）", "show_in_resume", record.show_in_resume !== false, "关掉 = 这一段不进简历和幻灯片（后台与首页仍保留）。") : resumeFlagHint("profile")}
    ${markdownField("Markdown 内容", "body_markdown", record.body_markdown || "")}
    ${markdownField("Markdown 内容（英文）", "body_markdown_en", record.body_markdown_en || "")}
    </div>
        </div>
        <div class="db-form-actions"><button class="btn btn--primary" type="submit">保存</button><button class="btn btn--inverse" type="button" data-cancel="profile">取消</button></div>
      </form>
    `;
  }

  function profilePanel() {
    const siteProfile = state.siteProfile || {};
    const links = parseHeaderLinks(siteProfile.header_links);
    return `
      <div class="db-admin-toolbar"><h2>基本资料</h2></div>
      <form data-form="site_profile">
        <div class="db-form-grid">
          ${field("姓名", "name", siteProfile.name || "", "text", "required")}
          ${field("英文名", "english_name", siteProfile.english_name || "")}
          ${field("学校 / 机构", "school", siteProfile.school || "")}
          ${field("学校 / 机构（英文）", "school_en", siteProfile.school_en || "")}
          ${field("年级", "grade", siteProfile.grade || "")}
          ${field("年级（英文）", "grade_en", siteProfile.grade_en || "")}
          ${field("班级", "class_name", siteProfile.class_name || "")}
          ${field("班级（英文）", "class_name_en", siteProfile.class_name_en || "")}
          ${field("所在地", "location", siteProfile.location || "")}
          ${field("所在地（英文）", "location_en", siteProfile.location_en || "")}
          ${field("邮箱", "email", siteProfile.email || "", "email")}
          <div class="db-avatar-field db-field-full">
            ${uploader({ name: "avatar_url", label: "头像", kind: "avatar", values: siteProfile.avatar_url ? [siteProfile.avatar_url] : [], hint: "建议正方形，会自动压到长边 1600 的 WebP", multiple: false })}
            ${field("或粘贴头像链接（可选）", "avatar_url_text", /^https?:\/\//i.test(siteProfile.avatar_url || "") ? siteProfile.avatar_url : "", "text", 'placeholder="https://..."')}
          </div>
          ${field("一句话简介", "short_tagline", siteProfile.short_tagline || "")}
          ${field("一句话简介（英文）", "short_tagline_en", siteProfile.short_tagline_en || "")}
          ${field("生日显示", "birthday_label", siteProfile.birthday_label || "")}
          ${textarea("SEO 描述", "seo_description", siteProfile.seo_description || "")}
          <h3 class="db-form-section-title db-field-full">首页顶部图标链接</h3>
          <p class="db-form-hint db-field-full">常用平台都列好了，填网址再勾「首页显示」就会出现在首页姓名下方；空着或没勾的不显示，随时可以补。</p>
          <div class="db-link-grid db-field-full">
            ${LINK_PLATFORMS.map(([key, label, placeholder]) => linkRow(label, key, links[key]?.url, links[key]?.visible, placeholder)).join("")}
          </div>
        </div>
        <div class="db-form-actions"><button class="btn btn--primary" type="submit">保存基本资料</button></div>
      </form>
      ${resumeSummaryPanel()}
      <div class="db-admin-toolbar"><h2>个人描述（首页区块）</h2><button type="button" class="btn btn--inverse" data-new="profile">新增</button></div>
      ${state.editing.profile && !state.editing.profile.id ? `<div class="db-inline-editor">${profileForm(state.editing.profile)}</div>` : ""}
      <p class="db-form-hint">下表只列首页区块；点「编辑」后，表单会在该行下面展开，改完点保存。</p>
      <table class="db-admin-table"><thead><tr><th>排序</th><th>标题</th><th>key</th><th>状态</th><th>操作</th></tr></thead><tbody>
        ${state.profileSections.filter((row) => row.section_key !== "resume_summary").map((row) => `<tr data-row-type="profile" data-row-id="${escapeHtml(row.id)}" class="${state.editing.profile?.id === row.id ? "is-editing" : ""}"><td>${row.sort_order}</td><td>${escapeHtml(row.title)}</td><td>${escapeHtml(row.section_key)}</td><td><span class="db-mini-badge" data-state="${row.is_visible ? "on" : "off"}">${row.is_visible ? "显示" : "隐藏"}</span></td><td class="db-row-actions"><button class="btn btn--small" type="button" data-toggle-visible="profile" data-id="${escapeHtml(row.id)}" data-next="${row.is_visible ? "false" : "true"}">${row.is_visible ? "隐藏" : "显示"}</button> <button class="btn btn--small" type="button" data-edit="profile" data-id="${escapeHtml(row.id)}">编辑</button> <button class="btn btn--small" type="button" data-delete="profile" data-id="${escapeHtml(row.id)}">删除</button></td></tr>${state.editing.profile?.id === row.id ? `<tr class="db-edit-row"><td colspan="5">${profileForm(row)}</td></tr>` : ""}`).join("")}
      </tbody></table>
    `;
  }

  function categoryPanel() {
    const record = state.editing.category || {};
    return `
      ${editorHeader("category", "分类管理")}
      <form data-form="category" ${state.editing.category ? "" : "hidden"}>
        <div class="db-form-grid">
          <label>内容类型<select name="content_type"><option value="award" ${record.content_type === "award" ? "selected" : ""}>荣誉</option><option value="activity" ${record.content_type === "activity" ? "selected" : ""}>活动</option></select></label>
          ${field("名称", "name", record.name || "", "text", "required")}
          ${field("名称（英文）", "name_en", record.name_en || "")}
          ${field("slug", "slug", record.slug || "", "text", "required")}
          <label>颜色<select name="accent_color">${["gold", "blue", "green", "purple", "gray"].map((color) => `<option value="${color}" ${record.accent_color === color ? "selected" : ""}>${color}</option>`).join("")}</select></label>
          ${field("排序", "sort_order", record.sort_order ?? 100, "number")}
          ${checkbox("显示", "is_visible", record.is_visible !== false)}
          ${textarea("描述", "description", record.description || "")}
          ${textarea("描述（英文）", "description_en", record.description_en || "")}
        </div>
        <div class="db-form-actions"><button class="btn btn--primary" type="submit">保存</button><button class="btn btn--inverse" type="button" data-cancel="category">取消</button></div>
      </form>
      <table class="db-admin-table"><thead><tr><th>类型</th><th>名称</th><th>slug</th><th>排序</th><th>操作</th></tr></thead><tbody>
        ${state.categories.sort((a, b) => (a.content_type.localeCompare(b.content_type)) || (a.sort_order - b.sort_order)).map((row) => `<tr data-row-type="category" data-row-id="${escapeHtml(row.id)}"><td>${row.content_type === "award" ? "荣誉" : "活动"}</td><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.slug)}</td><td>${row.sort_order}</td><td class="db-row-actions"><button class="btn btn--small" type="button" data-edit="category" data-id="${escapeHtml(row.id)}">编辑</button> <button class="btn btn--small" type="button" data-delete="category" data-id="${escapeHtml(row.id)}">删除</button></td></tr>`).join("")}
      </tbody></table>
    `;
  }

  // 荣誉按分类分组：顶部一排分类标签切换，下面每个分类一个可折叠的表
  function awardGroups() {
    const rows = state.awards.slice();
    const categories = state.categories
      .filter((row) => row.content_type === "award")
      .sort((a, b) => (a.sort_order ?? 1000) - (b.sort_order ?? 1000));
    const known = new Set(categories.map((row) => row.id));
    const groups = categories.map((category) => ({
      key: category.id,
      name: category.name,
      rows: rows.filter((row) => row.category_id === category.id)
    }));
    const orphans = rows.filter((row) => !known.has(row.category_id));
    if (orphans.length) groups.push({ key: "none", name: "未分类", rows: orphans });
    groups.forEach((group) => group.rows.sort((a, b) => (b.is_pinned - a.is_pinned) || String(b.sort_date || "").localeCompare(String(a.sort_date || ""))));
    return groups.filter((group) => group.rows.length);
  }

  function awardRow(row) {
    const visible = row.is_published !== false;
    const featured = hasFeaturedFlag() && row.is_featured === true;
    return `<tr data-row-type="award" data-row-id="${escapeHtml(row.id)}"><td data-label="日期">${escapeHtml(row.display_date)}</td><td data-label="名称">${escapeHtml(row.title)}<br><small>${escapeHtml(row.result)}</small></td><td data-label="分类">${escapeHtml(categoryName(row.category_id))}</td><td data-label="公网可见">${visible ? '<span class="db-mini-badge" data-state="on">是</span>' : '<span class="db-mini-badge" data-state="off">草稿</span>'}</td><td data-label="主简历">${!visible ? '<span class="db-mini-badge" data-state="off">—</span>' : row.is_pinned ? '<span class="db-mini-badge" data-state="on">是</span>' : '<span class="db-mini-badge" data-state="off">否</span>'}</td><td data-label="金标">${hasGoldFlag() && row.highlight ? '<span class="db-mini-badge db-mini-badge--gold">是</span>' : '<span class="db-mini-badge" data-state="off">否</span>'}</td><td data-label="封面精选">${!visible ? '<span class="db-mini-badge" data-state="off">—</span>' : featured ? '<span class="db-mini-badge db-mini-badge--feat">是</span>' : '<span class="db-mini-badge" data-state="off">否</span>'}</td><td data-label="证明">${proofCount(row) || "—"}</td><td data-label="线下">${row.is_offline ? "是" : "否"}</td><td class="db-row-actions" data-label="操作"><button class="btn btn--small" type="button" data-edit="award" data-id="${escapeHtml(row.id)}">编辑</button> <button class="btn btn--small" type="button" data-toggle-pin="award" data-id="${escapeHtml(row.id)}">${row.is_pinned ? "取消推荐" : "主简历推荐"}</button> <button class="btn btn--small" type="button" data-delete="award" data-id="${escapeHtml(row.id)}">删除</button></td></tr>`;
  }

  // 未发布 = 草稿，上面两层（主简历推荐 / 封面精选）直接失效，置灰不可点
  function syncPublishLock(scope = app) {
    scope.querySelectorAll('form[data-form="award"]').forEach((form) => {
      const publish = form.querySelector('input[name="is_published"]');
      if (!publish) return;
      const locked = !publish.checked;
      form.querySelectorAll('[data-tier-lock="publish"]').forEach((wrap) => {
        wrap.classList.toggle("is-locked", locked);
        wrap.querySelectorAll("input[type=checkbox]").forEach((input) => {
          input.tabIndex = locked ? -1 : 0;
          input.setAttribute("aria-disabled", locked ? "true" : "false");
        });
      });
    });
  }

  function awardPanel() {
    const record = state.editing.award || {};
    const groups = awardGroups();
    const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
    const current = state.awardFilter || "all";
    const draftLock = record.is_published === false ? "is-locked" : "";
    const visible = current === "all" ? groups : groups.filter((group) => group.key === current);

    const chips = [
      `<button type="button" class="db-chip ${current === "all" ? "is-active" : ""}" data-award-filter="all">全部<em>${total}</em></button>`,
      ...groups.map((group) => `<button type="button" class="db-chip ${current === group.key ? "is-active" : ""}" data-award-filter="${escapeHtml(group.key)}">${escapeHtml(group.name)}<em>${group.rows.length}</em></button>`)
    ].join("");

    const sections = visible.map((group) => {
      // “全部”视图默认折叠成分类概览，点开才展开明细；单分类视图恒定展开
      const collapsed = current === "all" && state.awardCollapsed[group.key] !== false;
      const liveCount = group.rows.filter((row) => row.is_published !== false).length;
      const onResume = group.rows.filter((row) => row.is_pinned).length;
      const featuredCount = hasFeaturedFlag() ? group.rows.filter((row) => row.is_featured === true).length : 0;
      return `
        <section class="db-award-group${collapsed ? " is-collapsed" : ""}" data-award-group="${escapeHtml(group.key)}">
          <button type="button" class="db-award-head" data-award-toggle="${escapeHtml(group.key)}" aria-expanded="${collapsed ? "false" : "true"}">
            <span class="db-award-dot"></span>
            <span class="db-award-name">${escapeHtml(group.name)}</span>
            <span class="db-award-count">${group.rows.length} 条 · 可见 ${liveCount} · 主简历 ${onResume}${hasFeaturedFlag() ? ` · 封面精选 ${featuredCount}` : ""}</span>
            <span class="db-award-caret" aria-hidden="true"></span>
          </button>
          <div class="db-award-body" ${collapsed ? "hidden" : ""}>
            <table class="db-admin-table db-admin-table-cards">
              <thead><tr><th>日期</th><th>名称</th><th>分类</th><th>公网可见</th><th>主简历</th><th>金标</th><th>封面精选</th><th>证明</th><th>线下</th><th>操作</th></tr></thead>
              <tbody>${group.rows.map(awardRow).join("")}</tbody>
            </table>
          </div>
        </section>`;
    }).join("");

    return `
      ${editorHeader("award", "荣誉奖项")}
      <form data-form="award" ${state.editing.award ? "" : "hidden"}>
        <div class="db-form-grid">
          <label>分类<select name="category_id" required>${categoryOptions("award", record.category_id)}</select></label>
          ${field("显示日期", "display_date", record.display_date || "", "text", "required")}
          ${field("排序日期", "sort_date", record.sort_date || "", "date")}
          ${field("事件名称", "title", record.title || "", "text", "required")}
          ${field("事件名称（英文）", "title_en", record.title_en || "")}
          ${field("奖项结果", "result", record.result || "")}
          ${field("奖项结果（英文）", "result_en", record.result_en || "")}
          ${field("等级", "level", record.level || "")}
          ${field("等级（英文）", "level_en", record.level_en || "")}
          ${field("置顶顺序", "pin_order", record.pin_order ?? 1000, "number")}
          ${field("普通排序", "sort_order", record.sort_order ?? 1000, "number")}
          <h3 class="db-form-section-title db-field-full">第 1 层 · 公网可见</h3>
          ${checkboxHinted("发布（公网可见）", "is_published", record.is_published !== false,
        "不勾 = 这条只是草稿：网站列表、荣誉页、A4 简历、幻灯片、完整版 PDF 全都看不到，只在后台留着；确定不要了可以直接删。勾上才进入下面两层。")}

          <h3 class="db-form-section-title db-field-full">第 2 层 · 主简历推荐（标准版 A4 / PPT）</h3>
          <span data-tier-lock="publish" class="${draftLock}">
          ${checkboxHinted("主简历推荐", "is_pinned", record.is_pinned,
        "勾上 = 进标准版 A4 和幻灯片分类页，并在同类里排最前（标准版每类最多 10 条）。不勾 = 只出现在「荣誉」列表页和完整版 PDF 里，标准版和幻灯片不显示。想让某条稳上标准简历，就勾这里。")}
          </span>

          <h3 class="db-form-section-title db-field-full">第 3 层 · 封面精选（PPT 封面）</h3>
          <span data-tier-lock="publish" class="${draftLock}">
          ${hasFeaturedFlag()
        ? checkboxHinted("封面精选", "is_featured", record.is_featured === true,
          "再往上挑一层：只出现在幻灯片封面那一排，跨分类混排，建议全站留 3–10 条。只影响封面，不动分类页和 A4 的顺序；PPT 封面最多排 10 条，超了按置顶 → 含金量 → 日期取前 10。")
        : featuredFlagHint()}
          </span>

          <h3 class="db-form-section-title db-field-full">标注（只影响长相，不影响去留）</h3>
          ${checkboxHinted("线下", "is_offline", record.is_offline,
        "只加一个「线下」小标签（线下考试、线下赛区、线下评审…），不改排序、不改去留。没有线下含义的别勾。")}
          ${hasGoldFlag()
        ? checkboxHinted("金标", "highlight", record.highlight === true,
          "勾上 = 标准版 A4 / PDF 里这条右侧显示金色底标签，用来突出高含金量。建议只给国际 / 全国的一等奖、特等奖、金奖、冠军勾；等级考试（六级、五级、二级）和 Pass 别勾。")
        : goldFlagHint()}

          ${textarea("补充描述", "description", record.description || "")}
          ${textarea("补充描述（英文，留空自动用中文）", "description_en", record.description_en || "")}
          <h3 class="db-form-section-title db-field-full">获奖证明</h3>
          ${uploader({
      name: "certificate_paths",
      label: "证书 / 奖状",
      kind: "awards",
      values: record.certificate_paths || [],
      accept: "image/*,application/pdf",
      hint: "图片自动压缩到长边 1600、转 WebP；也支持 PDF；单文件 ≤ 10MB，可一次传多张"
    })}
          ${field("旧版证书链接（可选，仅一张）", "certificate_url", record.certificate_url || "", "text", "placeholder=\"https://...\"")}
        </div>
        <div class="db-form-actions"><button class="btn btn--primary" type="submit">保存</button><button class="btn btn--inverse" type="button" data-cancel="award">取消</button></div>
      </form>
      <div class="db-chipbar" role="tablist" aria-label="按分类筛选荣誉">${chips}</div>
      <div class="db-award-groups">${sections || '<p class="db-empty">这个分类下还没有荣誉。</p>'}</div>
    `;
  }

  // 活动与荣誉同一套：顶部药丸切换分类，下面每类一个可折叠的分组表
  function activityGroups() {
    const rows = state.activities.slice();
    const categories = state.categories
      .filter((row) => row.content_type === "activity")
      .sort((a, b) => (a.sort_order ?? 1000) - (b.sort_order ?? 1000));
    const known = new Set(categories.map((row) => row.id));
    const groups = categories.map((category) => ({
      key: category.id,
      name: category.name,
      rows: rows.filter((row) => row.category_id === category.id)
    }));
    const orphans = rows.filter((row) => !known.has(row.category_id));
    if (orphans.length) groups.push({ key: "none", name: "未分类", rows: orphans });
    groups.forEach((group) => group.rows.sort((a, b) => (b.is_pinned - a.is_pinned) || String(b.sort_date || "").localeCompare(String(a.sort_date || ""))));
    return groups.filter((group) => group.rows.length);
  }

  function activityRow(row) {
    return `<tr data-row-type="activity" data-row-id="${escapeHtml(row.id)}"><td data-label="日期">${escapeHtml(row.display_date)}</td><td data-label="活动">${escapeHtml(row.title)}${hasResumeFlag("activity") && row.show_in_resume !== false ? '<span class="db-mini-badge">简历</span>' : ""}</td><td data-label="照片">${(row.image_paths || []).length || "—"}</td><td data-label="置顶">${row.is_pinned ? '<span class="db-mini-badge" data-state="on">是</span>' : '<span class="db-mini-badge" data-state="off">否</span>'}</td><td data-label="线下">${row.is_offline ? "是" : "否"}</td><td data-label="状态">${publishBadge(row)}</td><td class="db-row-actions" data-label="操作"><button class="btn btn--small" type="button" data-edit="activity" data-id="${escapeHtml(row.id)}">编辑</button> <button class="btn btn--small" type="button" data-toggle-pin="activity" data-id="${escapeHtml(row.id)}">${row.is_pinned ? "取消置顶" : "置顶"}</button> <button class="btn btn--small" type="button" data-delete="activity" data-id="${escapeHtml(row.id)}">删除</button></td></tr>`;
  }

  function activityPanel() {
    const record = state.editing.activity || {};
    const groups = activityGroups();
    const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
    const current = state.activityFilter || "all";
    const multi = groups.length > 1;
    const visible = multi && current !== "all" ? groups.filter((group) => group.key === current) : groups;

    const chips = multi
      ? `<div class="db-chipbar" role="tablist" aria-label="按分类筛选活动">${[
        `<button type="button" class="db-chip ${current === "all" ? "is-active" : ""}" data-activity-filter="all">全部<em>${total}</em></button>`,
        ...groups.map((group) => `<button type="button" class="db-chip ${current === group.key ? "is-active" : ""}" data-activity-filter="${escapeHtml(group.key)}">${escapeHtml(group.name)}<em>${group.rows.length}</em></button>`)
      ].join("")}</div>`
      : "";

    const sections = visible.map((group) => {
      // 多分类时“全部”视图默认收成概览；只有一个分类就直接展开
      const collapsed = multi && current === "all" && state.activityCollapsed[group.key] !== false;
      const liveCount = group.rows.filter((row) => row.is_published !== false).length;
      const pinned = group.rows.filter((row) => row.is_pinned).length;
      return `
        <section class="db-award-group${collapsed ? " is-collapsed" : ""}" data-activity-group="${escapeHtml(group.key)}">
          <button type="button" class="db-award-head" data-activity-toggle="${escapeHtml(group.key)}" aria-expanded="${collapsed ? "false" : "true"}">
            <span class="db-award-dot"></span>
            <span class="db-award-name">${escapeHtml(group.name)}</span>
            <span class="db-award-count">${group.rows.length} 条 · 可见 ${liveCount} · 置顶 ${pinned}</span>
            <span class="db-award-caret" aria-hidden="true"></span>
          </button>
          <div class="db-award-body" ${collapsed ? "hidden" : ""}>
            <table class="db-admin-table db-admin-table-cards">
              <thead><tr><th>日期</th><th>活动</th><th>照片</th><th>置顶</th><th>线下</th><th>状态</th><th>操作</th></tr></thead>
              <tbody>${group.rows.map(activityRow).join("")}</tbody>
            </table>
          </div>
        </section>`;
    }).join("");

    return `
      ${editorHeader("activity", "活动经历")}
      <form data-form="activity" ${state.editing.activity ? "" : "hidden"}>
        <div class="db-form-grid">
          <label>分类<select name="category_id" required>${categoryOptions("activity", record.category_id)}</select></label>
          ${field("显示日期", "display_date", record.display_date || "", "text", "required")}
          ${field("排序日期", "sort_date", record.sort_date || "", "date")}
          ${field("活动名称", "title", record.title || "", "text", "required")}
          ${field("活动名称（英文）", "title_en", record.title_en || "")}
          ${field("置顶顺序", "pin_order", record.pin_order ?? 1000, "number")}
          ${field("普通排序", "sort_order", record.sort_order ?? 1000, "number")}
          ${checkboxHinted("置顶", "is_pinned", record.is_pinned,
        "勾上 = 在研学与实践里排最前，简历的「研学与实践」区最多列 6 条，置顶的优先占用。")}
          ${checkboxHinted("线下", "is_offline", record.is_offline,
        "只加一个「线下」小标签（线下研学、线下活动），不改变排序。")}
          ${checkboxHinted("发布到站点", "is_published", record.is_published !== false,
        "勾上 = 对公网可见（列表页、简历、幻灯片都会取）；取消 = 存成草稿，后台可见、前台不出现。")}
          ${checkboxHinted("在列表显示", "is_visible", record.is_visible !== false,
        "控制是否出现在「研学」列表页；关掉只影响列表页，不影响简历和幻灯片。")}
          ${hasResumeFlag("activity")
        ? checkboxHinted("激活（进简历 / 幻灯片）", "show_in_resume", record.show_in_resume !== false,
          "这条有没有资格进入正式输出（A4 简历、幻灯片）。取消 = 只在后台和列表页保留，简历与幻灯片都不出现。")
        : resumeFlagHint("activity")}
          ${textarea("活动描述", "description", record.description || "")}
          ${textarea("活动描述（英文，留空自动用中文）", "description_en", record.description_en || "")}
          ${uploader({
      name: "image_paths",
      label: "活动照片",
      kind: "activities",
      values: record.image_paths || [],
      accept: "image/*",
      hint: "自动压缩到长边 1600、转 WebP；单文件 ≤ 10MB，可一次传多张"
    })}
        </div>
        <div class="db-form-actions"><button class="btn btn--primary" type="submit">保存</button><button class="btn btn--inverse" type="button" data-cancel="activity">取消</button></div>
      </form>
      ${chips}
      <div class="db-award-groups">${sections || '<p class="db-empty">还没有活动记录。</p>'}</div>
    `;
  }

  const PDF_API = "/api/pdf";

  function formatPdfTime(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    const pad = (value) => String(value).padStart(2, "0");
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function renderPdfMeta(meta) {
    const rows = [["a4", "A4 版"], ["full", "完整版"], ["slides", "幻灯片"]];
    rows.forEach(([key]) => {
      const node = app.querySelector(`[data-pdf-meta="${key}"]`);
      if (!node) return;
      if (meta === null) {
        node.textContent = "读不到状态";
        node.dataset.state = "error";
        return;
      }
      const item = (meta && meta[key]) || {};
      let text = pdfMetaText(item);
      if (meta.building && (!meta.buildingKind || meta.buildingKind === key)) {
        text += " · 正在重建…";
        node.dataset.state = "building";
      } else if (item.stale) {
        text += " · 内容有更新，建议重建";
        node.dataset.state = "stale";
      } else {
        node.dataset.state = "fresh";
      }
      node.textContent = text;
    });
    const error = app.querySelector("[data-pdf-error]");
    if (error) {
      const message = (meta && meta.lastError) || "";
      error.textContent = message ? `上次重建的提示：${message}` : "";
      error.hidden = !message;
    }
  }

  function pdfMetaText(item) {
    if (!item) return "还没有生成过";
    const parts = [];
    if (item.pages) parts.push(`${item.pages} 页`);
    if (item.bytes) parts.push(`${(item.bytes / 1048576).toFixed(1)} MB`);
    if (item.generatedAt) parts.push(`更新于 ${formatPdfTime(item.generatedAt)}`);
    return parts.join(" · ") || "还没有生成过";
  }

  async function loadPdfMeta() {
    try {
      const response = await fetch(`${PDF_API}/meta`, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const meta = await response.json();
      renderPdfMeta(meta);
      return meta;
    } catch (error) {
      renderPdfMeta(null);
      return null;
    }
  }

  function pdfCard() {
    return `
      <section class="db-pdf-card">
        <div>
          <h2>简历 PDF</h2>
          <p class="db-pdf-row"><span class="db-pdf-tag">A4 版</span><span class="db-pdf-card-meta" data-pdf-meta="a4">读取中…</span></p>
          <p class="db-pdf-row"><span class="db-pdf-tag">完整版</span><span class="db-pdf-card-meta" data-pdf-meta="full">读取中…</span></p>
          <p class="db-pdf-row"><span class="db-pdf-tag">幻灯片</span><span class="db-pdf-card-meta" data-pdf-meta="slides">读取中…</span></p>
          <p class="db-pdf-card-hint">改了内容点一次重建，A4 版和幻灯片会一起更新；没改就不用点。 <a class="db-pdf-log-link" href="/changelog/?full=1" target="_blank" rel="noopener">查看完整更新记录（含维护项）</a></p>
          <p class="db-pdf-card-error" data-pdf-error hidden></p>
        </div>
        <button class="btn btn--inverse" type="button" data-pdf-rebuild>重建 PDF</button>
      </section>
    `;
  }

  function pdfModal() {
    return `
      <div class="db-modal" data-pdf-modal hidden>
        <div class="db-modal-box" role="dialog" aria-modal="true" aria-labelledby="pdf-modal-title">
          <h3 id="pdf-modal-title">重建简历 PDF？</h3>
          <p>会用当前最新内容重新生成 A4 版和幻灯片版，大约 20–40 秒。重建期间别人下载到的还是旧文件，完成后自动换成新的。</p>
          <div class="db-modal-actions">
            <button class="btn btn--small" type="button" data-pdf-cancel>先不重建</button>
            <button class="btn btn--inverse btn--small" type="button" data-pdf-confirm>开始重建</button>
          </div>
        </div>
      </div>
    `;
  }

  async function pollPdf() {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const meta = await loadPdfMeta();
      if (!meta) continue;
      if (!meta.building && !(meta.a4 && meta.a4.stale) && !(meta.slides && meta.slides.stale)) {
        status(`PDF 已重建：A4 ${meta.a4?.pages || "?"} 页 · 幻灯片 ${meta.slides?.pages || "?"} 页`, "success");
        return;
      }
      if (!meta.building && meta.lastError) return;
    }
    status("重建还在进行，过一会儿刷新看看。", "info");
  }

  async function rebuildPdf() {
    const modal = app.querySelector("[data-pdf-modal]");
    if (modal) modal.hidden = true;
    const { data: { session } } = await supabase.auth.getSession();
    status("已提交重建，正在生成…（A4 版 + 幻灯片，约 20–40 秒）", "info");
    try {
      const response = await fetch(`${PDF_API}/rebuild`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session?.access_token || ""}` },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
      if (payload.message) status(payload.message, "info");
      await pollPdf();
    } catch (error) {
      status(error.message || "重建失败", "error");
      await loadPdfMeta();
    }
  }

  // 把「编辑」表单从面板顶部挪到被编辑的那一行下面，省得忘了自己在改哪条
  function placeInlineEditors() {
    // profile 是渲染时就地展开的（见 profileForm），这里只处理另外三个
    const types = [["category", "category"], ["award", "award"], ["activity", "activity"]];
    types.forEach(([type, formName]) => {
      const editing = state.editing[type];
      if (!editing || !editing.id) return;
      const form = app.querySelector(`form[data-form="${formName}"]`);
      const row = app.querySelector(`tr[data-row-type="${type}"][data-row-id="${editing.id}"]`);
      if (!form || !row) return;
      const holder = document.createElement("tr");
      holder.className = "db-edit-row";
      const cell = document.createElement("td");
      cell.colSpan = Math.max(1, row.children.length);
      cell.append(form);
      holder.append(cell);
      row.after(holder);
      row.classList.add("is-editing");
      form.hidden = false;
      holder.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function renderDashboard(user) {
    app.innerHTML = `
      <div class="db-admin-toolbar"><strong>管理员：${escapeHtml(user.email || "")}</strong><button class="btn btn--inverse" type="button" data-signout>退出登录</button></div>
      ${pdfCard()}
      ${pdfModal()}
      <div class="db-admin-tabbar">
        <nav class="db-admin-tabs" aria-label="内容管理">
          ${[
            ["profile", "个人描述", state.profileSections.length],
            ["award", "荣誉", state.awards.length],
            ["activity", "活动", state.activities.length],
            ["category", "分类", state.categories.length]
          ].map(([key, label, count]) => `<button type="button" class="${state.tab === key ? "is-active" : ""}" data-tab="${key}"${state.tab === key ? ' aria-current="page"' : ""}>${label}<span class="db-tab-count">${count}</span></button>`).join("")}
        </nav>
      </div>
      <section class="db-admin-panel" data-panel="profile" ${state.tab === "profile" ? "" : "hidden"}>${profilePanel()}</section>
      <section class="db-admin-panel" data-panel="award" ${state.tab === "award" ? "" : "hidden"}>${awardPanel()}</section>
      <section class="db-admin-panel" data-panel="activity" ${state.tab === "activity" ? "" : "hidden"}>${activityPanel()}</section>
      <section class="db-admin-panel" data-panel="category" ${state.tab === "category" ? "" : "hidden"}>${categoryPanel()}</section>
    `;
    refreshUploaders();
    loadPdfMeta();
    placeInlineEditors();
    app.querySelectorAll("[data-md-editor]").forEach(schedulePreview);
  }

  async function loadData() {
    const [siteProfile, sections, categories, awards, activities] = await Promise.all([
      supabase.from("site_profile").select("*").eq("id", 1).maybeSingle(),
      supabase.from("profile_sections").select("*").order("sort_order"),
      supabase.from("categories").select("*").order("content_type").order("sort_order"),
      supabase.from("awards").select("*"),
      supabase.from("activities").select("*")
    ]);
    const error = [siteProfile, sections, categories, awards, activities].find((result) => result.error)?.error;
    if (error) throw error;
    const flagProbes = await Promise.all(
      Object.values(RESUME_FLAG_TABLES).map((table) => supabase.from(table).select("show_in_resume").limit(1))
    );
    state.showInResume = {};
    Object.entries(RESUME_FLAG_TABLES).forEach(([type, table], index) => {
      state.showInResume[type] = !flagProbes[index].error;
    });
    const goldProbe = await supabase.from("awards").select("highlight").limit(1);
    state.goldFlag = !goldProbe.error;
    const featuredProbe = await supabase.from("awards").select("is_featured").limit(1);
    state.featuredFlag = !featuredProbe.error;
    state.siteProfile = siteProfile.data || {};
    state.profileSections = sections.data || [];
    state.categories = categories.data || [];
    state.awards = awards.data || [];
    state.activities = activities.data || [];
  }

  async function verifyAdmin(session) {
    const { data, error } = await supabase.from("admin_users").select("user_id").eq("user_id", session.user.id).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("当前账号不在 admin_users 管理员名单中。");
  }

  function showLogin() {
    app.innerHTML = `
      <form data-form="login" class="db-admin-login">
        <div class="db-form-grid">
          ${field("登录邮箱", "email", "", "email", "required autocomplete=\"email\"")}
          ${field("密码", "password", "", "password", "required autocomplete=\"current-password\"")}
        </div>
        <div class="db-form-actions"><button class="btn btn--primary" type="submit">登录</button></div>
      </form>
    `;
  }

  async function boot() {
    if (!isSupabaseConfigured || !supabase) {
      showLogin();
      status("请先在 _config.yml 中填写 Supabase project_url 和 publishable_key。", "error");
      return;
    }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      showLogin();
      return;
    }
    try {
      await verifyAdmin(session);
      await loadData();
      renderDashboard(session.user);
      status("");
    } catch (error) {
      await supabase.auth.signOut();
      showLogin();
      status(formatSupabaseError(error), "error");
    }
  }

  function clearContentCache() {
    try {
      // 前台把公开数据缓存在 localStorage（键名 sb:v2:<url>），后台改完必须一起清掉，
      // 否则前台刷新还会拿旧缓存（列表、条数之类的改动看起来"没生效"）。
      // 注意只能清 "sb:" 开头的：Supabase 自己的登录态键是 "sb-<ref>-auth-token"，
      // 用 "sb" 当条件会把它一起删掉，保存完就被踢下线（getUser() 返回 null）。
      const isContentKey = (key) => key.startsWith("sb:") && !key.includes("auth-token");
      Object.keys(localStorage).filter(isContentKey).forEach((key) => localStorage.removeItem(key));
      Object.keys(sessionStorage).filter(isContentKey).forEach((key) => sessionStorage.removeItem(key));
    } catch { /* 忽略 */ }
  }

  async function getAdminUser() {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) return session.user;
    const { data } = await supabase.auth.getUser();
    return data?.user || null;
  }

  async function refreshDashboard() {
    const user = await getAdminUser();
    if (!user) {
      showLogin();
      status("登录已过期，请重新登录。", "error");
      return;
    }
    renderDashboard(user);
    syncPublishLock();
  }

  async function refreshAfterWrite() {
    clearContentCache();
    await loadData();
    await refreshDashboard();
  }

  async function saveRecord(type, form) {
    const data = new FormData(form);
    const payload = Object.fromEntries(data.entries());
    if (["profile", "category", "award", "activity"].includes(type)) payload.is_visible = data.has("is_visible");
    if (["award", "activity"].includes(type)) {
      payload.is_pinned = data.has("is_pinned");
      payload.is_offline = data.has("is_offline");
      payload.is_published = data.has("is_published");
    }
    // 三层开关定稿后，show_in_resume / is_visible 不再单独暴露：
    // 荣誉的去留完全由「公网可见 → 主简历推荐 → 封面精选」三层决定，
    // 这两个旧字段统一写成 true，避免库里出现“可见但没激活”这种互相矛盾的组合。
    if (type === "award") {
      payload.is_visible = true;
      if (hasResumeFlag(type)) payload.show_in_resume = true;
      else delete payload.show_in_resume;
    } else if (hasResumeFlag(type)) payload.show_in_resume = data.has("show_in_resume");
    else delete payload.show_in_resume;
    if (type === "award" && hasGoldFlag()) payload.highlight = data.has("highlight");
    else delete payload.highlight;
    if (type === "award" && hasFeaturedFlag()) payload.is_featured = data.has("is_featured");
    else delete payload.is_featured;
    if (type === "award") {
      payload.certificate_paths = (payload.certificate_paths || "")
        .split("\n").map((value) => value.trim()).filter(Boolean);
    }
    ["sort_order", "pin_order"].forEach((key) => { if (key in payload) payload[key] = Number(payload[key] || 1000); });
    if (type === "profile") {
      // 配图：手填链接优先，其次用上传的最后一张；两者都空 = 回到默认图
      const uploads = String(payload.image_url || "").split("\n").map((value) => value.trim()).filter(Boolean);
      const manual = String(payload.image_url_text || "").trim();
      payload.image_url = manual || uploads[uploads.length - 1] || "";
      delete payload.image_url_text;
      payload.section_type = payload.image_url ? "rich_text_image" : "rich_text";
    }
    if (type === "activity") payload.image_paths = (payload.image_paths || "").split(/[\n,]/).map((value) => value.trim()).filter(Boolean);
    if (type === "resume_summary") {
      const body = String(payload.body_markdown || "").trim();
      const existing = resumeSummaryRow();
      if (!body) {
        // 留空 = 交还给自动压缩
        if (existing) {
          const result = await supabase.from("profile_sections").delete().eq("section_key", "resume_summary");
          if (result.error) throw result.error;
        }
        status("已恢复自动压缩。", "success");
        await refreshAfterWrite();
        return;
      }
      const result = await supabase.from("profile_sections").upsert({
        section_key: "resume_summary",
        title: "简历概览",
        title_en: "Profile",
        section_type: "rich_text",
        body_markdown: body,
        sort_order: 1,
        is_visible: true
      }, { onConflict: "section_key" }).select("section_key");
      if (result.error) throw result.error;
      if (!result.data || !result.data.length) throw new Error("写入被数据库权限拦截，请确认当前账号是管理员。");
      status("简历概览已保存。要让 PDF 同步，点上方「重建 PDF」。", "success");
      await refreshAfterWrite();
      return;
    }
    if (type === "site_profile") {
      const avatarUploads = String(payload.avatar_url || "").split("\n").map((value) => value.trim()).filter(Boolean);
      const avatarManual = String(payload.avatar_url_text || "").trim();
      payload.avatar_url = avatarManual || avatarUploads[avatarUploads.length - 1] || "";
      delete payload.avatar_url_text;
      // 顶部图标：三个 url 字段 + 三个勾，合成 header_links 一个 jsonb 入库
      const links = {};
      LINK_PLATFORMS.map(([key]) => key).forEach((key) => {
        links[key] = {
          url: String(payload[`link_${key}_url`] || "").trim(),
          visible: data.has(`link_${key}_visible`)
        };
        delete payload[`link_${key}_url`];
        delete payload[`link_${key}_visible`];
      });
      payload.header_links = links;
      const result = await supabase.from("site_profile").update(payload).eq("id", 1);
      if (result.error) throw result.error;
    } else if (type === "profile") {
      const result = await supabase.from("profile_sections").upsert(payload, { onConflict: "section_key" });
      if (result.error) throw result.error;
    } else {
      const table = type === "award" ? "awards" : type === "activity" ? "activities" : "categories";
      const id = state.editing[type]?.id;
      const result = id
        ? await supabase.from(table).update(payload).eq("id", id)
        : await supabase.from(table).insert(payload);
      if (result.error) throw result.error;
    }
    state.editing[type] = null;
    await refreshAfterWrite();
    status("已保存。", "success");
  }

  async function deleteRecord(type, id) {
    const table = type === "profile" ? "profile_sections" : type === "award" ? "awards" : type === "activity" ? "activities" : "categories";
    const result = await supabase.from(table).delete().eq("id", id);
    if (result.error) throw result.error;
    await refreshAfterWrite();
    status("已删除。", "success");
  }

  async function togglePin(type, id) {
    const table = type === "award" ? "awards" : "activities";
    const row = state[type === "award" ? "awards" : "activities"].find((item) => item.id === id);
    const result = await supabase.from(table).update({ is_pinned: !row.is_pinned }).eq("id", id);
    if (result.error) throw result.error;
    await loadData();
    await refreshDashboard();
    status(row.is_pinned ? "已取消置顶。" : "已置顶。", "success");
  }

  app.addEventListener("input", (event) => {
    const editor = event.target.closest?.("[data-md-editor]");
    if (editor && event.target.matches("textarea")) schedulePreview(editor);
  });

  app.addEventListener("click", async (event) => {
    const target = event.target.closest("button");
    if (!target) {
      if (event.target.matches?.("[data-pdf-modal]")) event.target.hidden = true;
      return;
    }
    try {
      if (target.dataset.mdModeSet) {
        const editor = target.closest("[data-md-editor]");
        if (editor) {
          editor.dataset.mdMode = target.dataset.mdModeSet;
          editor.querySelectorAll("[data-md-mode-set]").forEach((btn) => btn.classList.toggle("is-active", btn === target));
          schedulePreview(editor);
        }
      } else if (target.dataset.awardFilter) {
        state.awardFilter = target.dataset.awardFilter;
        await refreshDashboard();
      } else if (target.dataset.awardToggle) {
        const key = target.dataset.awardToggle;
        const collapsed = state.awardCollapsed[key] === false;
        state.awardCollapsed[key] = collapsed;
        const group = target.closest(".db-award-group");
        if (group) {
          group.classList.toggle("is-collapsed", collapsed);
          const body = group.querySelector(".db-award-body");
          if (body) body.hidden = collapsed;
        }
        target.setAttribute("aria-expanded", collapsed ? "false" : "true");
      } else if (target.dataset.activityFilter) {
        state.activityFilter = target.dataset.activityFilter;
        await refreshDashboard();
      } else if (target.dataset.activityToggle) {
        const key = target.dataset.activityToggle;
        const collapsed = state.activityCollapsed[key] === false;
        state.activityCollapsed[key] = collapsed;
        const group = target.closest(".db-award-group");
        if (group) {
          group.classList.toggle("is-collapsed", collapsed);
          const body = group.querySelector(".db-award-body");
          if (body) body.hidden = collapsed;
        }
        target.setAttribute("aria-expanded", collapsed ? "false" : "true");
      } else if (target.dataset.tab) {
        state.tab = target.dataset.tab;
        await refreshDashboard();
      } else if (target.dataset.new) {
        state.editing[target.dataset.new] = {};
        state.tab = target.dataset.new;
        await refreshDashboard();
      } else if (target.dataset.cancel) {
        state.editing[target.dataset.cancel] = null;
        await refreshDashboard();
      } else if (target.dataset.edit) {
        const type = target.dataset.edit;
        const collection = type === "profile" ? state.profileSections : type === "category" ? state.categories : type === "award" ? state.awards : state.activities;
        state.editing[type] = collection.find((row) => row.id === target.dataset.id);
        state.tab = type;
        await refreshDashboard();
      } else if (target.dataset.delete) {
        if (window.confirm("确定删除这条内容吗？")) await deleteRecord(target.dataset.delete, target.dataset.id);
      } else if (target.dataset.toggleVisible) {
        const next = target.dataset.next === "true";
        if (target.dataset.toggleVisible === "profile") {
          const result = await supabase.from("profile_sections").update({ is_visible: next }).eq("id", target.dataset.id);
          if (result.error) throw result.error;
          status(next ? "已设为显示，首页会重新出现这个区块。" : "已设为隐藏，首页不再显示这个区块。", "success");
          await refreshAfterWrite();
        }
      } else if (target.dataset.summaryDraft) {
        const form = target.closest(".db-admin-panel")?.querySelector('form[data-form="resume_summary"]');
        const input = form?.querySelector("textarea[name='body_markdown']");
        if (input) {
          input.value = summaryDraft();
          input.focus();
          status("已按当前各区块生成草稿，可直接修改后保存。", "info");
        }
      } else if (target.dataset.summaryAuto) {
        const form = target.closest("form[data-form='resume_summary']");
        if (form) {
          form.querySelector("textarea[name='body_markdown']").value = "";
          await saveRecord("resume_summary", form);
        }
      } else if (target.dataset.togglePin) {
        await togglePin(target.dataset.togglePin, target.dataset.id);
      } else if (target.dataset.removeAsset !== undefined) {
        const node = target.closest("[data-uploader]");
        if (node) {
          const index = Number(target.dataset.removeAsset);
          setUploaderValues(node, uploaderValues(node).filter((_, i) => i !== index));
          status("已移除，记得点保存。", "info");
        }
      } else if (target.dataset.pdfRebuild !== undefined) {
        const modal = app.querySelector("[data-pdf-modal]");
        if (modal) modal.hidden = false;
      } else if (target.dataset.pdfCancel !== undefined) {
        const modal = app.querySelector("[data-pdf-modal]");
        if (modal) modal.hidden = true;
      } else if (target.dataset.pdfConfirm !== undefined) {
        await rebuildPdf();
      } else if (target.dataset.signout) {
        await supabase.auth.signOut();
        showLogin();
      }
    } catch (error) {
      status(formatSupabaseError(error), "error");
    }
  });

  app.addEventListener("change", (event) => {
    if (event.target.matches("[data-upload-input]")) handleUploadInput(event.target);
    if (event.target.matches('form[data-form="award"] input[name="is_published"]')) syncPublishLock();
  });

  app.addEventListener("dragover", (event) => {
    const drop = event.target.closest(".db-upload-drop");
    if (!drop) return;
    event.preventDefault();
    drop.classList.add("is-dragging");
  });

  app.addEventListener("dragleave", (event) => {
    const drop = event.target.closest(".db-upload-drop");
    if (drop) drop.classList.remove("is-dragging");
  });

  app.addEventListener("drop", async (event) => {
    const drop = event.target.closest(".db-upload-drop");
    if (!drop) return;
    event.preventDefault();
    drop.classList.remove("is-dragging");
    const input = drop.querySelector("[data-upload-input]");
    if (!input || !event.dataTransfer?.files?.length) return;
    input.files = event.dataTransfer.files;
    await handleUploadInput(input);
  });

  app.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    const button = event.submitter instanceof HTMLElement
      ? event.submitter
      : form.querySelector('button[type="submit"], button:not([type])');
    setButtonLoading(button, true);
    try {
      if (form.dataset.form === "login") {
        const data = new FormData(form);
        const result = await supabase.auth.signInWithPassword({ email: data.get("email"), password: data.get("password") });
        if (result.error) throw result.error;
        await boot();
      } else {
        await saveRecord(form.dataset.form, form);
      }
    } catch (error) {
      status(formatSupabaseError(error), "error");
    } finally {
      setButtonLoading(button, false);
    }
  });

  boot();
}
