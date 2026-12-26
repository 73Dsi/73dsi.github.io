/* ============================================================
   语言 / 主题切换逻辑（一般不需要改这里）
   - 语言：第一次打开默认英文；点右上角按钮手动切换后，
     选择存进 localStorage，之后每次打开都记住。
   - 主题：默认跟随系统（深色/浅色），点右上角按钮手动切换，
     手动选择会被记住；没手动选过时跟随系统变化。
   ============================================================ */
(function () {
  var root = document.documentElement;

  function currentLang() {
    return root.classList.contains('lang-en') ? 'en' : 'zh';
  }

  /* 标签页标题直接读页面里的 <title>：
     标签内的文字是中文标题，data-en 属性是英文标题。
     改标题只需要改 index.html / notes.html 里的 <title> 那一行。 */
  var titleEl = document.querySelector('title');
  var zhTitle = titleEl.textContent;

  function applyTitle() {
    document.title = (currentLang() === 'en' && titleEl.dataset.en)
      ? titleEl.dataset.en
      : zhTitle;
  }

  /* 页面加载时先同步一次标题（语言由 head 里的脚本决定） */
  applyTitle();
  /* 固定单语的页面（无语言切换按钮）以 <html lang> 声明为准，不改写；
     否则会把固定英文页的 lang="en" 改成 zh-CN。 */
  if (document.getElementById('lang-toggle')) {
    root.lang = currentLang() === 'zh' ? 'zh-CN' : 'en';
  } else if (root.getAttribute('lang') !== 'en' && root.getAttribute('lang') !== 'zh-CN') {
    root.lang = currentLang() === 'zh' ? 'zh-CN' : 'en';
  }

  /* 语言切换按钮（笔记页固定单一语言，没有这个按钮，所以判空） */
  var langBtn = document.getElementById('lang-toggle');
  if (langBtn) langBtn.addEventListener('click', function () {
    var next = currentLang() === 'zh' ? 'en' : 'zh';
    root.classList.remove('lang-zh', 'lang-en');
    root.classList.add('lang-' + next);
    root.lang = next === 'zh' ? 'zh-CN' : 'en';
    applyTitle();
    try { localStorage.setItem('lang', next); } catch (e) {}
  });
  /* 白天 / 黑夜切换按钮：在当前生效主题的基础上取反 */
  document.getElementById('theme-toggle').addEventListener('click', function () {
    var systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var current = root.getAttribute('data-theme') || (systemDark ? 'dark' : 'light');
    var next = current === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
  });
})();

/* 笔记页：显示层把中文空心句号“。”自动替换为实心句号“．”
   （对应课程 tex 的 fullwidth-stop 映射；源文件文字不动，CSS 无法替换字形） */
(function () {
  if (!/\/notes\//.test(location.pathname)) return;
  function skippable(el) {
    return !!(el && el.closest && el.closest('.katex, script, style, textarea, input, code, pre'));
  }
  var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  var nodes = [], n;
  while ((n = walker.nextNode())) if (!skippable(n.parentElement)) nodes.push(n);
  nodes.forEach(function (t) {
    if (t.nodeValue.indexOf('。') !== -1) t.nodeValue = t.nodeValue.replace(/。/g, '．');
  });
})();

/* ============================================================
   笔记目录体验（读 .note-layout > nav.toc 的页面才生效）：
   - 宽屏（≥1360px）目录跟随滚动：滚过顶部后 fixed 钉在视口上沿，
     滚回自然位置上方时解除；
   - 滚动到哪一节，目录里对应条目加 .active 高亮；
   - 窄屏（目录在正文上方）注入悬浮「↑ 目录」按钮，页顶自动隐藏，
     点击平滑滚回目录。
   ============================================================ */
(function () {
  var toc = document.querySelector('.note-layout > nav.toc');
  if (!toc) return;
  var links = Array.prototype.slice.call(toc.querySelectorAll('a[href^="#"]'));
  var heads = links.map(function (a) {
    try { return document.querySelector(a.getAttribute('href')); }
    catch (e) { return null; }
  }).filter(Boolean);
  var wide = window.matchMedia('(min-width: 1360px)');
  var stuck = false;
  var natTop = 0;
  var fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'toc-fab has-toc';
  // 英文页面显示英文文案（CSS 按 lang 类切换）
  fab.innerHTML = '<span data-lang="zh">↑ 目录</span><span data-lang="en">↑ Contents</span>';
  document.body.appendChild(fab);
  fab.addEventListener('click', function () {
    toc.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  function barGap() {
    var bar = document.querySelector('.top-bar');
    return bar ? bar.getBoundingClientRect().height : 0;
  }
  function unstick() {
    stuck = false;
    toc.style.position = '';
    toc.style.top = '';
    toc.style.left = '';
    toc.style.right = '';
    toc.style.width = '';
    toc.style.maxHeight = '';
    toc.style.overflow = '';
    toc.style.zIndex = '';
  }
  function measure() {
    natTop = toc.getBoundingClientRect().top + window.scrollY;
  }
  function onScroll() {
    if (wide.matches) {
      if (!stuck) {
        var r = toc.getBoundingClientRect();
        if (r.top <= barGap() && window.scrollY > 0) {
          stuck = true;
          // 顶栏是 sticky、z-index 更高：钉住时要让开它的高度，否则被遮住
          var bar = document.querySelector('.top-bar');
          var barH = bar ? bar.getBoundingClientRect().height : 0;
          toc.style.position = 'fixed';
          toc.style.top = Math.round(barH) + 10 + 'px';
          toc.style.left = r.left + 'px';
          toc.style.width = r.width + 'px';
          toc.style.right = 'auto';
          toc.style.maxHeight = 'calc(100vh - 60px)';
          toc.style.overflow = 'auto';
          toc.style.zIndex = '5';
        }
      } else if (natTop - window.scrollY >= barGap() + 10) {
        unstick();
      }
    } else if (stuck) {
      unstick();
    }
    var cur = null;
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].getBoundingClientRect().top <= 90) cur = heads[i];
      else break;
    }
    links.forEach(function (a) {
      a.classList.toggle('active', !!cur && a.getAttribute('href') === '#' + cur.id);
    });
    fab.classList.toggle('at-top', window.scrollY < 160);
  }
  var queued = false;
  function tick() { queued = false; onScroll(); }
  window.addEventListener('scroll', function () {
    if (!queued) { queued = true; window.requestAnimationFrame(tick); }
  }, { passive: true });
  window.addEventListener('resize', function () {
    // 宽度变化后 absolute 位置、阈值媒体查询都变了：先解除 fixed，
    // 再按新布局重新测量；滚动位置仍越过顶部时 onScroll 会重新钉住
    unstick();
    measure();
    onScroll();
  });
  measure();
  onScroll();
})();
