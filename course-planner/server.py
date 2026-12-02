#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""虚拟选课 · 排课网站本地服务。

    python3 server.py            # http://127.0.0.1:8765
    python3 server.py 9000       # 指定端口

- 静态文件：本目录（index.html / app.js / styles.css）
- GET /api/data：每次请求都重新解析 ../ecnu_course_watch/在册课程全表.md
  因此全表一更新，网页点「刷新」即可看到最新课程，无需重启。
"""
from __future__ import annotations

import json
import os
import signal
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import course_data

BASE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PORT = 8765


class Server(ThreadingHTTPServer):
    # 关键：请求线程设为 daemon，server_close() 才不会卡在等待挂起的连接上
    daemon_threads = True
    allow_reuse_address = True


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE, **kwargs)

    def log_message(self, fmt, *args):  # 安静一点，只留错误
        if args and str(args[0]).startswith(("4", "5")):
            sys.stderr.write("[%s] %s\n" % (self.log_date_time_string(), fmt % args))

    def _json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path in ("/api/data", "/api/data/"):
            try:
                data = course_data.build()
            except FileNotFoundError:
                self._json({"error": "找不到《在册课程全表.md》", "path": course_data.MD_PATH}, 500)
                return
            except Exception as exc:  # 解析异常时给出可读原因
                self._json({"error": f"解析失败：{exc}"}, 500)
                return
            self._json(data)
            return
        if path == "/api/ping":
            self._json({"ok": True, "md": os.path.exists(course_data.MD_PATH)})
            return
        super().do_GET()

    def end_headers(self):
        path = self.path.split("?", 1)[0]
        if path in ("/", "/index.html") or path.endswith((".js", ".css", ".json")):
            self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", DEFAULT_PORT))
    host = os.environ.get("HOST", "127.0.0.1")
    server = Server((host, port), Handler)
    url = f"http://{host if host != '0.0.0.0' else '127.0.0.1'}:{port}/"
    print(f"虚拟选课排课网站已启动：{url}")
    print(f"数据源：{course_data.MD_PATH}")
    if os.environ.get("COURSE_MD"):
        print("（由环境变量 COURSE_MD 指定）")
    print("按 Ctrl+C 停止。")

    def _shutdown(signum, _frame):
        raise KeyboardInterrupt

    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, _shutdown)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        sys.stdout.write("\n已停止。\n")
        sys.stdout.flush()
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
