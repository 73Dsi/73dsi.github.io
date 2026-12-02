#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把《在册课程全表.md》导出为 data/courses.json 静态快照。

网站优先调用 /api/data 实时读取；如果直接用 file:// 打开或使用纯静态服务器，
就会退回读取这份快照。全表更新后重跑一次即可：

    python3 build_data.py
"""
from __future__ import annotations

import json
import os

import course_data

BASE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(BASE, "data")
OUT_PATH = os.path.join(OUT_DIR, "courses.json")
JS_PATH = os.path.join(OUT_DIR, "courses.js")


def main() -> None:
    data = course_data.build()
    os.makedirs(OUT_DIR, exist_ok=True)
    payload = json.dumps(data, ensure_ascii=False, indent=1)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        f.write(payload)
    with open(JS_PATH, "w", encoding="utf-8") as f:
        f.write("/* 由 build_data.py 自动生成，供 file:// 直接打开时兜底 */\n")
        f.write("window.__COURSE_DATA__ = " + payload + ";\n")
    print(f"{OUT_PATH}  {data['counts']['total']} 门次 / 更新于 {data['updatedAt']}")
    print(f"{JS_PATH}")


if __name__ == "__main__":
    main()
