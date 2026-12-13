#!/bin/bash
# 山海行 - macOS 本地启动
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "未找到 Node.js。请先安装 Node 18+：https://nodejs.org/"
  read -r -p "按回车退出..."
  exit 1
fi

if ! command -v mysql >/dev/null 2>&1; then
  echo "未找到 MySQL 客户端。请先安装 MySQL 8（brew install mysql），并启动服务。"
  read -r -p "按回车退出..."
  exit 1
fi

if ! mysqladmin ping -h 127.0.0.1 --silent >/dev/null 2>&1; then
  echo "MySQL 未启动，尝试 brew services start mysql ..."
  brew services start mysql >/dev/null 2>&1 || true
  sleep 2
fi

if [ ! -f backend/.env ]; then
  cp backend/.env.example backend/.env
fi

if [ ! -d backend/node_modules/express ]; then
  (cd backend && npm install)
fi

node scripts/bootstrap-db.js
node scripts/init-db.js

open "http://localhost:3000/" >/dev/null 2>&1 || true
cd backend
node src/app.js