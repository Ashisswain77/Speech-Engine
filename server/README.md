# Speech Engine API

Use Node.js 22.13 or later. From this directory, run `npm ci`. Copy `.env.example` to `.env` on first setup. The server reads this file on startup and respects environment variables already supplied by the host.

## Configuration

| Setting | Value |
| --- | --- |
| `PORT`, `HOST` | Defaults to port 5000 on 127.0.0.1 in development. Production listens on all interfaces by default. |
| `NODE_ENV` | Use `production` behind an HTTPS proxy for secure cookies. |
| `CLIENT_URL` | Comma-separated browser origins, including the port. Defaults to `http://localhost:5173`. |
| `TRUST_PROXY` | Leave unset locally. Only configure the IP addresses or CIDR ranges of trusted reverse proxies. |
| `JWT_SECRET` | A private random value of at least 32 characters. Use a separate value per environment. |
| `JWT_EXPIRES_IN` | Positive integer plus s, m, h, d or w. Defaults to 7d. |
| `DATABASE_URL` | PostgreSQL URI from Supabase Connect, with a percent-encoded password. Use the session pooler for IPv4. |
| `SUPABASE_URL` | HTTPS project origin. |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend secret or legacy service role key. Keep this out of all client builds. |
| `SUPABASE_STORAGE_BUCKET` | Private bucket allowing audio/mpeg. Defaults to speech-audio. |
| `ELEVENLABS_API_KEY` | Secret key with Text to Speech and Voices Read access. |
| `ELEVENLABS_MODEL_ID`, `TTS_PROVIDER_TIMEOUT_MS` | Defaults to eleven_multilingual_v2 and 15000 ms. |

## Run and test

- `npm run dev` uses Node watch mode. Restart after environment changes. `npm start` runs the API without the watcher.
- `npm test` runs Node's isolated test workers. PGlite runs the SQL migrations in memory. External providers use fixtures.
- `npm run db:test` and `npm run storage:test` check the configured services. `node scripts/verify-schema.js` prints the database structure.
- `npm run db:migrate` changes the selected database. Inspect pending SQL first. Migration 002 removes old control columns. Migration 003 restricts direct client access to backend tables. The API role must own these tables or have access under the database security policy.

## API

| Method and path | Purpose |
| --- | --- |
| GET /api/health | HTTP availability |
| POST /api/auth/register, POST /api/auth/login | Establish an HTTP-only session |
| GET /api/auth/me, POST /api/auth/logout | Read the current user or clear the session cookie |
| GET /api/voices | List the voice catalog, cached for five minutes |
| POST /api/tts | Accept text, language and voice. Return MP3 data and the X-Speech-Id header. |
| GET /api/history | Fetch up to 50 owned records. Use `favorites=true` for starred clips. Pass both `before` and `id` from `data.nextCursor` for the next page. |
| GET /api/history/:id/audio | Retrieve private audio as the owner |
| POST or DELETE /api/history/:id/favorite | Add or remove a favorite |
| DELETE /api/history/:id | Delete audio and its history entry |

The client uses cookies through the same-origin proxy. The API also accepts a bearer token for authenticated routes. Avoid storing access tokens in browser storage.
