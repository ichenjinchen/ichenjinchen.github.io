---
layout: archive
title: "版本记录"
permalink: /changelog/
author_profile: false
sitemap: true
---

<div class="db-changelog">
  <p class="db-page-intro">这个站点每次上线的改动都记在这里，最新的在最上面。</p>

  <article class="db-release is-latest">
    <header class="db-release-head">
      <span class="db-release-version">v1.1.0</span>
      <time datetime="2026-12-09">2026-12-09</time>
      <span class="db-release-badge">最新</span>
    </header>
    <ul>
      <li>后台新增「重建 PDF」按钮：二次确认后由服务器用最新内容重出 A4 版和幻灯片版 PDF（约 20 秒），不用再找开发者发版。</li>
      <li>后台卡片分开显示 A4 版与幻灯片版的页数、体积和更新时间。</li>
      <li>简历二维码文案改为「扫码查看最新版」。</li>
      <li>后台整体改为 macOS 15 毛玻璃风、字号统一收小、表单最多四列；保存成功/失败改为右上角滑入提示条。</li>
      <li>后台「首页概览区块显示数量」移除：首页显示哪些区块改由「个人描述」列表的显示/隐藏直接控制，列表里可一键切换。</li>
      <li>版本记录页改为居中显示；新增本页版本记录，页脚版本号可直接点进来。</li>
      <li>后台可直接上传头像和首页身份卡配图（拖动或选择文件，自动压缩为 WebP），也可以继续粘贴图片链接。</li>
      <li>首页身份卡固定为 200px 高：右侧照片 180px 高、上下各留 10px，左侧头像与姓名区整组垂直居中。</li>
      <li>后台荣誉列表新增「简历」「金标」两列状态，是否上 A4/PDF 简历、是否显示金色标签一眼可见。</li>
      <li>后台新增「首页顶部图标链接」：GitHub、Google Scholar、LinkedIn、X、Codeforces、洛谷、LeetCode、知乎、哔哩哔哩、小红书、微博、个人网站可各自填网址并勾选是否显示，勾选后以图标按钮出现在首页姓名下方；原来的侧栏字段已随侧栏一起移除。</li>
    </ul>
  </article>

  <article class="db-release">
    <header class="db-release-head">
      <span class="db-release-version">v1.0.13</span>
      <time datetime="2026-12-09">2026-12-09</time>
    </header>
    <ul>
      <li>个人概览 6 条改由后台「简历概览」维护，改完保存即生效，留空恢复自动压缩。</li>
      <li>荣誉金标改为后台勾选（全国/国际级 + 一等奖以上），首页卡片与简历行标口径统一。</li>
      <li>首页去掉重复的概览段落；研学页只有一个分类时不再显示筛选按钮。</li>
      <li>手机端简历不再被裁切，联系方式保留邮箱与手机号。</li>
    </ul>
  </article>

  <article class="db-release">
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

  <article class="db-release">
    <header class="db-release-head">
      <span class="db-release-version">v1.0.0</span>
      <time datetime="2026-12-09">2026-12-09</time>
    </header>
    <ul>
      <li>全站改为 Supabase 动态渲染：内容在后台维护，排版与样式单独演进。</li>
      <li>简历提供 A4 分页预览、PDF 下载与幻灯片版三种形态。</li>
      <li>内容管理后台上线：荣誉、活动、个人描述、分类都可以自己改。</li>
    </ul>
  </article>

  <article class="db-release">
    <header class="db-release-head">
      <span class="db-release-version">v0.9.0</span>
      <time datetime="2026-12-07">2026-12-07</time>
    </header>
    <ul>
      <li>视觉层更新：玻璃质感、更紧凑的行距与留白、手机端适配。</li>
    </ul>
  </article>

  <p class="db-changelog-note">更早的版本没有逐条记录。</p>
</div>
