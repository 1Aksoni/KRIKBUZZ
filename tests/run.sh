#!/usr/bin/env bash
set -eu
export RENDER=false COMMENTARY_BATCH_SIZE=12 GEMINI_MODERATION_MODEL=gemini-3.5-flash-lite
export NODE_ENV=test AI_PROVIDER=mock JWT_SECRET="$(openssl rand -hex 32)"
export REDIS=redis://127.0.0.1:16390 REDIS_CA_FILE="" HOST=127.0.0.1 PUBLIC_ORIGIN=http://127.0.0.1:15173 WRITER=on VITE_API_ORIGIN=""
log=$(mktemp)
node_modules/.bin/tsx tests/db.ts > "$log" 2>&1 &
pid=$!
stop_database() {
 kill "$pid" 2>/dev/null || true
 wait "$pid" 2>/dev/null || true
}
trap stop_database EXIT
until grep -q '^mongodb://' "$log"; do
 kill -0 "$pid" || { cat "$log"; exit 1; }
 sleep 1
done
export MONGO="$(grep '^mongodb://' "$log" | tail -1)"
if [[ "${1:-}" == proxy ]]; then
 KRIK_ISOLATED_PROXY=1 bash tests/proxy.sh
 exit
fi
vitest run tests/*.test.ts
if [[ "${1:-}" == full || "${1:-}" == split ]]; then
 export MONGO="${MONGO/krik/browser}"
 export PORT=14000 KRIK_API_PORT=14000 KRIK_WEB_URL=http://127.0.0.1:15173 LOAD_URL=http://127.0.0.1:14000,http://127.0.0.1:14001
 export LOAD_ORIGIN="$KRIK_WEB_URL"
 output=dist
 if [[ "$1" == split ]]; then
   export VITE_API_ORIGIN=http://127.0.0.1:14000
   output=dist-split
   NODE_ENV=production vite build apps/web --outDir "$output"
 fi
 node --import tsx apps/api/main.ts &
 writer=$!
 trap 'kill "$writer" 2>/dev/null || true; stop_database' EXIT
 sleep 2
 PORT=14001 WRITER=off node --import tsx apps/api/main.ts &
 reader=$!
 vite preview apps/web --outDir "$output" --port 15173 --host 127.0.0.1 --strictPort &
 web=$!
 trap 'kill "$reader" "$writer" "$web" 2>/dev/null || true; stop_database' EXIT
 sleep 3
 npm run e2e
 tsx tests/load.ts
fi
