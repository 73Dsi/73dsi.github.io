# 笔记页格式约定（notes/）

适用：`homepage/notes/` 下全部笔记页。上新笔记时复制一个现有页面作模板
（中文笔记任选一页，英文笔记参考 `antss-algebraic-geometry-ii.html`），按下列条目调整。
所有样式都已在 `homepage/style.css` 里，新笔记只写结构、不写新样式。

## 1. 页面骨架

-  sticky 顶栏 `.top-bar`：返回链接 + 主题切换按钮，照抄模板。
-  `<h1 class="page-title">` 标题（中文页标题带 `data-lang="zh"/"en"` 双语 span）。
-  标题后固定一行免责声明：
  `<p class="disclaimer">笔记中如有错误，概由作者负责，与授课教师无关．</p>`
-  `.note-layout` 两栏：左 `nav.toc`（分节目录）+ 右 `main.container.note-body` 里的
  `article.note-entry`。宽屏（≥1240px）三栏 grid：目录停左 margin、正文居中；
  窄屏目录排正文上方。结构照抄，勿改 grid CSS。

## 2. 编号（最容易错，逐条核对）

-  **按节编号**：`节.序`，如 1.1、2.3；节与节之间重新从 1 开始。
-  节内**所有环境与 run-in 小节共用一个计数器**（与 amsart 编译一致）：
  Recall、Definition、Example、Lemma、Proposition、Corollary、Remark 和小节按出现顺序连号。
-  空标题小节（tex 里的空 `\subsection{}`）**占号不显示**，所以可见编号会跳号
  （如 §2 跳 2.5、§5 跳 5.8）；跳号是忠实编译结果，**不要"修好"它**。
-  每个编号块带 `id="eN"`（N 全文递增），供跳转；正文交叉引用写成
  `<a class="ref" href="#e5">Corollary 1.5</a>`，编号文字与目标块一致。
-  增删一个块后，该节后续编号顺延，并同步改所有 `class="ref"` 的文字和 href
  （页顶 `<!-- ========== 改这里 ... ========== -->` 注释里有提醒）。

## 3. 环境、小节与证明的标记

-  环境：`<div class="env def|thm|ex|rem" id="eN"><span class="env-name">1.1. Definition.</span> 正文…</div>`
  - `def`：名字**粗正体**（Definition、Recall）；
  - `thm` / `ex` / `rem`：名字**斜体**（Proposition、Theorem、Example、Remark）。
-  run-in 小节（标题与正文同段，amsart 风格）：
  `<p class="sub" id="eN"><span class="sub-head">3.2 What is "=0"?</span> 正文接在同一行…</p>`；
  若标题后紧跟列表，该段可独立成行。
-  证明：`<div class="proof"><span class="env-name">Proof.</span> 正文… <span class="qed">∎</span></div>`
  - 证明头文字必须等于 tex `\begin{proof}[…]` 的可选参数：`Proof.` / `Hint.` /
    `Sketch of Proof.`；**不要**写 `Proof (Hint).` 这类拼接头。
  - ∎ 永远落在**证明最后一行的右端**（`float: right` 实现）。以行间公式收尾的证明：
    页内脚本只有在公式与 ∎ 之间**没有文字**时才把 ∎ 移进公式块右端；
    公式后面还有文字（如 "(3) Induction."）时 ∎ 留在文字行右端。

## 4. 公式与标点

-  KaTeX auto-render：行内 `\(\)`，行间 `\[\]`。
-  长公式的手机适配已在 `style.css` 全局做好：`.katex-display` 内部横向滑动
  （`overflow-x: auto` + `width: max-content; min-width: 100%` 保证居中长公式左端可滑到），
  页面本身不会出横向滚动条；新笔记写公式不需要做任何额外处理。
-  引号用弯引号 `“ ”`（U+201C/U+201D）；网页上**禁止**出现 TeX 习惯的 `` ` `` 和 `''`，
  也禁止把直引号 `"` 放进正文或 `\text{}`（KaTeX 字体里会渲染成两个右引号）；
  跨行引用的配对按文档顺序开闭交替。
-  矩阵转置一律写 `^{\intercal}`（不用 `^{\mathrm{T}}`）；`\zzhi` 宏按此展开。
-  节标题 `.note-body h3` 为 1.3em；跳转锚点偏移由全局 `html { scroll-padding-top: 56px }` 提供，
  不要再给元素加 `scroll-margin-top`（会双重叠加）。

## 5. 图

-  交换图（tikz-cd 风格）：用 upmath.me 生成，`https://i.upmath.me/svg/` + URL 编码源码。
  本机 python3 缺证书，**用 curl 下载**：
  `curl -s -o dNN.svg "https://i.upmath.me/svg/<urlencoded>"`。
