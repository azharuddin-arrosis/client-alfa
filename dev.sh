#!/usr/bin/env bash
# SAJI — jalankan/matikan dev server (Vite, API, PHP static) yang lepas dari sesi terminal.
# Pakai: ./dev.sh start | stop | restart | status | logs
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN="$ROOT/.run"
LOG="$ROOT/.run/logs"
mkdir -p "$RUN" "$LOG"

WEB_PORT=5173
API_PORT=8010
PHP_PORT=8080

# Pin PHP 8.4 — jangan pakai `bash -lc` karena profil login macOS bisa
# menggeser PATH ke PHP sistem (7.2) dan composer akan menolak jalan.
PHP_BIN="$(command -v php)"

port_busy() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

wait_port() {
  local port=$1 tries=40
  while [ $tries -gt 0 ]; do
    port_busy "$port" && return 0
    sleep 0.25
    tries=$((tries - 1))
  done
  return 1
}

spawn() {
  local name=$1 port=$2 dir=$3 cmd=$4
  if port_busy "$port"; then
    echo "  • $name sudah jalan di :$port"
    return 0
  fi
  ( cd "$dir" && nohup bash -c "$cmd" >"$LOG/$name.log" 2>&1 & echo $! >"$RUN/$name.pid" )
  disown 2>/dev/null || true
  if wait_port "$port"; then
    echo "  ✓ $name :$port (pid $(cat "$RUN/$name.pid" 2>/dev/null))"
  else
    echo "  ✗ $name gagal — lihat $LOG/$name.log"
    return 1
  fi
}

start() {
  echo "Menjalankan SAJI dev server…"
  spawn api "$API_PORT" "$ROOT/api" "$PHP_BIN artisan serve --host=127.0.0.1 --port=$API_PORT"
  spawn web "$WEB_PORT" "$ROOT/web" "VITE_API_TARGET=http://127.0.0.1:$API_PORT pnpm dev --host 0.0.0.0"
  spawn php "$PHP_PORT" "$ROOT" "$PHP_BIN -S 0.0.0.0:$PHP_PORT"
  echo
  status
}

stop() {
  echo "Menghentikan SAJI dev server…"
  for name in web api php; do
    local pid_file="$RUN/$name.pid"
    [ -f "$pid_file" ] || continue
    local pid; pid=$(cat "$pid_file")
    if kill -0 "$pid" 2>/dev/null; then
      # matikan juga anak-anaknya (vite/php artisan spawn child)
      pkill -P "$pid" 2>/dev/null || true
      kill "$pid" 2>/dev/null || true
      echo "  • $name (pid $pid) dihentikan"
    fi
    rm -f "$pid_file"
  done
  # bersihkan sisa proses yang masih pegang port
  for port in $WEB_PORT $API_PORT $PHP_PORT; do
    local pid; pid=$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null | head -1)
    [ -n "$pid" ] && kill "$pid" 2>/dev/null && echo "  • sisa :$port (pid $pid) dihentikan"
  done
  echo "Selesai."
}

status() {
  echo "Status layanan:"
  for pair in "web:$WEB_PORT" "api:$API_PORT" "php:$PHP_PORT"; do
    local name=${pair%%:*} port=${pair##*:}
    if port_busy "$port"; then
      printf "  ✓ %-4s :%s  http://127.0.0.1:%s\n" "$name" "$port" "$port"
    else
      printf "  ✗ %-4s :%s  mati\n" "$name" "$port"
    fi
  done
}

logs() {
  local target=${1:-}
  if [ -n "$target" ]; then
    tail -n 60 -f "$LOG/$target.log"
  else
    for f in "$LOG"/*.log; do
      [ -f "$f" ] || continue
      echo "=== $(basename "$f") ==="
      tail -n 12 "$f"
      echo
    done
  fi
}

case "${1:-start}" in
  start) start ;;
  stop) stop ;;
  restart) stop; sleep 1; start ;;
  status) status ;;
  logs) logs "${2:-}" ;;
  *) echo "Pakai: $0 {start|stop|restart|status|logs [web|api|php]}"; exit 1 ;;
esac
