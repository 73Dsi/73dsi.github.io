#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把《在册课程全表.md》解析成结构化课表数据。

- 全表由 ecnu_course_watch/watch.py 每轮自动重写，格式稳定（标题 + 分节表格）。
- 本模块只读取该 Markdown，并可选地用 watch 的 state.json 补充容量字段。
- server.py 通过 build() 实时调用；build_data.py 用它生成 data/courses.json 快照。
"""
from __future__ import annotations

import json
import os
import re
import unicodedata
from datetime import datetime

BASE = os.path.dirname(os.path.abspath(__file__))
WORKSPACE = os.path.dirname(BASE)
WATCH_DIR = os.path.join(WORKSPACE, "ecnu_course_watch")
MD_PATH = os.environ.get("COURSE_MD") or os.path.join(WATCH_DIR, "在册课程全表.md")
STATE_PATH = os.environ.get("COURSE_STATE") or os.path.join(WATCH_DIR, "state.json")

CAT_TITLE = {
    "B": "本科生 · 通识教育课程",
    "C2": "本科生 · 本专业基础课（非师范，含强基 / 拔尖）",
    "C1": "本科生 · 本专业基础课（师范）",
    "D2": "本科生 · 本专业选修课（非师范，含强基 / 拔尖）",
    "D1": "本科生 · 本专业选修课（师范）",
    "G1": "研究生 · 专业课",
    "G2": "研究生 · 公共 / 选修课",
    "A": "外专业公共数学（高数 / 线代等）",
}
CAT_ORDER = ["B", "C2", "C1", "D2", "D1", "G1", "G2", "A"]

WD = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7}
WD_NAME = {1: "周一", 2: "周二", 3: "周三", 4: "周四", 5: "周五", 6: "周六", 7: "周日"}

SEG_RE = re.compile(
    r"^(?:第)?(?P<weeks>[0-9,\-~()（）单双]{1,40})周\s*"
    r"(?:星期)?\s*(?P<wd>[一二三四五六日天])\s*"
    r"(?P<p1>\d{1,2})\s*(?:[-~]\s*(?P<p2>\d{1,2}))?\s*节?\s*"
    r"(?P<rest>.*)$"
)
SEG_NO_WEEKS_RE = re.compile(
    r"^(?:星期)?\s*(?P<wd>[一二三四五六日天])\s*"
    r"(?P<p1>\d{1,2})\s*(?:[-~]\s*(?P<p2>\d{1,2}))?\s*节?\s*"
    r"(?P<rest>.*)$"
)


def _norm_cat(title: str) -> str | None:
    t = re.sub(r"[^\u4e00-\u9fa5A-Za-z0-9]", "", title)
    table = {
        "本科生通识教育课程": "B",
        "本科生本专业基础课非师范含强基拔尖": "C2",
        "本科生本专业基础课师范": "C1",
        "本科生本专业选修课非师范含强基拔尖": "D2",
        "本科生本专业选修课师范": "D1",
        "研究生专业课": "G1",
        "研究生公共选修课": "G2",
        "研究生公共课选修课": "G2",
    }
    if t in table:
        return table[t]
    if t.startswith("附外专业公共数学") or "外专业公共数学" in t:
        return "A"
    return None


def _clean_weeks(token: str):
    token = token.replace("（", "(").replace("）", ")").replace("～", "-")
    token = re.sub(r"[()第]", "", token)
    parity = "all"
    if "单" in token:
        parity = "odd"
    elif "双" in token:
        parity = "even"
    token = token.replace("单", "").replace("双", "")
    weeks: set[int] = set()
    for part in token.split(","):
        part = part.strip()
        if not part:
            continue
        m = re.match(r"^(\d{1,2})\s*-\s*(\d{1,2})$", part)
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            if a > b:
                a, b = b, a
            rng = range(a, b + 1)
        elif part.isdigit():
            rng = [int(part)]
        else:
            continue
        for w in rng:
            if parity == "odd" and w % 2 == 0:
                continue
            if parity == "even" and w % 2 == 1:
                continue
            weeks.add(w)
    base = re.sub(r"\s+", "", token)
    return sorted(weeks), parity, base


def _week_label(base: str, parity: str) -> str:
    base = base or ""
    if not base:
        return ""
    return base + "(单)" if parity == "odd" else base + "(双)" if parity == "even" else base


def _clean_room(rest: str) -> str:
    if not rest:
        return ""
    rest = rest.replace("　", " ").strip()
    # 去掉校区名，保留楼栋教室
    rest = re.sub(r"\S*(?:校区|学院)\s*", "", rest)
    rest = re.sub(r"\s+", " ", rest).strip()
    # 去掉容量后缀，如 闵四教323(163)
    rest = re.sub(r"\s*[（(]\s*\d+\s*[)）]\s*$", "", rest)
    return rest.strip(" ，,、;；")


def parse_time_place(text: str) -> list[dict]:
    """'1-16周 五1-2节 闵四教431；1-15(单)周 三1-2节 闵四教323' → 场次列表。"""
    text = (text or "").strip()
    if not text or text in {"—", "-", "–", "无"}:
        return []
    text = unicodedata.normalize("NFKC", text).replace("；", ";").replace("\n", ";")
    pieces = [p.strip() for p in text.split(";") if p.strip()]
    sessions: list[dict] = []
    extra_rooms: list[str] = []

    for piece in pieces:
        m = re.search(r"教室\s*[：:]\s*(.+)$", piece)
        if m:
            rooms = [r.strip() for r in re.split(r"[/、,]", m.group(1)) if r.strip()]
            extra_rooms.extend(rooms)
            piece = piece[: m.start()].strip()
            if not piece:
                continue
        seg = SEG_RE.match(piece)
        if seg:
            weeks, parity, base = _clean_weeks(seg.group("weeks"))
        else:
            seg = SEG_NO_WEEKS_RE.match(piece)
            if not seg:
                continue
            weeks, parity, base = list(range(1, 17)), "all", "1-16"
        day = WD.get(seg.group("wd"))
        if not day:
            continue
        start = int(seg.group("p1"))
        end = int(seg.group("p2")) if seg.group("p2") else start
        if end < start:
            start, end = end, start
        sessions.append({
            "day": day,
            "start": start,
            "end": end,
            "weeks": weeks,
            "parity": parity,
            "weekLabel": _week_label(base, parity),
            "room": _clean_room(seg.group("rest")),
        })

    # 时间串里没带教室时，用“教室：A/B”兜底
    if sessions and extra_rooms and not any(s["room"] for s in sessions):
        if len(extra_rooms) == 1:
            for s in sessions:
                s["room"] = extra_rooms[0]
        elif len(extra_rooms) == len(sessions):
            for s, room in zip(sessions, extra_rooms):
                s["room"] = room
        else:
            joined = " / ".join(extra_rooms)
            for s in sessions:
                s["room"] = joined
    elif sessions and extra_rooms:
        for s in sessions:
            if not s["room"]:
                s["room"] = " / ".join(extra_rooms)

    sessions.sort(key=lambda s: (s["day"], s["start"]))
    return sessions


def _num(value: str):
    try:
        f = float(value)
        return int(f) if f.is_integer() else f
    except (TypeError, ValueError):
        return None


def _forwhom_key(text: str) -> str:
    t = re.sub(r"[\s/、,，·（）()]", "", text or "")
    t = re.sub(r"^20(\d{2})", r"\1", t)
    return t


def _load_capacity_index() -> dict:
    """state.json baseline → {(code, forWhom key): {limit, enrolled}}"""
    idx: dict = {}
    try:
        with open(STATE_PATH, encoding="utf-8") as f:
            state = json.load(f)
    except (OSError, ValueError):
        return idx
    for rec in (state.get("baseline") or {}).values():
        code = str(rec.get("code") or "")
        base_code = code.rsplit(".", 1)[0]
        key = (base_code, _forwhom_key(rec.get("forWhom") or ""))
        idx[key] = {
            "limit": rec.get("limit"),
            "enrolled": rec.get("stdCount"),
        }
    return idx


def _parse_row(cells: list[str]) -> dict | None:
    if len(cells) < 6:
        return None
    name, code, klass, teacher, tlp, credits = (c.strip() for c in cells[:6])
    if not name or not code:
        return None
    return {
        "name": name,
        "code": code,
        "klass": klass,
        "teacher": teacher,
        "timeText": tlp,
        "credits": _num(credits),
        "sessions": parse_time_place(tlp),
    }


def build(md_path: str = MD_PATH) -> dict:
    with open(md_path, encoding="utf-8") as f:
        text = f.read()

    lines = text.splitlines()
    semester = ""
    department = ""
    updated_at = ""
    total_declared = None

    m = re.search(r"^#\s*(.+?)\s+在册课程全表", lines[0] if lines else "")
    if m:
        head = m.group(1).strip()
        parts = head.split()
        semester = parts[0] if parts else head
        department = " ".join(parts[1:]) if len(parts) > 1 else ""
    m = re.search(r"最后更新[：:]\s*([^·\n]+)", text)
    if m:
        updated_at = m.group(1).strip()
    m = re.search(r"共\s*\*\*?(\d+)\*\*?\s*门次", text)
    if m:
        total_declared = int(m.group(1))

    cap_index = _load_capacity_index()
    categories: list[dict] = []
    courses: list[dict] = []
    seen_ids: set[str] = set()
    current: dict | None = None

    for raw in lines:
        line = raw.strip()
        if line.startswith("### "):
            title = line[4:].strip()
            cat = _norm_cat(title) or f"X{len(categories) + 1}"
            display = CAT_TITLE.get(cat, title)
            current = {"id": cat, "title": display, "heading": title, "count": 0}
            categories.append(current)
            continue
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not cells or "课程名称" in cells[0] or set(cells[0]) <= {"-", ":", " "}:
            continue
        row = _parse_row(cells)
        if not row:
            continue
        cat = current["id"] if current else "?"
        cat_title = CAT_TITLE.get(cat, current["heading"] if current else "未分类")
        suffix = row["code"].rsplit(".", 1)[-1] if "." in row["code"] else ""
        cid = f"{row['code']}#{row['klass']}#{row['teacher']}"
        if cid in seen_ids:
            cid = f"{cid}#{len(courses)}"
        seen_ids.add(cid)

        cap = cap_index.get((row["code"], _forwhom_key(row["klass"])))
        limit = cap.get("limit") if cap else None
        enrolled = cap.get("enrolled") if cap else None

        courses.append({
            "id": cid,
            "name": row["name"],
            "code": row["code"],
            "classNo": suffix,
            "klass": row["klass"],
            "teacher": row["teacher"],
            "credits": row["credits"],
            "cat": cat,
            "catTitle": cat_title,
            "level": "研究生" if cat in {"G1", "G2"} else "本科",
            "limit": limit,
            "enrolled": enrolled,
            "timeText": row["timeText"],
            "sessions": row["sessions"],
        })
        if current:
            current["count"] += 1

    # 分类排序：已知类别按固定顺序，未知类别置后
    def cat_rank(c):
        return CAT_ORDER.index(c["id"]) if c["id"] in CAT_ORDER else 99

    categories.sort(key=cat_rank)
    order = {c["id"]: i for i, c in enumerate(categories)}
    courses.sort(key=lambda c: (order.get(c["cat"], 99)))

    max_week = max([max(s["weeks"]) for c in courses for s in c["sessions"] if s["weeks"]] or [16])
    max_period = max([s["end"] for c in courses for s in c["sessions"]] or [13])

    return {
        "semester": semester or "未知学期",
        "department": department,
        "source": os.path.basename(md_path),
        "updatedAt": updated_at,
        "generatedAt": datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S"),
        "counts": {
            "total": len(courses),
            "declared": total_declared,
            "undergraduate": sum(1 for c in courses if c["level"] == "本科"),
            "graduate": sum(1 for c in courses if c["level"] == "研究生"),
        },
        "maxWeek": max_week,
        "maxPeriod": max_period,
        "categories": [{"id": c["id"], "title": c["title"], "count": c["count"]} for c in categories],
        "courses": courses,
    }


if __name__ == "__main__":
    data = build()
    print(json.dumps({
        "semester": data["semester"],
        "updatedAt": data["updatedAt"],
        "counts": data["counts"],
        "categories": data["categories"],
        "maxWeek": data["maxWeek"],
        "maxPeriod": data["maxPeriod"],
    }, ensure_ascii=False, indent=1))
