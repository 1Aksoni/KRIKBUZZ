# Vercel + Render deployment

Use the repository root for both projects. Keep local .env for Docker. No database contents move automatically. A new Atlas database starts a fresh demo.

## 1. Prepare the databases

- In MongoDB Atlas create a database user with readWrite on krik. Copy the driver SRV connection string, include /krik before the query and remove local directConnection and replicaSet options. Use MongoDB 8 or later with transaction support.
- Create [Render Key Value](https://render.com/docs/key-value) in the same workspace and region as the API. Copy its Internal URL into REDIS on the API service. Keep external access disabled and enable internal authentication where possible. Leave REDIS_CA_FILE unset for an internal redis:// URL. The short hostname only resolves inside Render. Keep Docker Redis for local development.
- Alternatively, in Redis Cloud enable [TLS](https://redis.io/docs/latest/operate/rc/security/database-security/tls-ssl/) and copy the TLS hostname, port, username and password. Use a database supporting pub/sub and Lua scripts. If a private CA is required, upload its PEM bundle as a Render secret file named redis_ca.pem and set REDIS_CA_FILE=/etc/secrets/redis_ca.pem. Keep certificate verification enabled.
- URL-encode each username and password separately if it contains reserved characters. Choose nearby regions for the API and databases.

## 2. Configure Render

Choose a stable Vercel production domain first. Connect the Git repository to Render as a Blueprint using render.yaml. The service runs npm ci --include=dev && npm run typecheck followed by npm start. Render provides PORT. The Blueprint generates JWT_SECRET and sets Node 24, NODE_ENV=production, HOST=0.0.0.0, WRITER=on, AI_PROVIDER=gemini and GEMINI_MODEL=gemini-3.1-flash-lite. Use one writer. Keep the generated signing key stable.

Enter these four private service settings, substituting the real values.

| Render setting | Example |
|---|---|
| PUBLIC_ORIGIN | https://your-project.vercel.app |
| MONGO | mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/krik?retryWrites=true&w=majority |
| REDIS | redis://red-example:6379 (copy the actual Internal URL including any authentication) |
| GEMINI_API_KEY | Existing Gemini API key |

Use the exact frontend origin without a path. After creating the service, copy all [Render outbound ranges](https://render.com/docs/outbound-ip-addresses) to the [Atlas project IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/) and any external Redis Cloud allowlist if enabled. Retry the deployment if initial connectivity timed out. Check /api/ready on the assigned Render URL. Look for HTTP 200 and status ready.

The Blueprint selects free for testing. [Render Free](https://render.com/docs/free) sleeps after 15 minutes without inbound traffic. Select an always-on plan before a continuous demo. Review Gemini quotas before leaving the writer active. The API requests commentary even without viewers.

## 3. Configure Vercel

Import the same repository with root directory set to the repository root. Use vercel.json for the build and output settings. Set only the public VITE_API_ORIGIN to the actual Render HTTPS origin, for example https://your-api.onrender.com. Omit /api and /ws. Deploy again after changing this variable. The browser derives WSS automatically. Update Render PUBLIC_ORIGIN if the assigned production domain differs. Preview URLs are separate origins.

## 4. Verify

Replace both sample origins in the commands below. The first check reads readiness and match state with the frontend Origin header, then waits for two consecutive WSS balls. It does not sign in or submit data. Open the Vercel site separately and test signup, a prediction, chat and a question. The second command runs a 50-client test only on an authorized service.

```sh
npm run check:cloud -- https://your-api.onrender.com https://your-project.vercel.app
LOAD_URL=https://your-api.onrender.com LOAD_ORIGIN=https://your-project.vercel.app npm run load
```

If HTTP returns 403 or the socket is denied, compare the browser origin with PUBLIC_ORIGIN. If the browser requests /api from Vercel, correct VITE_API_ORIGIN and rebuild. If seq stays fixed, inspect Render logs for Atlas transaction errors and check WRITER. Keep every service credential on Render.

Fan chat uses GEMINI_MODERATION_MODEL (default gemini-3.5-flash-lite) independently of GEMINI_MODEL (default gemini-3.1-flash-lite). Both use the same server-side key. Compare X-Moderation-Cooldown-Ms with X-Gemini-Cooldown-Ms on /api/ready. Never disable moderation to clear a 503. Check model access and project limits if the chat model also returns errors.
