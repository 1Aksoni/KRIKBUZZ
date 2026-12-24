#!/usr/bin/env bash
set -eu
export NODE_ENV=test AI_PROVIDER=mock JWT_SECRET="$(openssl rand -hex 32)"
export REDIS=redis://127.0.0.1:16390
log=$(mktemp)
node_modules/.bin/tsx tests/db.ts > "$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
until grep -q '^mongodb://' "$log"; do
 kill -0 "$pid" || { cat "$log"; exit 1; }
 sleep 1
done
export MONGO="$(grep '^mongodb://' "$log" | tail -1)"
vitest run tests/*.test.ts
if [[ "${1:-}" == full ]]; then
 export MONGO="${MONGO/krik/browser}"
 node --import tsx apps/api/main.ts &
 writer=$!
 trap 'kill "$writer" "$pid" 2>/dev/null || true' EXIT
 sleep 2
 PORT=4001 WRITER=off node --import tsx apps/api/main.ts &
 reader=$!
 vite apps/web --host 127.0.0.1 --strictPort &
 web=$!
 trap 'kill "$reader" "$writer" "$web" "$pid" 2>/dev/null || true' EXIT
 sleep 3
 npm run e2e
 tsx tests/load.ts
fi
