# 虚拟选课 · 排课台

把 `ecnu_course_watch/在册课程全表.md` 变成可以点选、能看冲突的周课表。

- 数据源：`../ecnu_course_watch/在册课程全表.md`（watch.py 每轮覆盖重写，本站在每次刷新时重新解析，无需重启）
- 技术：纯静态 HTML/CSS/JS + 一个 100 行的本地 Python 服务；无依赖、无构建、不联网
- 跟随系统：单双周、起止周、多段上课、教室待定、跨周冲突判断

## 打开方式

推荐（实时数据）：

```bash
cd course-planner
python3 server.py            # 默认 http://127.0.0.1:8765
python3 server.py 8801       # 换端口
```

也可以双击 `启动.command`（macOS，自动挑空端口并打开浏览器）。

页面右上角显示 **实时读取** 时，点「刷新数据」即可拿到最新全表；停留在页面时每 5 分钟自动静默同步一次，切回标签页也会同步。

不启动服务也能看（静态快照）：

- 直接双击 `index.html` 可离线查看（页面会按需加载 `data/courses.js`），但数据停在快照时间；
- 用任意静态服务器打开时会读取 `data/courses.json`；
- 全表更新后重跑 `python3 build_data.py` 刷新快照。

## 怎么用

| 操作 | 效果 |
| --- | --- |
| 点击左侧课程 | 加入 / 移出课表（再点一次移除，可撤销） |
| 搜索框 | 课程名、代码、班级、教师、教室、时段都能搜 |
| 类别标签 | 按通识 / 基础课 / 选修课 / 公共数学等筛选，可多选 |
| 只看不冲突 | 隐藏与当前已选课程时间重叠的课，方便挑备选 |
| 周次下拉 / ‹ › | 全学期或第 1–17 周；单双周课程会自动淡出或隐藏 |
| 隐藏非本周 | 只看选中周次真的有课的时段 |
| 课表格子 | 显示课程名、教室、节次、周次；红色描边表示冲突，点格子可移除 |
| 打印 / 导出 PDF | 隐藏侧栏，只打印课表 + 已选清单（A4 横向） |
| 新上线 | 全表新增课程会标「新」，并在顶部提示，可一键只看新上线 |

选择会存在浏览器 localStorage，刷新或重开都还在；若某门课从全表消失，会自动从选择里移除并提示。

## 文件结构

```
course-planner/
├── index.html          页面骨架
├── app.js              选课、冲突判断、周历渲染、本地存储
├── styles.css          样式与打印样式
├── server.py           静态服务 + /api/data（实时解析全表）
├── course_data.py      Markdown → 结构化课表（周次/单双周/节次/教室）
├── build_data.py       生成 data/courses.json 与 data/courses.js 快照
├── pack_static.py      打包纯静态版到 dist/（供上传）
├── data/               快照（离线兜底）
├── dist/               生成物：可上传的 4 个文件
├── dist.zip            生成物：dist/ 压缩包
└── 启动.command        一键启动并打开浏览器
```

## 数据约定

解析器认得全表现有写法：

- 周次：`1-16`、`1-15(单)`、`2-16(双)`、`1-11`，也兼容 `1~16`、`第1-16周`、`1,3,5-9周`；
- 时段：`一1-2节` / `星期一 3~4节`，节次 1–13；
- 多段用 `；` 分隔，每段可带自己的教室；`教室：A/B` 这种共享教室写法会保留为 `A / B`；
- `—`（未排课）会进入「时间待定」提示，不占课表格子。

全表新增「研究生 · 专业课 / 公共选修课」等新分节时也能自动识别；未知分节会归到「其他课程」。

## 上传到网上

### 方式一：纯静态托管（最小集，推荐）

只需 4 个文件、约 100 KB：

```
index.html
app.js
styles.css
data/courses.js
```

可以直接上传 `dist/` 里的内容，或用现成的 `dist.zip`（约 20 KB）。GitHub Pages / Vercel / Netlify / 对象存储 / 任意静态服务器都行，放在子目录也能用（路径全是相对路径）。

重新生成：

```bash
python3 pack_static.py     # 读最新的《在册课程全表.md》，重建 dist/
```

注意：静态版的课程数据是打包那一刻的快照（页面右上角显示「部署快照」）。全表更新后重新跑一次 `pack_static.py`，**只上传 `data/courses.js` 这一个文件**即可更新数据，前端不用重传。

### 方式二：带 Python 的服务器（保持实时）

想保留「点刷新就读取最新全表」的能力，就把这些传上去：

```
server.py
course_data.py
index.html
app.js
styles.css
data/courses.js        # 可选，作为兜底
```

再让 `COURSE_MD` 指向服务器上的《在册课程全表.md》，监听所有网卡：

```bash
HOST=0.0.0.0 PORT=8080 COURSE_MD=/data/在册课程全表.md python3 server.py
```

平台若用环境变量分配端口（Render、Fly、Railway 等），直接 `python3 server.py` 即可读取 `PORT`。

### 方式三：静态托管 + 定时重打包

页面留在静态托管，补一个定时任务（cron / GitHub Actions）执行 `python3 build_data.py` 或 `python3 pack_static.py`，把新的 `data/courses.js` 提交/上传，就能在不用服务器的前提下近实时更新。

`dist/`、`dist.zip` 都是生成物，改动请改源文件后重新打包。
