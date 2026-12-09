---
layout: archive
title: "版本记录"
permalink: /changelog/
author_profile: false
sitemap: true
---

<div class="db-changelog">
  <p class="db-page-intro">这个站点每次上线的改动都记在这里，最新的在最上面。</p>
  <p class="db-admin-note" data-admin-note hidden>当前显示维护细节（仅管理员可见的条目）。</p>

  <article class="db-release is-latest" data-release="v1.1.2">
    <header class="db-release-head">
      <span class="db-release-version">v1.1.2</span>
      <time datetime="2026-12-10">2026-12-10</time>
      <span class="db-release-badge">最新</span>
    </header>
    <ul>
      <li>研学照片改为等宽 16:9 方格：桌面一行最多两张、手机一行一张，尺寸统一不再参差，点击可放大看原图。</li>
      <li>A4 简历页脚整体下移并收紧留白，第一页多显示一行奖项，正文和页脚横线不再重叠。</li>
      <li>全站图片补上 WebP 版本，首页与研学页的图片传输体积减少约 2.9 MB。</li>
      <li>清理模板遗留的示例页与示例 PDF（Talks / Teaching / Blog / Portfolio 等），站点地图只保留真实页面。</li>
      <li>补齐站点默认描述、页脚「管理」字号与后台页签样式等细节。</li>
    </ul>
  </article>

  <article class="db-release" data-release="v1.1.1">
    <header class="db-release-head">
      <span class="db-release-version">v1.1.1</span>
      <time datetime="2026-12-10">2026-12-10</time>
    </header>
    <ul>
      <li>简历页新增「完整版 PDF」：前两页仍是标准简历，第三页起附获奖统计饼图与全部奖项明细，两个版本都能直接下载。</li>
      <li>幻灯片封面细节调整：圆头像稍大并落在姓名右侧，右侧生活照改为白色相纸边框。</li>
    </ul>
  </article>

  <article class="db-release" data-release="v1.1.0">
    <header class="db-release-head">
      <span class="db-release-version">v1.1.0</span>
      <time datetime="2026-12-09">2026-12-09</time>
    </header>
    <ul>
      <li>简历二维码文案改为「扫码查看最新版」。</li>
      <li>版本记录页改为居中显示；页脚版本号、版本记录入口可直接点进来。</li>
      <li>首页身份卡固定为 200px 高：右侧照片 180px 高、上下各留 10px，左侧头像与姓名区整组垂直居中。</li>
      <li>首页姓名下方新增常用平台图标按钮（GitHub、Google Scholar、LinkedIn、X、Codeforces、洛谷、LeetCode、知乎、哔哩哔哩、小红书、微博、个人网站），点开直达对应主页。</li>
      <li>幻灯片版封面改版：圆形头像缩小到姓名右侧，原来右侧的大圆位置换成生活照。</li>
    </ul>
  </article>

  <article class="db-release" data-release="v1.0.13">
    <header class="db-release-head">
      <span class="db-release-version">v1.0.13</span>
      <time datetime="2026-12-09">2026-12-09</time>
    </header>
    <ul>
      <li>荣誉金色标签统一口径（全国/国际级、一等奖以上），首页卡片与简历行标一致。</li>
      <li>首页去掉重复的概览段落；研学页只有一个分类时不再显示筛选按钮。</li>
      <li>手机端简历不再被裁切，联系方式保留邮箱与手机号。</li>
    </ul>
  </article>

  <article class="db-release" data-release="v1.0.12">
    <header class="db-release-head">
      <span class="db-release-version">v1.0.12</span>
      <time datetime="2026-12-09">2026-12-09</time>
    </header>
    <ul>
      <li>全站改为白纸底色、单列紧凑排版，页脚统一为姓名 / 学校 / 联系方式 / 版本信息。</li>
      <li>A4 预览与下载的 PDF 排版对齐，概览行距压缩到单行。</li>
      <li>幻灯片版切换入口更显眼，封面改成圆形成像。</li>
    </ul>
  </article>

  <article class="db-release" data-release="v1.0.0">
    <header class="db-release-head">
      <span class="db-release-version">v1.0.0</span>
      <time datetime="2026-12-09">2026-12-09</time>
    </header>
    <ul>
      <li>全站改为 Supabase 动态渲染：内容在后台维护，排版与样式单独演进。</li>
      <li>简历提供 A4 分页预览、PDF 下载与幻灯片版三种形态。</li>
    </ul>
  </article>

  <article class="db-release" data-release="v0.9.0">
    <header class="db-release-head">
      <span class="db-release-version">v0.9.0</span>
      <time datetime="2026-12-07">2026-12-07</time>
    </header>
    <ul>
      <li>视觉层更新：玻璃质感、更紧凑的行距与留白、手机端适配。</li>
    </ul>
  </article>

  <p class="db-changelog-note">更早的版本没有逐条记录。</p>

  <script type="module">
    // 维护类条目不在公开页里；只有 ?full=1 且当前会话是管理员时，才向服务器取回来渲染。
    (async function () {
      var params = new URLSearchParams(window.location.search);
      if (params.get("full") !== "1") return;
      var root = document.querySelector(".db-changelog");
      if (!root) return;

      var note = root.querySelector("[data-admin-note]");
      function refuse(message) {
        if (!note) return;
        note.textContent = message;
        note.hidden = false;
      }

      try {
        var mod = await import("{{ '/assets/js/supabase-client.js' | relative_url }}");
        var supabase = mod.supabase;
        if (!supabase) return refuse("维护记录需要管理员登录后才能查看。");

        var sessionResult = await supabase.auth.getSession();
        var session = sessionResult && sessionResult.data ? sessionResult.data.session : null;
        if (!session) return refuse("维护记录需要管理员登录后才能查看。");

        var adminResult = await supabase
          .from("admin_users")
          .select("user_id")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (adminResult.error || !adminResult.data) return refuse("维护记录需要管理员登录后才能查看。");

        var response = await fetch("{{ '/assets/data/admin-changelog.json' | relative_url }}", { cache: "no-store" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        var log = await response.json();

        Object.keys(log).forEach(function (version) {
          var article = root.querySelector('[data-release="' + version + '"]');
          if (!article) return;
          var list = article.querySelector("ul");
          if (!list) {
            list = document.createElement("ul");
            article.appendChild(list);
          }
          (log[version] || []).forEach(function (text) {
            var item = document.createElement("li");
            item.className = "is-admin-item";
            item.textContent = text;
            list.appendChild(item);
          });
        });

        root.classList.add("is-full");
        if (note) {
          note.textContent = "当前为管理员视图，额外显示维护类条目。";
          note.hidden = false;
        }
      } catch (error) {
        refuse("维护记录加载失败：" + (error && error.message ? error.message : "未知错误"));
      }
    })();
  </script>
</div>
