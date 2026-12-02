/* 虚拟选课 · 排课台
 * 数据来自 /api/data（server.py 实时解析《在册课程全表.md》），失败时退回 data/courses.json 快照。
 */
(() => {
  'use strict';

  const DAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const CAT_COLORS = {
    B: '#6366f1', C2: '#0284c7', C1: '#0d9488',
    D2: '#d97706', D1: '#ea580c', G1: '#7c3aed', G2: '#db2777', A: '#64748b',
  };
  const FALLBACK_COLOR = '#64748b';
  const STORAGE_KEY = 'ecnu-course-planner-v1';
  const SEEN_KEY = 'ecnu-course-planner-seen-v1';
  const SLOT = 46;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    data: null,
    source: '',
    signature: '',
    selected: new Set(),
    week: 0,
    hideInactive: false,
    onlyFree: false,
    hideSelected: false,
    query: '',
    cats: new Set(),
    newIds: new Set(),
    onlyNew: false,
  };

  /* ---------------- utils ---------------- */
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
  }

  function rgba(hex, alpha) {
    let h = String(hex).replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }

  const colorOf = (course) => CAT_COLORS[course.cat] || FALLBACK_COLOR;
  const courseById = (id) => (state.data ? state.data.courses.find((c) => c.id === id) : null);

  function periodLabel(s) {
    return s.start === s.end ? String(s.start) : `${s.start}-${s.end}`;
  }

  function compactWeeks(weeks) {
    const list = Array.from(new Set(weeks)).sort((a, b) => a - b);
    if (!list.length) return '';
    if (list.length > 2 && list.every((v, i) => i === 0 || v - list[i - 1] === 2)) {
      return `${list[0]}-${list[list.length - 1]}(${list[0] % 2 ? '单' : '双'})`;
    }
    const parts = [];
    let i = 0;
    while (i < list.length) {
      let j = i;
      while (j + 1 < list.length && list[j + 1] === list[j] + 1) j += 1;
      parts.push(j > i ? `${list[i]}-${list[j]}` : String(list[i]));
      i = j + 1;
    }
    return parts.join(',');
  }

  function weekTextFor(weeks) {
    if (!weeks || !weeks.length) return '';
    const lo = weeks[0];
    const hi = weeks[weeks.length - 1];
    if (weeks.length > 2 && weeks.every((v, i) => i === 0 || v - weeks[i - 1] === 2)) {
      return `${lo}-${hi}(${lo % 2 ? '单' : '双'})`;
    }
    return weeks.length > 1 ? `${lo}-${hi}` : String(lo);
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        selected: Array.from(state.selected),
        week: state.week,
        hideInactive: state.hideInactive,
        onlyFree: state.onlyFree,
        hideSelected: state.hideSelected,
        cats: Array.from(state.cats),
      }));
    } catch (err) { /* 隐私模式忽略 */ }
  }

  function restorePrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw);
      if (Array.isArray(prefs.selected)) state.selected = new Set(prefs.selected);
      if (Number.isFinite(prefs.week)) state.week = prefs.week;
      state.hideInactive = !!prefs.hideInactive;
      state.onlyFree = !!prefs.onlyFree;
      state.hideSelected = !!prefs.hideSelected;
      if (Array.isArray(prefs.cats)) state.cats = new Set(prefs.cats);
    } catch (err) { /* 忽略损坏的本地存储 */ }
  }

  /* ---------------- data ---------------- */
  function loadSnapshotScript() {
    if (window.__COURSE_DATA__ && Array.isArray(window.__COURSE_DATA__.courses)) {
      return Promise.resolve(window.__COURSE_DATA__);
    }
    return new Promise((resolve) => {
      const el = document.createElement('script');
      el.src = `data/courses.js?t=${Date.now()}`;
      el.onload = () => resolve(
        window.__COURSE_DATA__ && Array.isArray(window.__COURSE_DATA__.courses) ? window.__COURSE_DATA__ : null,
      );
      el.onerror = () => resolve(null);
      document.head.appendChild(el);
    });
  }

  async function fetchData() {
    const bust = `?t=${Date.now()}`;
    try {
      const res = await fetch(`api/data${bust}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (!Array.isArray(data.courses)) throw new Error('数据格式异常');
      return { data, source: 'live' };
    } catch (liveErr) {
      try {
        const res = await fetch(`data/courses.json${bust}`, { cache: 'no-store' });
        if (!res.ok) throw liveErr;
        return { data: await res.json(), source: 'snapshot' };
      } catch (staticErr) {
        // file:// 直接打开或纯静态托管：按需加载 data/courses.js 快照（带时间戳，绕过缓存）
        const snapshot = await loadSnapshotScript();
        if (snapshot) return { data: snapshot, source: 'snapshot' };
        throw liveErr;
      }
    }
  }

  function signatureOf(data) {
    return [
      data.updatedAt,
      data.counts && data.counts.total,
      data.courses.map((c) => c.id).join('|'),
    ].join('::');
  }

  function loadSeen() {
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && Array.isArray(parsed.ids) ? new Set(parsed.ids) : null;
    } catch (err) { return null; }
  }

  function saveSeen(ids) {
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify({ ids, at: new Date().toISOString() }));
    } catch (err) { /* 忽略 */ }
  }

  function applyData(data, source) {
    const prevSeen = loadSeen();
    const ids = data.courses.map((c) => c.id);
    if (prevSeen) {
      state.newIds = new Set(ids.filter((id) => !prevSeen.has(id)));
    } else {
      state.newIds = new Set();
    }
    saveSeen(ids);

    state.data = data;
    state.source = source;
    state.signature = signatureOf(data);

    const alive = new Set(data.courses.map((c) => c.id));
    let dropped = 0;
    for (const id of Array.from(state.selected)) {
      if (!alive.has(id)) { state.selected.delete(id); dropped += 1; }
    }
    if (state.week > data.maxWeek) state.week = 0;
    const catIds = new Set(data.categories.map((c) => c.id));
    for (const cat of Array.from(state.cats)) if (!catIds.has(cat)) state.cats.delete(cat);
    if (!state.newIds.size) state.onlyNew = false;

    renderAll();
    savePrefs();
    if (dropped) toast(`有 ${dropped} 门课已不在最新全表中，已自动移出选择`);
    else if (state.newIds.size) {
      const names = data.courses.filter((c) => state.newIds.has(c.id)).slice(0, 3).map((c) => `《${c.name}》`).join('、');
      toast(`有 ${state.newIds.size} 门课程新上线：${names}${state.newIds.size > 3 ? ' 等' : ''}`);
    }
  }

  /* ---------------- stats ---------------- */
  function selectedCourses() {
    if (!state.data) return [];
    return state.data.courses.filter((c) => state.selected.has(c.id));
  }

  function creditsOf(courses) {
    return courses.reduce((sum, c) => sum + (Number(c.credits) || 0), 0);
  }

  function periodsInWeek(week) {
    let total = 0;
    for (const course of selectedCourses()) {
      for (const s of course.sessions) {
        if (week === 0 || s.weeks.includes(week)) total += s.end - s.start + 1;
      }
    }
    return total;
  }

  function peakPeriods() {
    const maxWeek = state.data ? state.data.maxWeek : 16;
    let peak = 0;
    for (let w = 1; w <= maxWeek; w += 1) peak = Math.max(peak, periodsInWeek(w));
    return peak;
  }

  function sessionOverlap(a, b, week) {
    if (a.day !== b.day || a.start > b.end || b.start > a.end) return false;
    if (!a.weeks.some((w) => b.weeks.includes(w))) return false;
    if (week && !(a.weeks.includes(week) && b.weeks.includes(week))) return false;
    return true;
  }

  function pairHit(a, b, week = state.week) {
    for (const s1 of a.sessions) {
      for (const s2 of b.sessions) {
        if (sessionOverlap(s1, s2, week)) return { s1, s2 };
      }
    }
    return null;
  }

  function conflictsOf(course, others) {
    const hits = [];
    for (const other of others) {
      if (other.id === course.id) continue;
      const hit = pairHit(course, other, state.week);
      if (hit) hits.push({ course: other, ...hit });
    }
    return hits;
  }

  function conflictPairs(courses = selectedCourses()) {
    const pairs = [];
    for (let i = 0; i < courses.length; i += 1) {
      for (let j = i + 1; j < courses.length; j += 1) {
        const hit = pairHit(courses[i], courses[j], state.week);
        if (hit) pairs.push({ a: courses[i], b: courses[j], ...hit });
      }
    }
    return pairs;
  }

  /* ---------------- course list ---------------- */
  function matchesQuery(course) {
    if (!state.query) return true;
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    const hay = [
      course.name, course.code, course.klass, course.teacher, course.catTitle,
      ...course.sessions.map((s) => `${DAY_NAMES[s.day - 1]}${s.weekLabel}第${periodLabel(s)}节${s.room}`),
      ...course.sessions.map((s) => s.room),
    ].join(' ').toLowerCase();
    return q.split(/\s+/).every((token) => hay.includes(token));
  }

  function visibleCourses() {
    if (!state.data) return [];
    const selected = selectedCourses();
    return state.data.courses.filter((course) => {
      if (state.onlyNew && !state.newIds.has(course.id)) return false;
      if (state.cats.size && !state.cats.has(course.cat)) return false;
      if (state.hideSelected && state.selected.has(course.id)) return false;
      if (state.onlyFree && !state.selected.has(course.id)) {
        if (conflictsOf(course, selected).length) return false;
      }
      return matchesQuery(course);
    });
  }

  function sessionLine(course) {
    if (!course.sessions.length) {
      return '<div class="sess"><span class="wk">—</span><span>时间待定</span></div>';
    }
    return course.sessions.map((s) => {
      const wk = !/^1-1[0-9]$/.test(s.weekLabel) ? `<span class="wk">${esc(s.weekLabel)}</span>` : '<span class="wk"></span>';
      const room = s.room ? `<span class="rm">${esc(s.room)}</span>` : '<span class="rm">教室待定</span>';
      return `<span class="sess">${wk}<span>${DAY_NAMES[s.day - 1]} ${periodLabel(s)}节</span>${room}</span>`;
    }).join('');
  }

  function renderList() {
    const list = $('#courseList');
    if (!state.data) { list.innerHTML = '<div class="empty">正在读取课程…</div>'; return; }
    const courses = visibleCourses();
    const selected = selectedCourses();

    if (!courses.length) {
      list.innerHTML = `<div class="empty">没有符合条件的课程<br><span style="font-size:12px;color:var(--muted-2)">试试清空搜索或筛选条件</span></div>`;
      return;
    }

    const groups = [];
    for (const cat of state.data.categories) {
      const items = courses.filter((c) => c.cat === cat.id);
      if (items.length) groups.push({ cat, items });
    }
    const known = new Set(state.data.categories.map((c) => c.id));
    const extra = courses.filter((c) => !known.has(c.cat));
    if (extra.length) groups.push({ cat: { id: 'X', title: '其他课程' }, items: extra });

    const html = groups.map(({ cat, items }) => {
      const head = `<div class="group-head"><b>${esc(cat.title)}</b>${items.length}</div>`;
      const cards = items.map((course) => {
        const isSelected = state.selected.has(course.id);
        const conflict = conflictsOf(course, selected).length > 0;
        const color = colorOf(course);
        const limit = course.limit ? `<span class="cap">限 ${course.limit} 人</span>` : '<span class="cap"></span>';
        const credits = course.credits ? `${course.credits} 学分` : '学分待定';
        const isNew = state.newIds.has(course.id);
        return `
          <button type="button" class="card${isSelected ? ' selected' : ''}${conflict ? ' has-conflict' : ''}${isNew ? ' is-new' : ''}"
                  style="--c:${color}" data-id="${esc(course.id)}" aria-pressed="${isSelected}">
            <span class="c-top">
              <span class="c-name">${esc(course.name)}${isNew ? '<span class="new-badge">新</span>' : ''}</span>
              <span class="c-credits">${esc(credits)}</span>
            </span>
            <span class="c-meta">
              <code>${esc(course.code)}</code>
              <span>${esc(course.klass)}</span>
              <span>·</span>
              <span>${esc(course.teacher)}</span>
            </span>
            <span class="c-sessions">${sessionLine(course)}</span>
            ${limit}
          </button>`;
      }).join('');
      return head + cards;
    }).join('');

    list.innerHTML = html;
  }

  /* ---------------- timetable ---------------- */
  function selectedBlocks() {
    const blocks = [];
    for (const course of selectedCourses()) {
      for (const s of course.sessions) blocks.push({ course, session: s });
    }
    return blocks;
  }

  function layoutBlocks(blocks) {
    const sorted = blocks.slice().sort((a, b) => (
      a.session.start - b.session.start || a.session.end - b.session.end
    ));
    const result = [];
    let cluster = [];
    let clusterEnd = -1;

    const flush = () => {
      if (!cluster.length) return;
      const laneEnds = [];
      for (const block of cluster) {
        let lane = laneEnds.findIndex((end) => end < block.session.start);
        if (lane === -1) { lane = laneEnds.length; laneEnds.push(0); }
        laneEnds[lane] = Math.max(laneEnds[lane], block.session.end);
        block.lane = lane;
      }
      for (const block of cluster) block.lanes = laneEnds.length;
      result.push(...cluster);
      cluster = [];
    };

    for (const block of sorted) {
      if (cluster.length && block.session.start > clusterEnd) { flush(); clusterEnd = -1; }
      cluster.push(block);
      clusterEnd = Math.max(clusterEnd, block.session.end);
    }
    flush();
    return result;
  }

  function renderTimetable() {
    const wrap = $('#ttWrap');
    const courses = selectedCourses();

    if (!state.data) { wrap.innerHTML = ''; return; }

    if (!courses.length) {
      wrap.innerHTML = `
        <div class="note-card" style="text-align:center;padding:44px 18px">
          <b style="font-size:15px">课表还是空的</b>
          <p style="margin-top:6px;font-size:12.5px;color:var(--muted)">
            在左侧列表点击课程即可加入；再点一次移除。选中后可切换「第 N 周」查看单双周与起止周。
          </p>
        </div>`;
      return;
    }

    const periods = state.data.maxPeriod || 13;
    const conflictIds = new Set();
    for (const pair of conflictPairs(courses)) {
      conflictIds.add(pair.a.id);
      conflictIds.add(pair.b.id);
    }

    const blocks = selectedBlocks();
    const active = (s) => state.week === 0 || s.weeks.includes(state.week);

    const tt = document.createElement('div');
    tt.className = 'tt';
    tt.style.setProperty('--slot', `${SLOT}px`);

    const corner = document.createElement('div');
    corner.className = 'tt-corner';
    tt.appendChild(corner);

    const head = document.createElement('div');
    head.className = 'tt-head';
    const dayCounts = new Array(7).fill(0);
    for (const block of blocks) {
      if (active(block.session)) dayCounts[block.session.day - 1] += block.session.end - block.session.start + 1;
    }
    for (let d = 0; d < 7; d += 1) {
      const cell = document.createElement('div');
      const count = dayCounts[d];
      cell.innerHTML = `${DAY_NAMES[d]}<small>${state.week ? `第${state.week}周` : ''}${count ? ` · ${count} 节` : ''}</small>`;
      head.appendChild(cell);
    }
    tt.appendChild(head);

    const times = document.createElement('div');
    times.className = 'tt-times';
    for (let p = 1; p <= periods; p += 1) {
      const cell = document.createElement('div');
      cell.className = 'tt-time';
      cell.innerHTML = `<span>${p}</span>`;
      times.appendChild(cell);
    }
    tt.appendChild(times);

    for (let d = 1; d <= 7; d += 1) {
      const col = document.createElement('div');
      col.className = 'daycol';
      col.style.height = `${periods * SLOT}px`;

      let dayBlocks = blocks.filter((b) => b.session.day === d);
      if (state.week !== 0 && state.hideInactive) dayBlocks = dayBlocks.filter((b) => active(b.session));

      for (const block of layoutBlocks(dayBlocks)) {
        const { course, session: s } = block;
        const isActive = active(s);
        const span = s.end - s.start + 1;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'blk';
        if (span === 1) btn.classList.add('compact');
        if (!isActive) btn.classList.add('inactive');
        if (conflictIds.has(course.id)) btn.classList.add('conflict');
        btn.dataset.id = course.id;
        const width = 100 / block.lanes;
        btn.style.left = `calc(${block.lane * width}% + 3px)`;
        btn.style.width = `calc(${width}% - 6px)`;
        btn.style.top = `${(s.start - 1) * SLOT + 2}px`;
        btn.style.height = `${span * SLOT - 4}px`;
        btn.style.setProperty('--c', colorOf(course));
        btn.style.setProperty('--c-soft', rgba(colorOf(course), 0.11));
        btn.title = `${course.name}（${course.code} · ${course.klass}）\n${course.teacher} · ${s.weekLabel}周 ${DAY_NAMES[d - 1]} 第${periodLabel(s)}节 ${s.room || '教室待定'}\n点击移除`;
        btn.innerHTML = `
          <span class="b-name">${esc(course.name)}</span>
          <span class="b-meta">${esc(s.room || '教室待定')} · ${periodLabel(s)}节</span>
          <span class="b-week">${esc(s.weekLabel)}周</span>`;
        col.appendChild(btn);
      }
      tt.appendChild(col);
    }

    wrap.innerHTML = '';
    wrap.appendChild(tt);
  }

  /* ---------------- summary / chips / legend ---------------- */
  function renderSummary() {
    const box = $('#summary');
    if (!state.data) { box.innerHTML = ''; return; }
    const courses = selectedCourses();
    const conflicts = conflictPairs(courses);
    const credits = creditsOf(courses);
    const weekPeriods = state.week === 0 ? peakPeriods() : periodsInWeek(state.week);
    const weekLabel = state.week === 0 ? '峰值节数' : '本周节数';

    const banner = (state.newIds.size && !state.onlyNew) ? `
      <div class="new-banner">
        <span>🆕 有 <b>${state.newIds.size}</b> 门课程在你看过之后新上线</span>
        <button type="button" data-act="show-new">只看新上线</button>
      </div>` : '';

    box.innerHTML = `
      ${banner}
      <div class="stat-row">
        <div class="stat"><b>${courses.length}</b><span>已选门次</span></div>
        <div class="stat"><b>${credits}</b><span>学分</span></div>
        <div class="stat"><b>${weekPeriods}</b><span>${weekLabel}</span></div>
        <div class="stat ${conflicts.length ? 'bad' : 'good'}"><b>${conflicts.length}</b><span>冲突</span></div>
      </div>
      <div class="conflict-pill ${conflicts.length ? 'bad' : 'ok'}">
        ${conflicts.length
          ? `⚠ ${state.week ? `第 ${state.week} 周内` : ''}存在 ${conflicts.length} 处时间重叠，详见课表下方`
          : `✓ ${state.week ? `第 ${state.week} 周内` : '当前选择'}没有时间冲突`}
      </div>`;
  }

  function renderChips() {
    const box = $('#catChips');
    if (!state.data) { box.innerHTML = ''; return; }
    const total = state.data.courses.length;
    const allPressed = state.cats.size === 0;
    const newChip = state.newIds.size
      ? `<button type="button" class="chip chip-new" data-cat="__new" aria-pressed="${state.onlyNew}">新上线<span class="n">${state.newIds.size}</span></button>`
      : '';
    const chips = [
      `<button type="button" class="chip" data-cat="*" aria-pressed="${allPressed}">全部<span class="n">${total}</span></button>`,
      newChip,
      ...state.data.categories.map((cat) => `
        <button type="button" class="chip" data-cat="${esc(cat.id)}"
                aria-pressed="${state.cats.has(cat.id)}"
                title="${esc(cat.title)}">${esc(shortCat(cat.title))}<span class="n">${cat.count}</span></button>`),
    ];
    box.innerHTML = chips.filter(Boolean).join('');
  }

  function shortCat(title) {
    return title
      .replace(/^本科生\s*·\s*/, '')
      .replace(/^研究生\s*·\s*/, '研 ')
      .replace(/（非师范，含强基 \/ 拔尖）/g, '（非师范）')
      .replace(/（师范）/g, '（师范）')
      .replace(/本专业/g, '')
      .replace(/外专业公共数学（高数 \/ 线代等）/g, '公共数学');
  }

  function renderLegend() {
    const box = $('#legend');
    if (!state.data) return;
    const cats = state.data.categories.filter((cat) => cat.id !== 'X');
    box.innerHTML = cats.map((cat) => (
      `<span><i style="background:${CAT_COLORS[cat.id] || FALLBACK_COLOR}"></i>${esc(shortCat(cat.title))}</span>`
    )).join('');
  }

  /* ---------------- conflicts / unscheduled / print ---------------- */
  function renderConflicts() {
    const box = $('#conflictBox');
    const pairs = conflictPairs(selectedCourses());
    if (!pairs.length) { box.innerHTML = ''; return; }
    const items = pairs.map((pair) => {
      const overlap = pair.s1.weeks.filter((w) => pair.s2.weeks.includes(w));
      return `<li><b>《${esc(pair.a.name)}》×《${esc(pair.b.name)}》</b>
        <span class="dim">${DAY_NAMES[pair.s1.day - 1]} 第${periodLabel(pair.s1)}节 与 第${periodLabel(pair.s2)}节
        · ${state.week ? `本周（第 ${state.week} 周）重叠` : `重叠 ${esc(compactWeeks(overlap))} 周`}</span></li>`;
    }).join('');
    box.innerHTML = `<div class="note-card warn"><h3>⚠ 时间冲突 ${pairs.length} 处</h3><ul>${items}</ul></div>`;
  }

  function renderUnscheduled() {
    const box = $('#unscheduledBox');
    const list = selectedCourses().filter((c) => !c.sessions.length);
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="note-card"><h3>⌛ 已选但时间待定</h3><ul>
      ${list.map((c) => `<li><b>${esc(c.name)}</b> <span class="dim">${esc(c.code)} · ${esc(c.klass)} · ${esc(c.teacher)}（${c.credits || '?'} 学分）</span></li>`).join('')}
    </ul></div>`;
  }

  function renderPrintList() {
    const box = $('#printList');
    const courses = selectedCourses();
    if (!courses.length) { box.innerHTML = ''; return; }
    const rows = courses.map((c) => {
      const when = c.sessions.length
        ? c.sessions.map((s) => `${s.weekLabel}周 ${DAY_NAMES[s.day - 1]} ${periodLabel(s)}节 ${s.room || ''}`).join('；')
        : '时间待定';
      return `<tr><td>${esc(c.name)}</td><td>${esc(c.code)}</td><td>${esc(c.klass)}</td>
        <td>${esc(c.teacher)}</td><td>${esc(when)}</td><td>${c.credits || ''}</td></tr>`;
    }).join('');
    box.innerHTML = `
      <h2>已选课程清单（共 ${courses.length} 门次 · ${creditsOf(courses)} 学分）</h2>
      <table>
        <thead><tr><th>课程</th><th>代码</th><th>班级</th><th>教师</th><th>时间地点</th><th>学分</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  /* ---------------- header / toolbar ---------------- */
  function renderHeader() {
    if (!state.data) return;
    const d = state.data;
    $('#semesterLine').textContent =
      `${d.semester} · ${d.department} · 共 ${d.counts.total} 门次 · 全表更新于 ${d.updatedAt || '未知'}`;
    const banner = $('#snapBanner');
    const snapText = $('#snapText');
    if (banner && snapText) {
      if (state.source === 'snapshot') {
        snapText.innerHTML = `现在显示的是<b>快照数据</b>（全表 ${esc(d.updatedAt || '未知')} · ${d.counts.total} 门），不是实时。`
          + ` 实时版：在 <code>course-planner</code> 目录运行 <code>python3 server.py 8801</code>，再访问 `
          + `<a href="http://127.0.0.1:8801/" target="_blank" rel="noreferrer">http://127.0.0.1:8801/</a>`;
        banner.hidden = false;
      } else {
        banner.hidden = true;
      }
    }
    const sync = $('#syncState');
    const text = $('#syncText');
    sync.classList.remove('live', 'snapshot', 'error');
    if (state.source === 'live') {
      sync.classList.add('live');
      text.textContent = '实时读取';
      sync.title = '每次刷新都会重新解析《在册课程全表.md》';
    } else {
      sync.classList.add('snapshot');
      text.textContent = '部署快照';
      sync.title = '当前数据来自打包时的快照 data/courses.js；全表更新后重新运行 pack_static.py 并上传即可（本地运行 server.py 可实时读取）';
    }
  }

  function renderToolbar() {
    if (!state.data) return;
    const select = $('#weekSelect');
    const maxWeek = state.data.maxWeek || 16;
    const options = ['<option value="0">全学期</option>'];
    for (let w = 1; w <= maxWeek; w += 1) {
      options.push(`<option value="${w}">第 ${w} 周</option>`);
    }
    select.innerHTML = options.join('');
    select.value = String(state.week);
    $('#weekPrev').disabled = state.week === 0;
    $('#weekNext').disabled = state.week === maxWeek;
  }

  function renderAll() {
    renderHeader();
    renderToolbar();
    renderSummary();
    renderChips();
    renderLegend();
    renderList();
    renderTimetable();
    renderConflicts();
    renderUnscheduled();
    renderPrintList();
  }

  /* ---------------- actions ---------------- */
  function toggleCourse(id) {
    const course = courseById(id);
    if (!course) return;
    if (state.selected.has(id)) {
      state.selected.delete(id);
      savePrefs();
      renderAll();
      toast(`已移除《${course.name}》`, { label: '撤销', fn: () => { state.selected.add(id); savePrefs(); renderAll(); } });
    } else {
      const existing = conflictsOf(course, selectedCourses());
      state.selected.add(id);
      savePrefs();
      renderAll();
      if (existing.length) {
        toast(`已加入《${course.name}》，与 ${existing.map((h) => `《${h.course.name}》`).join('、')} 时间冲突`);
      } else {
        toast(`已加入《${course.name}》`);
      }
      const blk = $$(`.blk[data-id="${CSS.escape(id)}"]`)[0];
      if (blk) { blk.classList.add('pulse'); setTimeout(() => blk.classList.remove('pulse'), 520); }
    }
  }

  function toast(message, action) {
    const wrap = $('#toastWrap');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(message)}</span>`;
    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = action.label;
      btn.addEventListener('click', () => { action.fn(); el.remove(); });
      el.appendChild(btn);
    }
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.firstElementChild.remove();
    setTimeout(() => el.remove(), 4600);
  }

  function highlight(id, on) {
    $$(`.blk[data-id="${CSS.escape(id)}"]`).forEach((el) => el.classList.toggle('hover', on));
  }

  async function refreshData({ silent = false } = {}) {
    try {
      const { data, source } = await fetchData();
      const nextSig = signatureOf(data);
      if (state.signature === nextSig) {
        if (!silent) toast(`已是最新（全表更新于 ${data.updatedAt || '未知'}）`);
        state.source = source;
        renderHeader();
        return;
      }
      const before = state.data ? state.data.courses.length : 0;
      applyData(data, source);
      const diff = data.courses.length - before;
      if (!silent) toast(`数据已更新：共 ${data.courses.length} 门次${diff ? `（${diff > 0 ? '+' : ''}${diff}）` : ''}`);
      else if (diff !== 0) toast(`检测到在册课程更新：共 ${data.courses.length} 门次`);
    } catch (err) {
      const sync = $('#syncState');
      sync.classList.remove('live', 'snapshot');
      sync.classList.add('error');
      $('#syncText').textContent = '读取失败';
      if (!state.data) {
        $('#semesterLine').textContent = '无法读取课程数据';
        $('#courseList').innerHTML = `
          <div class="empty">
            没有取到课程数据<br><br>
            <span style="font-size:12px;line-height:1.7">
              请在本目录运行 <code>python3 server.py</code><br>
              然后刷新页面
            </span>
          </div>`;
      }
      if (!silent) toast(`读取失败：${err.message}`);
    }
  }

  /* ---------------- events ---------------- */
  function bindEvents() {
    $('#summary').addEventListener('click', (event) => {
      if (event.target.closest('[data-act="show-new"]')) {
        state.onlyNew = true;
        renderAll();
        const list = $('#courseList');
        list.scrollTop = 0;
        toast(`已筛选出 ${state.newIds.size} 门新上线课程；再点「新上线」标签恢复`);
      }
    });

    $('#courseList').addEventListener('click', (event) => {
      const card = event.target.closest('.card');
      if (card) toggleCourse(card.dataset.id);
    });

    $('#courseList').addEventListener('mouseover', (event) => {
      const card = event.target.closest('.card');
      if (card) highlight(card.dataset.id, true);
    });
    $('#courseList').addEventListener('mouseout', (event) => {
      const card = event.target.closest('.card');
      if (card) highlight(card.dataset.id, false);
    });

    $('#ttWrap').addEventListener('click', (event) => {
      const blk = event.target.closest('.blk');
      if (blk) toggleCourse(blk.dataset.id);
    });

    const search = $('#search');
    let searchTimer = null;
    search.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.query = search.value;
        renderList();
      }, 120);
    });

    $('#catChips').addEventListener('click', (event) => {
      const chip = event.target.closest('.chip');
      if (!chip) return;
      const cat = chip.dataset.cat;
      if (cat === '__new') {
        state.onlyNew = !state.onlyNew;
        renderChips();
        renderList();
        return;
      }
      if (cat === '*') { state.cats.clear(); state.onlyNew = false; }
      else if (state.cats.has(cat)) state.cats.delete(cat);
      else state.cats.add(cat);
      savePrefs();
      renderChips();
      renderList();
    });

    $('#onlyFree').checked = state.onlyFree;
    $('#hideSelected').checked = state.hideSelected;
    $('#hideInactive').checked = state.hideInactive;

    $('#onlyFree').addEventListener('change', (e) => {
      state.onlyFree = e.target.checked; savePrefs(); renderList();
    });
    $('#hideSelected').addEventListener('change', (e) => {
      state.hideSelected = e.target.checked; savePrefs(); renderList();
    });
    $('#hideInactive').addEventListener('change', (e) => {
      state.hideInactive = e.target.checked; savePrefs(); renderTimetable(); renderSummary(); renderPrintList();
    });

    const select = $('#weekSelect');
    select.addEventListener('change', () => {
      state.week = Number(select.value) || 0;
      savePrefs();
      renderAll();
    });
    $('#weekPrev').addEventListener('click', () => {
      if (state.week > 0) state.week -= 1;
      savePrefs(); renderAll();
    });
    $('#weekNext').addEventListener('click', () => {
      if (state.week < (state.data ? state.data.maxWeek : 16)) state.week += 1;
      savePrefs(); renderAll();
    });

    $('#btnRefresh').addEventListener('click', () => refreshData());

    $('#snapClose')?.addEventListener('click', () => { $('#snapBanner').hidden = true; });

    $('#btnClear').addEventListener('click', () => {
      if (!state.selected.size) { toast('还没有选任何课程'); return; }
      const backup = new Set(state.selected);
      state.selected.clear();
      savePrefs();
      renderAll();
      toast(`已清空 ${backup.size} 门课`, { label: '撤销', fn: () => {
        state.selected = backup; savePrefs(); renderAll();
      } });
    });

    $('#btnPrint').addEventListener('click', () => {
      renderPrintList();
      window.print();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.source === 'live' && state.data) {
        refreshData({ silent: true });
      }
    });
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    restorePrefs();
    bindEvents();
    try {
      const { data, source } = await fetchData();
      applyData(data, source);
    } catch (err) {
      $('#semesterLine').textContent = '无法读取课程数据';
      $('#courseList').innerHTML = `
        <div class="empty">没有取到课程数据<br><br>
          <span style="font-size:12px;line-height:1.7">
            请在本目录运行 <code>python3 server.py</code> 后刷新页面
          </span>
        </div>`;
      const sync = $('#syncState');
      sync.classList.add('error');
      $('#syncText').textContent = '读取失败';
      return;
    }
    setInterval(() => {
      if (document.visibilityState === 'visible' && state.source === 'live') {
        refreshData({ silent: true });
      }
    }, 5 * 60 * 1000);
  }

  window.addEventListener('DOMContentLoaded', boot);
})();