-  简单几何图（直线、圆、点、只带箭头和标签的交换图）：**upmath.me 的 `/svg/` 接口不支持 tikzpicture**，
  用 `/svgb/` 接口（或用户直接给的 `i.upmath.me/svgb/<token>` 链接）：
  `curl -s -o dNN.svg "https://i.upmath.me/svgb/<token>"`。
  本地 `latex → dvisvgm` 管线也不通（pgf 在 DVI 下输出 PostScript special，dvisvgm 只认 DVI；
  pdftex 出的 PDF 本机没有 pdf→svg 转换器），不要走这条路。
-  手写 SVG 只作兜底（接口都不可用时），且必须反色安全：空心圆用"断口 + 轮廓圆"
  （不要白色填充，暗色 invert 后会变实心）；线条、点、文字一律纯黑，
  暗色由 CSS `filter: invert(1)` 统一处理，不要画暗色版。
-  存到 `notes/dia/<slug>/dNN.svg`；页面引用
  `<img class="dia-img" src="dia/<slug>/dNN.svg" alt="…" />`。
-  每张图的来源登记进同目录 `SOURCES.tex`：upmath 图记 TikZ 源码，手写图记几何描述。
-  **不要手写 inline SVG**（历史教训：丑、暗色模式坏、公式对不齐）。

## 6. 视觉约定

-  全直角：按钮、课程卡片、徽标 `border-radius: 0`。
-  笔记末尾引文：`blockquote.mumford`，正文左对齐，落款 `p.src` 靠右。
-  日/夜主题、移动端：只用现有 CSS 变量和断点，不新增固定像素布局。

## 7. 上新笔记核对清单

1.  复制模板页，改标题、TOC 条目、各 `id`、图目录名；
2.  按 §2 核对编号：按节连号、共用计数器、空标题占号跳号；
3.  全文搜 `` ` `` 和 `''`，换成弯引号；
4.  图走 upmath.me，登记 `SOURCES.tex`；
5.  浏览器验证：∎ 位置（文字结尾行右端 / 公式结尾行右端）、`class="ref"` 跳转、
    TOC 跳转、暗色模式、窄屏目录；
6.  style.css / main.js 由页内时间戳加载器注入（`style.css?t=<Date.now()>`，
    带 `<noscript>` 兜底链接），**每次加载都回源取最新，不需要手动维护版本号**；
    改完 CSS/JS 上传后，用户下次刷新即生效；交付前关掉浏览器里多余的测试页。

## 8. 多页笔记（基础物理 I（H））

课程笔记按"目录页 + 一章一页"组织，基础物理 I（H）是第一个例子：

-  目录页 `notes/general-physics.html`：三部分（经典力学 / 狭义相对论 / 热学）各一个
  `h3#p1..p3`，下面是该部分章节的 `<ul>` 链接列表；左侧 TOC 只列三部分。
-  章节页放 `notes/general-physics-i/<部分缩写>-<章号>.html`（mech / rel / thermo），
  版式同普通笔记页：top-bar 返回链接指向 `../general-physics.html`（返回目录），
  左侧 TOC 列本章各节，正文按 §2 的按节编号规则写。
-  新增一章：在 `general-physics-i/` 复制一个章节页改标题与 TOC，再在目录页对应部分加一个 `<li>`。
-  课程卡片（notes.html）的"笔记"链接指向目录页，不指向单章。
-  现有 `general-physics-i/mech-01.html` 是框架演示页（狭义相对论、热学的演示章已删），
  上传真实笔记后整体替换其正文。
-  章节页底部 `<nav class="chap-nav">`（样式在 style.css：flex、两端对齐、
  上边框分隔）放上一章 / 下一章链接：左 `← 上一章：<章名>`，右 `<章名> → 下一章`；
  首章不放 prev、末章不放 next。顺序按目录顺序（经典力学 → 狭义相对论 → 热学）连成一线。
  **增删章节时两侧页面的链接必须同步改**，页内"改这里"注释有提醒。

## 9. 中文笔记环境映射（基础物理，对照课程 tex 模板）

-  tex 环境 → 中文名：`js` 假设、`dy` 定义、`dydl` 定义-定理、`dl` 定理、`yl` 引理、
  `tl` **推论**（注意不是定理）、`sk` 思考、`mt` 命题、`lt` 例题、`zj` 注记、`lz` 例；
  证明头：中文页用 `证明.`（tex 里 proof 可选参数默认即"证明."），英文页（AG）仍用 `Proof.`。
