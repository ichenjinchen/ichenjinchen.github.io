(() => {
  const storageKey = "site-language";
  const languages = new Set(["zh", "en"]);
  const translations = {
    zh: {
      brand: "陈瑾辰",
      navOverview: "概览",
      navHonors: "荣誉",
      navStudy: "研学",
      navPresentation: "演示",
      navResume: "简历",
      languageSwitch: "切换到英文",
      languageName: "EN",
      themeSettings: "明暗模式",
      themeOptions: "明暗模式选项",
      themeSystem: "跟随系统",
      themeLight: "浅色",
      themeDark: "深色",
      paletteSettings: "配色",
      paletteOptions: "配色方案",
      paletteNavy: "海军蓝",
      paletteForest: "森林绿",
      paletteSakura: "樱花粉",
      paletteCrimson: "中国红",
      paletteViolet: "紫罗兰",
      paletteAmber: "琥珀橙",
      paletteMint: "薄荷青",
      resumeTitle: "个人简历",
      resumeDownload: "下载 PDF",
      resumePrint: "打印 / 另存为 PDF",
      resumePrintHint: "打印时请选择 A4 纸张并勾选“背景图形”。",
      resumeLoading: "正在生成简历…",
      resumeProfile: "基本信息",
      resumeHonors: "荣誉与奖项",
      resumeActivities: "研学与实践",
      resumeAbout: "个人介绍",
      resumeUpdated: "内容更新于",
      resumeGenerated: "PDF 生成于",
      resumeKey: "重点",
      resumePage: "第",
      resumePageOf: "页，共",
      resumePages: "页",
      resumeProofs: "项",
      github: "GitHub",
      follow: "联系方式",
      honorCategories: "荣誉分类",
      activityCategories: "活动分类",
      growthCategories: "成长分类",
      poweredBy: "技术支持：",
      feed: "订阅",
      website: "网站",
      email: "邮箱",
      dataUpdated: "数据最后更新",
      version: "版本",
      releaseDate: "发布时间",
      overview: "个人概览",
      featuredResults: "精选成果",
      importantHonors: "重要荣誉",
      featuredExperiences: "精选经历",
      studyPractice: "研学实践",
      viewAllHonors: "查看全部荣誉",
      viewAllActivities: "查看全部活动",
      viewAll: "查看全部",
      all: "全部",
      uncategorized: "未分类",
      additionalHonors: "补充荣誉",
      additionalActivities: "补充活动",
      date: "时间",
      event: "事件",
      award: "奖项",
      level: "等级",
      offline: "线下",
      presentationTabs: "简历演示页签",
      previous: "上一页",
      next: "下一页",
      fullscreen: "全屏",
      aboutMe: "个人概览",
      completeOverview: "查看完整概览",
      academicRecord: "学业表现",
      completeSchool: "查看完整校内内容",
      mathematics: "数学思维",
      completeMathematics: "查看全部数学成果",
      english: "英语能力",
      completeEnglish: "查看全部英语成果",
      coding: "信息学编程",
      completeCoding: "查看全部编程成果",
      completeActivities: "查看全部研学活动",
      wellRounded: "综合素质",
      completeWellRounded: "查看全部综合素质",
      contact: "谢谢浏览",
      backOverview: "返回概览",
      academicStrength: "学业全优 · 数理见长",
      academicRank: "历年成绩排名",
      squadLeader: "中队长",
      mathAwards: "项数学竞赛奖项",
      toeflScore: "TOEFL Junior · 小托福，满分 900",
      codingAwards: "项编程与人工智能相关奖项",
      hobbies: "绘画 · 篮球 · 吉他 · 公益 · 科技 · 话剧",
      rankFallback: "入学以来学科全优，学习功底扎实、习惯自律，历年总分排名第 1 / 40。",
      studying: "正在加载动态简历演示……",
      unknownError: "Supabase 请求失败，请检查配置和 RLS 策略。",
      guitarAlt: "弹吉他"
    },
    en: {
      brand: "Jinchen Chen",
      navOverview: "Overview",
      navHonors: "Honors",
      navStudy: "Activities",
      navPresentation: "Presentation",
      navResume: "Résumé",
      languageSwitch: "Switch to Chinese",
      languageName: "中",
      themeSettings: "Appearance",
      themeOptions: "Appearance options",
      themeSystem: "System",
      themeLight: "Light",
      themeDark: "Dark",
      paletteSettings: "Color theme",
      paletteOptions: "Color themes",
      paletteNavy: "Navy",
      paletteForest: "Forest",
      paletteSakura: "Sakura",
      paletteCrimson: "Crimson",
      paletteViolet: "Violet",
      paletteAmber: "Amber",
      paletteMint: "Mint",
      resumeTitle: "Résumé",
      resumeDownload: "Download PDF",
      resumePrint: "Print / Save as PDF",
      resumePrintHint: "Choose A4 paper and enable “Background graphics” when printing.",
      resumeLoading: "Building your résumé…",
      resumeProfile: "Profile",
      resumeHonors: "Honors & Awards",
      resumeActivities: "Study Tours & Practice",
      resumeAbout: "About Me",
      resumeUpdated: "Content updated",
      resumeGenerated: "PDF generated",
      resumeKey: "Key",
      resumePage: "Page",
      resumePageOf: "of",
      resumePages: "",
      resumeProofs: "",
      github: "GitHub",
      follow: "Contact",
      honorCategories: "Honor categories",
      activityCategories: "Activity categories",
      growthCategories: "Growth categories",
      poweredBy: "Powered by",
      feed: "Feed",
      website: "Website",
      email: "Email",
      dataUpdated: "Data last updated",
      version: "Version",
      releaseDate: "Released",
      overview: "Overview",
      featuredResults: "Featured results",
      importantHonors: "Featured honors",
      featuredExperiences: "Featured experiences",
      studyPractice: "Study & practice",
      viewAllHonors: "View all honors",
      viewAllActivities: "View all activities",
      viewAll: "View all",
      all: "All",
      uncategorized: "Uncategorized",
      additionalHonors: "Additional honors",
      additionalActivities: "Additional activities",
      date: "Date",
      event: "Event",
      award: "Award",
      level: "Level",
      offline: "Offline",
      presentationTabs: "Resume presentation slides",
      previous: "Previous slide",
      next: "Next slide",
      fullscreen: "Full screen",
      aboutMe: "About me",
      completeOverview: "View complete overview",
      academicRecord: "Academic record",
      completeSchool: "View school record",
      mathematics: "Mathematical thinking",
      completeMathematics: "View all mathematics results",
      english: "English",
      completeEnglish: "View all English results",
      coding: "Coding & CS",
      completeCoding: "View all coding results",
      completeActivities: "View all study activities",
      wellRounded: "Well-rounded",
      completeWellRounded: "View all activities",
      contact: "Thank you",
      backOverview: "Back to overview",
      academicStrength: "Strong academics · Mathematics & science",
      academicRank: "Overall ranking",
      squadLeader: "Class leader",
      mathAwards: "mathematics competition results",
      toeflScore: "TOEFL Junior · maximum score 900",
      codingAwards: "coding and artificial intelligence results",
      hobbies: "Drawing · Basketball · Guitar · Volunteering · Technology · Theatre",
      rankFallback: "Consistently excellent academic results, strong foundations and disciplined study habits; ranked 1st out of 40 overall.",
      studying: "Loading your interactive resume…",
      unknownError: "Could not load content from Supabase. Please check the configuration and RLS policies.",
      guitarAlt: "Playing guitar"
    }
  };

  const pageTranslations = {
    "/": { title: ["基本信息", "Profile"], intro: ["", ""] },
    "/honors/": { title: ["荣誉总览", "Honors"], intro: ["", ""] },
    "/cv/": { title: ["荣誉总览", "Honors"], intro: ["", ""] },
    "/presentation/": { title: ["简历演示", "Resume presentation"], intro: ["", ""] },
    "/resume/": { title: ["个人简历", "Résumé"], intro: ["", ""] },
    "/activities/": { title: ["研学实践", "Study & practice"], intro: ["科技、校园与社会实践的经历记录。", "Experiences in technology, school and community activities."] },
    "/school/": { title: ["校内成长", "School"], intro: ["学业表现、校内荣誉与学校成长记录。", "Academic performance, school honors and growth records."] },
    "/mathematics/": { title: ["数学思维", "Mathematical thinking"], intro: ["数学竞赛、思维训练与相关学习成果。", "Mathematics competitions, problem-solving practice and related results."] },
    "/english/": { title: ["英语能力", "English"], intro: ["英语学习经历、证书与代表性成绩。", "English learning experiences, certificates and representative results."] },
    "/programming/": { title: ["信息学编程", "Coding & computer science"], intro: ["从 Scratch、Python 到 C++ 的学习路径与竞赛成果。", "A learning path from Scratch and Python to C++, with competition results."] },
    "/comprehensive/": { title: ["综合素质", "Well-rounded"], intro: ["艺术、协作、兴趣与其他综合能力。", "Arts, collaboration, interests and other strengths."] }
  };

  const readSavedLanguage = () => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (languages.has(saved)) return saved;
    } catch {
      // Private browsing and locked-down browsers can disable localStorage.
    }
    return /^en(?:-|$)/i.test(navigator.language || "") ? "en" : "zh";
  };

  let currentLanguage = readSavedLanguage();
  document.documentElement.lang = currentLanguage === "en" ? "en" : "zh-CN";
  document.documentElement.dataset.language = currentLanguage;

  const text = (key, fallback = "") => translations[currentLanguage]?.[key] || fallback || key;

  // 文案口吻统一：中文描述不用“他 / 我”这类代称，句子能省主语就省，
  // 确实需要指代时直接写“陈瑾辰”。这里做一次兜底，后台同一条内容无需重复改。
  const COPY_FIXES = [
    [/他热爱数学、编程与创造/g, "热爱数学、编程与创造"],
    [/和睦的家庭氛围培养了他乐观钻研的态度，也让他立志成为对国家与社会有用的人。/g,
      "和睦的家庭氛围，养成了乐观钻研的态度，也立下成为对国家与社会有用之人的志向。"]
  ];
  const polishCopy = (value) => {
    let text = String(value ?? "");
    for (const [pattern, replacement] of COPY_FIXES) text = text.replace(pattern, replacement);
    return text.replace(/(^|[。！？；，\n])\s*[他她](?=[\u4e00-\u9fa5])/g, (match, lead) => lead);
  };

  const localized = (row, field, fallback = "") => {
    if (!row) return fallback;
    if (currentLanguage === "en") {
      const english = String(row[`${field}_en`] ?? "").trim();
      if (english) return english;
    }
    const value = String(row[field] ?? "").trim();
    return polishCopy(value) || fallback;
  };

  const setLanguageLabel = () => {
    const button = document.querySelector("[data-language-toggle]");
    if (!button) return;
    const label = button.querySelector("[data-language-toggle-label]");
    if (label) label.textContent = text("languageName");
    else button.textContent = text("languageName");
    button.title = text("languageSwitch");
    button.setAttribute("aria-label", text("languageSwitch"));
  };

  const applyStaticTranslations = () => {
    document.documentElement.lang = currentLanguage === "en" ? "en" : "zh-CN";
    document.documentElement.dataset.language = currentLanguage;

    document.querySelectorAll("[data-i18n-key]").forEach((element) => {
      const value = text(element.dataset.i18nKey, element.textContent.trim());
      if (element.matches("input, textarea")) element.placeholder = value;
      else element.textContent = value;
    });

    document.querySelectorAll("[data-i18n-zh][data-i18n-en]").forEach((element) => {
      const value = currentLanguage === "en" ? element.dataset.i18nEn : element.dataset.i18nZh;
      if (element.matches("input, textarea")) element.value = value;
      else element.textContent = value;
    });

    document.querySelectorAll("[data-i18n-aria-key]").forEach((element) => {
      const value = text(element.dataset.i18nAriaKey, element.getAttribute("aria-label") || "");
      element.setAttribute("aria-label", value);
      // 同时带 title 的元素（右上角图标按钮）把悬停提示一起翻译
      if (element.hasAttribute("title")) element.title = value;
    });

    document.querySelectorAll("[data-language-content]").forEach((element) => {
      element.hidden = element.dataset.languageContent !== currentLanguage;
    });

    const path = window.location.pathname === "/" ? "/" : `${window.location.pathname.replace(/\/+$/, "")}/`;
    const pageCopy = pageTranslations[path];
    if (pageCopy) {
      const title = document.querySelector(".page__title");
      const intro = document.querySelector(".db-page-intro");
      if (title) title.textContent = currentLanguage === "en" ? pageCopy.title[1] : pageCopy.title[0];
      if (intro && pageCopy.intro[0]) intro.textContent = currentLanguage === "en" ? pageCopy.intro[1] : pageCopy.intro[0];
      if (pageCopy.title[0]) {
        const brand = currentLanguage === "en" ? "Jinchen Chen" : "陈瑾辰";
        document.title = `${currentLanguage === "en" ? pageCopy.title[1] : pageCopy.title[0]} - ${brand}`;
      }
    }

    const meta = document.querySelector("[data-site-meta]");
    if (meta) {
      const version = meta.dataset.version || "";
      const releaseDate = meta.dataset.releaseDate || "";
      meta.textContent = currentLanguage === "en"
        ? `Version ${version} · Released ${releaseDate}`
        : `版本 ${version} · 发布时间 ${releaseDate}`;
    }
    const updated = document.querySelector("[data-data-updated]");
    if (updated) {
      const timestamp = updated.dataset.timestamp || "";
      updated.textContent = timestamp ? `${text("dataUpdated")} ${timestamp}` : "";
      updated.hidden = !timestamp;
    }
    setLanguageLabel();
  };

  const setLanguage = (language, persist = true) => {
    const next = languages.has(language) ? language : "zh";
    currentLanguage = next;
    if (persist) {
      try { window.localStorage.setItem(storageKey, next); } catch { /* best effort */ }
    }
    applyStaticTranslations();
    window.dispatchEvent(new CustomEvent("site-language-change", { detail: { language: next } }));
  };

  window.SiteI18n = {
    get language() { return currentLanguage; },
    text,
    localized,
    setLanguage,
    apply: applyStaticTranslations
  };

  window.addEventListener("site-data-updated", applyStaticTranslations);

  const init = () => {
    document.querySelector("[data-language-toggle]")?.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      setLanguage(currentLanguage === "zh" ? "en" : "zh");
    }, true);
    applyStaticTranslations();
    window.dispatchEvent(new CustomEvent("site-language-ready", { detail: { language: currentLanguage } }));
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
