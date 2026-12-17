#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""同步页面共享块（顶栏/主题初始化/KaTeX/样式与 main.js 加载器/页底 ∎ 脚本）。

页面为纯静态、无构建；这些块逐页重复，手写副本容易漂（例：太阳图标 cy 写错只坏一页、
新旧两套图标混存）。本工具以单一模板为准：
  python3 tools/sync-chrome.py --check   只报告与模板不一致的页面
  python3 tools/sync-chrome.py --apply   用模板重写所有页面的共享块
模板来源：∎ 脚本/KaTeX/主题初始化取自现有页（aa2-04 与 works.html）；顶栏图标统一为
圆心 cy=12、moon viewBox 0 0 24 24 的版本。块是否必需按页面内容判定：
含 \\( 或 \\[ 才要求 KaTeX 块；含 class="proof" 才要求 ∎ 脚本；跳转存根页跳过。
新增页面：复制任意现有页为底稿后跑 --apply 即可校正共享块。
"""
import io, re, sys, os, glob

ROOTS = ('index.html', 'notes.html', 'works.html')
AA2 = 'notes/advanced-algebra-ii/aa2-04.html'
WORKS = 'works.html'
MOON = '<svg class="icon-moon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
SUN = '<svg class="icon-sun" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l-1.41-1.41M19.07 4.93l1.41-1.41"/></svg>'

RX = {
    'style-loader': re.compile(r'<script data-base="[^"]*">\n  \(function \(\) \{\n    var l = document\.createElement.*?</script>', re.S),
    'noscript-css': re.compile(r'<noscript><link rel="stylesheet" href="[^"]*"></noscript>'),
    'theme-init': re.compile(r'<script>\n/\* [^*]*\*/\n\(function \(\) \{.*?\n\}\)\(\);\n</script>', re.S),
    'katex': re.compile(r'<!--[^>]*KaTeX[^>]*--[\s\S]*?renderMathInElement[\s\S]*?</script>', re.S),
    'top-bar': re.compile(r'<div class="top-bar[^"]*">.*?</div>\n</div>\n\n(?=<header class="site-header">)', re.S),
    'main-loader': re.compile(r'<script data-base="[^"]*">\n  \(function \(\) \{\n    var s = document\.createElement\(.script.\);.*?</script>', re.S),
    'qed-script': re.compile(r'<!-- 证明收尾公式时把 ∎ 移进公式块右端.*?</script>', re.S),
}

def page_class(path):
    if path in ROOTS:
        return 'root'
    return 'd1' if path.count('/') == 1 else 'd2'

def base_of(path):
    return {'root': '', 'd1': '../', 'd2': '../../'}[page_class(path)]

COURSE_NAMES = {
    'complex-analysis': '复分析',
    'analysis-iii': '数学分析 III（H）',
    'analysis-i': '数学分析 I',
    'advanced-algebra-i': '高等代数 I',
    'advanced-algebra-ii': '高等代数 II',
    'general-physics-i': '大学物理 I',
}

def back_label(path):
    """返回栏文案按去向命名：根页子页→主页；课程目录页→笔记目录；章页→本课程。"""
    c = page_class(path)
    if c == 'root':
        return ('<span data-lang="zh">返回主页</span>\n'
                '          <span data-lang="en">Back home</span>')
    if c == 'd1':
        return '<span data-lang="zh">返回笔记目录</span>'
    name = COURSE_NAMES.get(os.path.basename(os.path.dirname(path)))
    return f'<span data-lang="zh">返回《{name}》</span>' if name else '<span data-lang="zh">返回笔记目录</span>'

def back_of(path):
    c = page_class(path)
    if c == 'root':
        return '' if path == 'index.html' else 'index.html'
    if c == 'd1':
        return '../notes.html'
    return '../' + os.path.basename(os.path.dirname(path)) + '.html'

def top_bar(path, src=''):
    back = back_of(path)
    lang = ('          <button id="lang-toggle" type="button" aria-label="Switch language / 切换语言">\n'
            '            <span data-lang="zh">EN</span><span data-lang="en">中文</span>\n'
            '          </button>\n') if page_class(path) == 'root' else ''
    if back and '<html lang="en">' in src and 'lang-toggle' not in src:
        bl = ('        <a class="back-link" href="%s">←\n          <span>Back to notes index</span>\n        </a>\n' % back)
    elif back:
        bl = ('        <a class="back-link" href="%s">←\n          %s\n        </a>\n' % (back, back_label(path))) if back_label(path) else ''
    else:
        bl = ''
    cls = 'top-bar top-bar-bare' if path == 'index.html' else 'top-bar'
    return ('<div class="%s">\n  <div class="container top-bar-inner">\n' % cls
            + bl + '        <div class="controls">\n' + lang +
            '          <button id="theme-toggle" type="button" aria-label="Switch theme / 切换主题">\n'
            + '            ' + MOON + '\n            ' + SUN + '\n'
            + '          </button>\n        </div>\n  </div>\n</div>\n\n')

def katex_canon(page_src):
    """KaTeX 块模板：注释统一中文全称；定界符按页面是否用到行间公式取舍；
    页面原有渲染后 hash 跳转片段（文章锚点需要）予以保留。"""
    bs = '\\\\'  # 文件中为两个反斜杠（JS 字符串转义）
    body = page_src.split('</head>')[-1]
    disp = ('\\[' in body) or ('\\(' in body and '\\[' in body)
    L = "left: '" + bs + "('"
    R = "right: '" + bs + ")'"
    if disp:
        delim = ("{delimiters: [{" + L + ", " + R + ", display: false}, "
                 "{left: '" + bs + "[', right: '" + bs + "]', display: true}]}")
    else:
        delim = "{delimiters: [{" + L + ", " + R + ", display: false}]}"
    line = '  onload="renderMathInElement(document.body, ' + delim + ');"></script>'
    if 'location.hash' in page_src:
        line = line.replace('});"></script>',
                            '}); if (location.hash) { var el = document.querySelector(location.hash); if (el) el.scrollIntoView(); }"></script>')
    return ('<!-- 数学公式支持（KaTeX）：行内 \\( \\) 与行间 \\[ \\] -->\n'
            '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">\n'
            '<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"></script>\n'
            '<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"\n'
            + line)


def canon_blocks(path, srcs, page_src):
    """返回 {name: canonical string}；缺失来源时报错。"""
    base = base_of(path)
    d = {}
    d['style-loader'] = '''<script data-base="%s">
  (function () {
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = (document.currentScript.getAttribute('data-base') || '') + 'style.css?t=' + Date.now();
    document.head.appendChild(l);
  })();
</script>''' % base
    d['noscript-css'] = '<noscript><link rel="stylesheet" href="%sstyle.css"></noscript>' % base
    d['top-bar'] = top_bar(path, page_src)
    d['main-loader'] = '''<script data-base="%s">
  (function () {
    var s = document.createElement('script');
    s.src = (document.currentScript.getAttribute('data-base') || '') + 'main.js?t=' + Date.now();
    document.body.appendChild(s);
  })();
</script>''' % base
    d['katex'] = katex_canon(page_src)
    d['qed-script'] = srcs[AA2]['qed-script']
    d['theme-init'] = srcs[WORKS]['theme-init'] if page_class(path) == 'root' else srcs[AA2]['theme-init']
    return d

def extract(src):
    out = {}
    for name in ('theme-init', 'katex', 'qed-script'):
        m = RX[name].search(src)
        out[name] = m.group(0) if m else None
    return out

def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else '--check'
    pages = sorted(set(glob.glob('notes/**/*.html', recursive=True)) | set(ROOTS))
    srcs = {}
    for probe in ('notes/advanced-algebra-ii/aa2-04.html', 'works.html'):
        srcs[probe] = extract(io.open(probe, encoding='utf-8').read())
    if not all(srcs[AA2].values()):
        print('template extraction failed'); return 1
    bad = []
    for p in pages:
        s = io.open(p, encoding='utf-8').read()
        if 'http-equiv="refresh"' in s:
            continue  # 跳转存根
        probs = []
        canon = canon_blocks(p, srcs, s)
        for name, rx in RX.items():
            need = True
            if name == 'katex':
                need = ('\\(' in s) or ('\\[' in s)
            if name == 'qed-script':
                need = 'class="proof"' in s
            ms = list(rx.finditer(s))
            if not need:
                continue
            if len(ms) != 1:
                probs.append('%s:found=%d' % (name, len(ms)))
            elif mode == '--check' and ms[0].group(0) != canon[name]:
                probs.append('%s:drift' % name)
        if probs:
            bad.append((p, probs))
    for p, probs in bad:
        print(p, '->', '; '.join(probs))
    if mode == '--apply':
        for p in pages:
            if 'http-equiv="refresh"' in io.open(p, encoding='utf-8').read():
                continue
            s = io.open(p, encoding='utf-8').read()
            canon = canon_blocks(p, srcs, s)
            changed = False
            for name, rx in RX.items():
                need = True
                if name == 'katex':
                    need = ('\\(' in s) or ('\\[' in s)
                if name == 'qed-script':
                    need = 'class="proof"' in s
                if not need:
                    continue
                new_s, n = rx.subn(lambda m, c=canon[name]: c, s, count=1)
                if n:
                    changed = changed or (new_s != s)
                    s = new_s
                elif n == 0:
                    anchor = {'style-loader': '</head>', 'noscript-css': '</head>', 'theme-init': '</head>',
                              'katex': '</head>', 'top-bar': '<body>\n', 'main-loader': '</body>',
                              'qed-script': '</body>'}[name]
                    if name == 'top-bar':
                        s = s.replace(anchor, anchor + canon[name], 1)
                    else:
                        s = s.replace(anchor, canon[name] + '\n' + anchor, 1)
                    changed = True
            if changed:
                io.open(p, 'w', encoding='utf-8').write(s)
                print('applied', p)
        print('apply done')
        return 0
    if False:
        for p, _ in bad:
            s = io.open(p, encoding='utf-8').read()
            canon = canon_blocks(p, srcs, s)
            for name, rx in RX.items():
                s = rx.sub(lambda m, c=canon[name]: c, s, count=1)
            io.open(p, 'w', encoding='utf-8').write(s)
            print('applied', p)
    print('pages with problems:', len(bad))
    return 0

if __name__ == '__main__':
    sys.exit(main())
