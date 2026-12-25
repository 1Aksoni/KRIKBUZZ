# Persistent HTTPS hosting

For Vercel, Render, MongoDB Atlas, Render Key Value and Gemini follow the [cloud setup guide](RENDER.md).

This is a deployment recipe. No public site has been provisioned. The target is one always-on Linux VM with systemd, Caddy 2, Node 24 at /usr/bin/node and npm 11. Serverless request-only functions cannot keep this scheduler and WebSocket hub alive. A second API process can share the same private database services.

1. On an authorized VM, create an unprivileged krikbuzz user. Put a clean checkout in /srv/krikbuzz. Keep the project root free of .env files. From there run npm ci --include=dev and npm run build as the build user. The API uses the installed tsx loader at runtime. Allow the caddy user to traverse parent directories and read only public build assets under apps/web/dist. The proxy file root never includes the source or secrets.
2. Point an owned DNS name at the VM. Allow inbound TCP 80 and 443 and restrict administrative access. Keep the API bound to loopback. Use a private MongoDB replica set with transaction support, authenticated Redis with Lua and pub/sub, and outbound HTTPS access to Gemini. Use TLS database URLs, backups, log rotation and synchronized clocks. Do not expose the unauthenticated development Compose stack.
3. Create /etc/krikbuzz/api.env with root-only read access. Use real values for the following variables. Never prefix a credential with VITE_.

| Variable | Production value |
|---|---|
| NODE_ENV | production, supplied by the unit |
| PUBLIC_ORIGIN | exact origin such as https://scores.example.org without trailing slash |
| HOST and PORT | 127.0.0.1 and 4000 |
| MONGO | connection URI including dedicated database name and replica set or SRV |
| REDIS | private rediss URI including credentials |
| JWT_SECRET | unique random output of openssl rand -hex 32, shared across instances |
| AI_PROVIDER | gemini |
| GEMINI_API_KEY | secret from AI Studio |
| GEMINI_MODEL | gemini-3.1-flash-lite or compatible model with structured output |
| WRITER | on for primary, off for any read replicas |

4. Install deploy/krikbuzz.service in /etc/systemd/system and enable the service. For Caddy set SITE to the public DNS name without scheme. Use a systemd override for the caddy service containing [Service] and Environment=SITE=scores.example.org on separate lines with the actual hostname. On a dedicated new host install deploy/Caddyfile as /etc/caddy/Caddyfile. Do not overwrite another site's configuration. Use systemctl daemon-reload, systemctl enable --now krikbuzz, then restart Caddy after validating its configuration with SITE set. Caddy handles certificate issuance and upgrades at /ws. CORS is same-origin only. API and socket handlers reject mismatched browser origins. Origin checks do not authenticate scripts. Protected requests require Bearer JWTs.
5. Check GET /api/health, then two snapshots at /api/matches a few seconds apart, and a real WSS connection. Watch journalctl -u krikbuzz for worker failures. Monitor pending jobs, disk, quota, application availability and simulator seq. Enable edge throttling for sign-in and signup before broad public exposure. The built-in chat limit applies after login.
6. From an authorized test host with an accurate clock run LOAD_URL=https://scores.example.org npm run load. The script measures server event time to local receipt, so clock drift can invalidate one-way measurements. A comma-separated list allows direct testing of multiple nodes. Record the result in FINAL_AUDIT.md. For rollback retain the previous build and a database backup. Avoid mixed scoring versions on concurrent writers.

## Local validation

With Docker Desktop on macOS, redis-server and a cached or downloadable MongoDB binary, run npm run build then bash tests/proxy.sh. The test uses disposable MongoDB and Redis (16390), loopback port 15443, a disposable Caddy container, a local test CA trusted for this script, and a production-mode writer on 14400. Gemini and push are disabled. The proxy test checks static HTML, health, rejected origins and WSS. It does not register DNS, request a public certificate or sign into a hosting account.

Optional push uses VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT in the private environment file. Keep one stable pair across restarts. See README.md for registration. The feature stays hidden without all three values.

## Separate frontend and API

Use the repository root for both builds. Reserve stable origins before configuring either service. The checked-in render.yaml uses a free plan for testing. Provision an always-on instance with owner approval for a continuous demo. Keep one writer running. Set PUBLIC_ORIGIN to the exact HTTPS frontend origin, supply the database URLs and Gemini key privately, and retain a stable JWT secret. If Redis needs a private CA, mount its certificate and set REDIS_CA_FILE to that path with a rediss URL. Check /api/ready, then confirm that seq increases.

On the static project use vercel.json and set only VITE_API_ORIGIN to the HTTPS API origin without a path. Run npm run build:vercel with that value set. Changing it requires a rebuild. The client derives wss from the same origin. Preview domains need their own matching API configuration. Never allow wildcard origins to accommodate previews.

For authorized external testing substitute the two real origins in `LOAD_ORIGIN=https://scores.example.org LOAD_URL=https://api.example.org npm run load`. Test login and a reconnect in a browser too. Local split tests use HTTP loopback and do not establish external TLS or hosting reliability.
