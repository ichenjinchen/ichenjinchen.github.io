---
layout: default
title: "个人简历"
permalink: /resume/
author_profile: false
sitemap: true
---

<main class="resume-page" data-resume-page>
  <div class="resume-viewbar">
    <div class="resume-seg" role="tablist" aria-label="简历视图">
      <button type="button" class="resume-seg-btn is-active" role="tab" aria-selected="true" data-resume-view="paper">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 3v4h4M10 12h5M10 16h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        A4 版简历
      </button>
      <button type="button" class="resume-seg-btn" role="tab" aria-selected="false" data-resume-view="slides">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 17v3M9 21h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        幻灯片版<em>9 页</em>
      </button>
    </div>
    <div class="resume-viewbar-actions">
      <a class="resume-viewbar-link" href="{{ '/files/resume-jinchen-chen.pdf' | relative_url }}" download>A4 PDF</a>
      <a class="resume-viewbar-link" href="{{ '/files/resume-slides.pdf' | relative_url }}" download>幻灯片 PDF</a>
    </div>
  </div>

  <section class="resume-panel" data-resume-panel="paper">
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
  </section>

  <section class="resume-panel resume-slides" data-resume-panel="slides" hidden>
    <div class="resume-slides-frame">
      <iframe data-resume-slides data-src="{{ '/files/resume-slides.html' | relative_url }}" title="陈瑾辰简历幻灯片" loading="lazy" allow="fullscreen"></iframe>
      <button class="resume-slides-full" type="button" data-resume-slides-full>全屏演示</button>
      <div class="resume-slides-mobile">
        <p>幻灯片共 9 页，16:9 横版。</p>
        <div class="resume-slides-mobile-actions">
          <a class="btn btn--primary btn--small" href="{{ '/files/resume-slides.html' | relative_url }}">打开幻灯片</a>
          <a class="btn btn--small" href="{{ '/files/resume-slides.pdf' | relative_url }}" download>下载 PDF</a>
        </div>
        <small>手机横屏观看更清楚</small>
      </div>
    </div>
    <p class="resume-tip">幻灯片按 16:9 设计：电脑上用 ← → 或空格翻页；手机上点“打开幻灯片”后横屏观看更清楚。</p>
  </section>
</main>
