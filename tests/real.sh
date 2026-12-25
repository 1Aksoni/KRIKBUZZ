#!/usr/bin/env bash
set -eu
export REDIS=redis://127.0.0.1:16390 REDIS_CA_FILE=""
log=$(mktemp)
node --import tsx tests/db.ts > "$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
until grep -q '^mongodb://' "$log"; do
 kill -0 "$pid" || { cat "$log"; exit 1; }
 sleep 1
done
export MONGO="$(grep '^mongodb://' "$log" | tail -1)"
node --env-file=.env --import tsx tests/moderation.ts