-  网页环境头格式：`名字编号（附注）.`，**不加方括号**、名字与编号之间不留空格，整头加粗，
  如 `假设0.1（Newton 运动定律）.`、`定义0.2.`；
  节号跟 tex 的 section 计数器走，假设章没有 \section 时按第 0 节计（0.1、0.2…连号）。
-  CSS 类归属：定义类（定义/假设/定义-定理）→ `env def`；定理类（定理/引理/推论/命题/例题/例）
  → `env thm`；注记/思考 → `env rem`。中文页环境名不斜体（style.css 已处理 italic 覆盖）。
-  `\emph{…}` 在中文页渲染为加粗 + 青绿色（`html.lang-zh .note-body em`，暗色模式用亮一档的青），
  对应模板里 `\renewcommand{\emph}` 的 emphcolor 加粗效果；不要再用 `<em>` 的默认斜体。
-  目录（TOC）**只列 `\section`**（章内分节）。没有 `\section` 的章节页不显示目录：
  删掉 `<nav class="toc">`，并给 `.note-layout` 加 `no-toc` 类（style.css 已加规则，
  宽屏下正文回到正中列）。**不要**把环境列表塞进目录充当分节。
-  假设里的定律列表用 `<ol class="laws">`：标签自动生成 `N1` / `N2` / `N3`（无点，
  CSS 计数器，见 style.css）。
-  笔记页（路径含 `/notes/`）显示层自动把空心句号 `。` 替换为实心句号 `．`
  （对应课程 tex 的 `fullwidth-stop` 映射）。**注意这是 main.js 里的加载时替换，
  不是 CSS**——CSS 没有字形替换机制；源文件文字保持 `。` 不动，跳过 `.katex`、
  `code`、`pre` 等节点。
-  图：一律走 upmath.me 接口，**不要自己画**。`/svg/` 接口**支持 tikzpicture**（含
  `angles`/`quotes`/`calc` 等库，`\usetikzlibrary` 可直接写在源里）：把 tikz 源码全文
  URL-encode 后 `GET https://i.upmath.me/svg/<encoded>` 即得 SVG（python3 缺证书，用 curl）。
  彩色图（蓝/红/灰线条）暗色模式用 `img.dia-color`（invert+hue-rotate 保色相）；
  纯黑线稿用 `img.dia-img`（纯 invert）。源 tex 与渲染记录放 `dia/SOURCES.tex`。
-  数学里的裸 `<` 一律写 `&lt;`（HTML 解析器会把 `<E<0` 当标签吞掉）；
  `>` 无此问题。一个公式块里不能有两个 `\tag`（KaTeX 报 Multiple \tag），拆成多个公式块。
-  带 tag 的公式块外面包 `<div class="eqw" id="eq-xxx">`，正文引用写成
  `<a class="eqref" href="#eq-xxx">\((\text{★})\)</a>`（跨章用 `mech-0X.html#eq-xxx`）；
  tag 用 `\tag{\text{★}}`、`\tag{\text{†}}`、`\tag{*}`、`\tag{1}`，符号必须和正文引用一致
  （别混 U+2605 ★ 和 U+22C6 ⋆）。:target 有淡青高亮。
- tex 里公式环境外的间距命令（`\quad`、`\qquad`、`\,`、`\;`、`\:`、`\!`）**不能**原样留在
  正文里（KaTeX 不处理，会显示成字面字符）：要么移进公式定界符内，要么换成空格实体
  （`&#8194;` en space / `&#8195;` em space）。

## 补充规则（2026-12 追加）

- 行内数学里的 `\lim`/`\limsup`/`\liminf` 一律前置 `\displaystyle`（如 `\(\displaystyle \lim_{n\to\infty}a_n\)`）；行间 display 不加。
- 小节标题要带编号：`<h4>K.J 标题</h4>`（K 为节号、J 为节内小节序号，如 4.1 Stolz定理）。
- 公式箭头记号 `\tgq`/`\thl` 转行内数学时括号在箭头外面：`\((\Rightarrow)\)`、`\((\Leftarrow)\)`。
- 一切 tikz/tikzcd 插图一律走 upmath 接口（`https://i.upmath.me/svg/` + 全量 URL 编码），不手写 SVG。
  服务器无中文字体：先把每个汉字替换成两个等宽 `o` 发过去排版，渲染后删掉 `o` 的 `<use>`，
  再按占位符位置注入真汉字 `<text>`（字号由数字字形高度 /0.70 估算）；箭头上的中文标签同法注入。
  产物存 `<章目录>/dia/<章>-fN.svg`，同名 `.tex` 留源；页面里 `<figure><img class="dia-img" src="dia/…">`。
