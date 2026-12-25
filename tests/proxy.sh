#!/usr/bin/env bash
# Docker Desktop on macOS. Run through bash tests/run.sh proxy.
set -eu
if [[ "${KRIK_ISOLATED_PROXY:-}" != 1 ]]; then
  exec bash tests/run.sh proxy
fi
export PUBLIC_ORIGIN=https://localhost:15443 GEMINI_API_KEY="" AI_PROVIDER=offline VAPID_PRIVATE_KEY=""
PORT=14400 NODE_ENV=production WRITER=on node --import tsx apps/api/main.ts &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
proxy=$(docker run --rm -d -p 127.0.0.1:15443:15443 -e SITE=localhost:15443 -e UPSTREAM=host.docker.internal:14400 -e WEB_ROOT=/srv/site -v "$PWD/deploy/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$PWD/apps/web/dist:/srv/site:ro" caddy:2-alpine)
trap 'docker stop "$proxy" >/dev/null; kill "$pid" 2>/dev/null || true' EXIT
sleep 4
export NODE_EXTRA_CA_CERTS="$(mktemp)"
docker exec "$proxy" cat /data/caddy/pki/authorities/local/root.crt > "$NODE_EXTRA_CA_CERTS"
curl --cacert "$NODE_EXTRA_CA_CERTS" -fsS "$PUBLIC_ORIGIN/" | grep 'id="root"'
curl --cacert "$NODE_EXTRA_CA_CERTS" -fsS "$PUBLIC_ORIGIN/api/health"
test "$(curl --cacert "$NODE_EXTRA_CA_CERTS" -s -o /dev/null -w '%{http_code}' -H 'Origin: https://other.invalid' "$PUBLIC_ORIGIN/api/health")" = 403
node --input-type=module -e 'import WS from "ws"; const ws=new WS("wss://localhost:15443/ws?matchId=demo",{origin:"https://other.invalid"});ws.on("open",()=>process.exit(1));ws.on("unexpected-response",(_,r)=>{console.log("Denied socket",r.statusCode);process.exit(r.statusCode===401||r.statusCode===403?0:1)})'
npm run check:cloud -- "$PUBLIC_ORIGIN" "$PUBLIC_ORIGIN"
LOAD_URL="$PUBLIC_ORIGIN" npm run load
