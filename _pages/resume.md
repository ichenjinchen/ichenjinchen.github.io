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
    <div class="resume-viewbar-actions" data-resume-actions="paper">
      <span class="resume-viewbar-meta" data-resume-pdf-meta hidden></span>
      <div class="resume-version" data-resume-version-switch role="group" aria-label="简历版本">
        <button class="resume-version-btn is-active" type="button" data-resume-version="standard" aria-pressed="true">标准版</button>
        <button class="resume-version-btn" type="button" data-resume-version="full" aria-pressed="false" title="第三页起附获奖统计与全部奖项明细">完整版</button>
      </div>
      <button class="resume-viewbar-btn is-ghost" type="button" data-resume-print title="打印时选 A4、勾选“背景图形”">打印 A4</button>
      <a class="resume-viewbar-btn is-primary" data-resume-pdf-download href="{{ '/files/resume-jinchen-chen.pdf' | relative_url }}" download>下载 A4 PDF</a>
    </div>
    <div class="resume-viewbar-actions" data-resume-actions="slides" hidden>
      <span class="resume-viewbar-meta" data-resume-slides-meta hidden></span>
      <button class="resume-viewbar-btn is-ghost" type="button" data-resume-print-slides>打印幻灯片</button>
      <a class="resume-viewbar-btn is-primary" data-resume-slides-download href="{{ '/files/resume-slides.pdf' | relative_url }}" download data-resume-download="slides">下载幻灯片 PDF</a>
    </div>
  </div>

  <div class="resume-modal" data-resume-modal hidden>
    <div class="resume-modal-veil" data-resume-modal-cancel></div>
    <div class="resume-modal-card" role="dialog" aria-modal="true" aria-labelledby="resume-modal-title">
      <p class="resume-modal-kicker">导出确认</p>
      <h2 class="resume-modal-title" id="resume-modal-title" data-resume-modal-title>下载 A4 版 PDF</h2>
      <p class="resume-modal-meta" data-resume-modal-meta></p>
      <ul class="resume-modal-tips">
        <li>文件为 A4 版式，共 2 页，可直接打印或作为附件发送。</li>
        <li class="resume-modal-link">
          <span>如只需网页链接，把这个地址发给对方即可，内容跟随后台自动更新：</span>
          <span class="resume-modal-linkrow">
            <a class="resume-modal-url" data-resume-modal-url href="https://ichenjinchen.ai2x.site/resume/" target="_blank" rel="noopener">https://ichenjinchen.ai2x.site/resume/</a>
            <button class="resume-modal-copy" type="button" data-resume-modal-copy>复制</button>
          </span>
        </li>
      </ul>
      <div class="resume-modal-actions">
        <button class="resume-viewbar-btn is-ghost" type="button" data-resume-modal-cancel>取消</button>
        <a class="resume-viewbar-btn is-primary" data-resume-modal-ok download>确认下载</a>
      </div>
    </div>
  </div>

  <section class="resume-panel" data-resume-panel="paper">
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
          <a class="btn btn--small" href="{{ '/files/resume-slides.pdf' | relative_url }}" download data-resume-download="slides">下载 PDF</a>
        </div>
        <small>手机横屏观看更清楚</small>
      </div>
    </div>
    <p class="resume-tip">幻灯片按 16:9 设计：电脑上用 ← → 或空格翻页；手机上点“打开幻灯片”后横屏观看更清楚。</p>
  </section>
</main>
