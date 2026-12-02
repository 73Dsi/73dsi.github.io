#!/bin/bash
# 双击启动虚拟选课排课台：自动挑一个空闲端口，起服务并打开浏览器。
cd "$(dirname "$0")" || exit 1

PORT=8801
while lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do
  PORT=$((PORT + 1))
done

echo "虚拟选课 · 排课台"
echo "地址：http://127.0.0.1:$PORT/"
echo "关闭此窗口即停止服务。"
echo

# 浏览器在后台等一秒再打开；服务本身保持前台运行，Ctrl+C 才会直接送到 python 进程
( sleep 1; open "http://127.0.0.1:$PORT/" 2>/dev/null || true ) &
exec python3 server.py "$PORT"
