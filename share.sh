#!/bin/bash
# Share the local site through a temporary public link (Cloudflare quick tunnel).
# Usage:  ./share.sh      — stop with Ctrl+C (the link stops working then)
# Needs: Postgres.app running, Ollama running (for AI), .tools/cloudflared
cd "$(dirname "$0")"
PORT=$(grep -E '^PORT=' .env 2>/dev/null | cut -d= -f2); PORT=${PORT:-5001}

if ! /Applications/Postgres.app/Contents/Versions/latest/bin/pg_isready -q -h localhost; then
  echo "PostgreSQL не запущен — откройте Postgres.app и нажмите Start."; exit 1
fi
if [ ! -x .tools/cloudflared ]; then
  echo "Нет .tools/cloudflared — скачайте cloudflared-darwin-arm64.tgz с github.com/cloudflare/cloudflared/releases"; exit 1
fi

APP_PID=""
if ! curl -s -o /dev/null "http://localhost:$PORT/api/health"; then
  echo "Запускаю сайт на порту $PORT (без режима отладки)…"
  FLASK_DEBUG=0 .venv/bin/python app.py > .tools/app.log 2>&1 &
  APP_PID=$!
  for i in $(seq 1 30); do curl -s -o /dev/null "http://localhost:$PORT/api/health" && break; sleep 0.5; done
fi

cleanup() { [ -n "$APP_PID" ] && kill "$APP_PID" 2>/dev/null; echo; echo "Ссылка остановлена."; }
trap cleanup EXIT

echo "Открываю публичную ссылку… (Ctrl+C — остановить)"
.tools/cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT" 2>&1 | while read -r line; do
  url=$(echo "$line" | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com')
  if [ -n "$url" ]; then
    echo
    echo "======================================================"
    echo "  Публичная ссылка:  $url"
    echo "======================================================"
    echo "  Работает, пока открыт этот терминал и включён ноутбук."
  fi
done
