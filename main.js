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
