#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""打包「纯静态版」到 dist/，只含上传所需的最小文件集。

    python3 pack_static.py

产物（共 4 个文件，约 100 KB）：
    dist/index.html
    dist/app.js
    dist/styles.css
    dist/data/courses.js

dist/ 是纯静态站点，任何静态托管（GitHub Pages / Vercel / Netlify / 对象存储）都能直接放。
数据是打包这一刻的《在册课程全表.md》快照；全表更新后重跑本脚本、重新上传即可。
"""
from __future__ import annotations

import json
import os
import shutil

import course_data

BASE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(BASE, "dist")
ASSETS = ["index.html", "app.js", "styles.css"]


def main() -> None:
    data = course_data.build()

    if os.path.isdir(DIST):
        shutil.rmtree(DIST)
    os.makedirs(os.path.join(DIST, "data"))

    for name in ASSETS:
        shutil.copy2(os.path.join(BASE, name), os.path.join(DIST, name))

    payload = json.dumps(data, ensure_ascii=False, indent=1)
    with open(os.path.join(DIST, "data", "courses.js"), "w", encoding="utf-8") as f:
        f.write("/* 由 pack_static.py 生成：部署时的课程快照 */\n")
        f.write("window.__COURSE_DATA__ = " + payload + ";\n")

    total = 0
    print(f"dist/ 已生成（{data['counts']['total']} 门次，数据更新于 {data['updatedAt']}）")
    for root, _dirs, files in os.walk(DIST):
        for name in sorted(files):
            path = os.path.join(root, name)
            size = os.path.getsize(path)
            total += size
            print(f"  {os.path.relpath(path, DIST):<22} {size / 1024:6.1f} KB")
    print(f"  合计 {total / 1024:.1f} KB")


if __name__ == "__main__":
    main()