- 上述全部规则（displaystyle、小节编号、箭头括号、插图走接口）同样适用于后续册子（级数、积分等）的笔记页。
- ∎ 的落位由页底脚本统一处理：证明以行间公式结尾时 ∎ 移入该公式块右端；否则 ∎ 作为证明的直接子元素独占一行右对齐（`.proof > .qed`，CSS 在 style.css）。新页照抄页底脚本块。
- 桌面宽度（约 1440px，正文栏 680px）下超宽的行间公式必须断行：包进 `\begin{aligned}…\end{aligned}`，在顶层关系符（=、≤、≥、⇒、\quad、逗号、集合条件从句）处用 `\\` 分行，需要时用 `&` 对齐关系符；内容与宏一字不改。改完用 1440px iframe 扫描 `.katex` 宽 ≤ `.katex-display` clientWidth 验证。

## 人名书写规范（2026-12 追加）

- 中文人名写成汉字，其他人名采用通用的拉丁字母拼写．日本、韩国等本来就有
  汉字形式的人名保留汉字．原语言中的扩充拉丁字母（如 ß、þ、ð、ł）和字母上
  的变音符号（é、è、ö）应当保留．俄文等人名使用通用的拉丁字母转写．
  例如：陈类、Lie 代数、中山引理、Gauß 绝妙定理、Calabi–丘流形、Euclid 几何、
  Poincaré 群、Tikhonov 定理、Łoś 定理．
- 西文中人名加了后缀的，翻译时去掉后缀，还原为人名本身．
  例如：Abel 群、Abel 化、Descartes 积、Riemann 几何．
- 外文的国名和地名仍采用通用的中文译名．
- 连接两个人名用连接号 “–”（tex 里 `--`），例如陈–Weil 理论、
  Eilenberg–MacLane 空间；一个人名或一个词内部的连字用连字符 “-”（tex 里 `-`），
  例如 Levi-Civita 联络．连接号与人名之间不加空格．
- 人名缩写一律补全：不写 “C-R” 之类，写 Cauchy–Riemann．

## 术语连字符规范（2026-12 追加）

- 在术语中，常用连字符连接术语的两个部分，例如 "R-模"．英文术语使用连字符时，
  对应的中文术语并不总是需要连字符．按以下规则确定：
  1. 术语的后一部分是一个完整的术语，前一部分是它的补充时，加连字符．
     例如 R-模、n-范畴、σ-有限．站内如 \(\mathbb{F}\)-线性空间、\(k\)-模、
     \(p\)-范数、\(z\)-平面、\(p\)-挠模均照此保留连字符．
  2. 两部分是同位语关系时，即使满足上一条，也不加连字符．例如 ζ 函数．
  3. 其他情况不加连字符．例如 n 维空间、p 进数："维空间""进数" 都不是完整的术语．
     站内据此去掉连字符：p-进数域→p进数域、p-进度量→p进度量、
     \((i,j)\)-号元素→\((i,j)\)号元素、定义-定理→定义定理（同位复合的环境名）．

## 照录原则（2026-12 追加）

- 用户贴来的 tex 是唯一权威：正文、证明逐句照录，不压缩、不改写、不省略
  任何句子或推导步骤。
- 只允许版式层面的调整（过宽公式拆 aligned 换行、中文与公式间补空格、
  人名/术语连字符规范），且不得增删任何一个字或一个数学符号。
- 环境编号按节内共享计数器连续编号；同位语环境名（如 定义定理）不写连字符。

## 全站体检与兜底（2026-12 追加）

- 新增/修改页面后跑一遍体检：`python3 tools/sync-chrome.py --check`（顶栏与 main.js 加载器一致）；
  结构自检要点：`.note-layout` 必须有闭合 `</div>` 且 footer 在其外（漏闭合会把 footer 吸进右列）；
  站内链接与 `#锚点` 全部可解析；`data-base` 与页面深度匹配（根页 `''`、一级 `../`、二级 `../../`）。
- 渲染自检要点：0 个 `.katex-error`、可见 DOM 无残留 `\( \)`/`\[ \]` 定界符、无控制台错误；
  1440px 下 `.katex` 不超 `.katex-display`；390px 下整页无横向滚动。
- 窄屏超宽公式的兜底（已在全站 style.css）：行间公式由 `.katex-display { overflow-x: auto }`
  块内滑动；行内公式比行宽还宽时由 `.note-body p/.env/.proof { overflow-x: auto }` 块内滑动，
  二者都不把页面撑出横向滚动条。新页不需要为此加特殊标记。
