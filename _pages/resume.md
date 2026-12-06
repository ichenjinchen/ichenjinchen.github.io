---
layout: default
title: "个人简历"
permalink: /resume/
author_profile: false
sitemap: true
---

<main class="resume-page" data-resume-page>
  <div class="resume-toolbar">
    <div class="db-pdf-card" data-resume-pdf-card>
      <strong>简历 PDF</strong>
      <span class="db-pdf-state" data-resume-pdf-state>检查中…</span>
      <span class="db-pdf-meta" data-resume-pdf-meta hidden></span>
      <div class="db-pdf-actions">
        <a class="btn btn--primary btn--small" data-resume-pdf-download href="{{ '/files/resume-jinchen-chen.pdf' | relative_url }}" hidden>下载 PDF</a>
        <button class="btn btn--small" type="button" data-resume-print>打印 / 另存为 PDF</button>
      </div>
    </div>
    <p class="resume-tip">PDF 由站点自动生成，内容随最新发布数据更新；打印时请选择 A4、勾选“背景图形”。</p>
  </div>

  <article class="resume-doc" data-resume-doc aria-busy="true">
    <p class="resume-loading">正在生成简历…</p>
  </article>
</main>
