# SpeechEngine Security Policy

This document defines the security requirements and controls enforced across the SpeechEngine codebase. All contributors must follow these rules in every change.

## Core Security Rules

### 1. Secrets Management
- **Never expose API keys or secrets in React/client-side code.** All secrets stay in `server/.env` (gitignored).
- **Never commit `.env` files.** Only `.env.example` templates (with empty values) are tracked.
- **Keep secrets only in environment variables.** Read service configuration through `config/env.js`.

### 2. Input Validation (Server-Side)
- **Never trust frontend data.** All inputs are validated server-side in `tts.service.js`.
- **Enforce max text length: 5,000 characters** on the backend (trimmed).
- **Validate language** against the supported language catalog.
- **Validate voice** against the language-specific voice catalog and dynamic registry.
- **Validate request format:** body must be a plain JSON object (not array, string, number, null).
- **Strip unexpected fields:** `normalize()` only passes `text`, `language`, `voice` to the provider.

### 3. Rate Limiting
- **Global API limiter:** 100 requests per 15-minute window per IP (all `/api/*` routes).
- **TTS-specific limiter:** 10 requests per 1-minute window per IP (`POST /api/tts`).
- Limits are configurable via environment variables (`RATE_LIMIT_*`).
- Auth requests are limited to 15 per 15 minutes. Limits use process-local counters.

### 4. CORS
- **CORS is restricted to allowed origins only** — never use wildcard (`*`).
- Origins configured via `CLIENT_URL` in `.env` (supports comma-separated values for production).

### 5. Security Headers
- **Helmet middleware** enforces `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, and other security headers.

### 6. Transport Security
- **Use HTTPS in production.** TLS termination should be handled at the reverse proxy / load balancer layer.

### 7. Audio Data
- **Private storage.** Audio persists in a private Supabase bucket until deleted. The API verifies ownership and serves audio through an authenticated route.
- **`Cache-Control: no-store`** is set on all audio responses.
- Client blob URLs are revoked on component unmount to prevent memory leaks.

### 8. Error Handling
- **Client errors exclude stack traces.** The API maps service failures to controlled messages.
- **API keys are never included in error messages.** Provider errors are mapped to safe messages.

### 9. Body Size Limits
- **The JSON body limit is 32 KiB.** Prevents memory exhaustion from oversized payloads.

## Security Review Checklist

Use this checklist when reviewing any PR or code change:

- [ ] No API keys, tokens, or secrets in client-side code
- [ ] No new `.env` values committed (only `.env.example` updated)
- [ ] All user inputs validated server-side before processing
- [ ] Text length enforced ≤ 5,000 characters on backend
- [ ] Request body validated as plain JSON object
- [ ] No unexpected fields passed to external APIs
- [ ] Rate limiting not weakened or bypassed
- [ ] CORS not opened to wildcard
- [ ] Error messages don't leak secrets or stack traces in production
- [ ] Uploads require a private bucket and owned storage paths
- [ ] HTTPS enforced for any production URLs

## Environment Variables (Security-Related)

| Variable | Purpose | Default |
|---|---|---|
| `ELEVENLABS_API_KEY` | ElevenLabs TTS provider key (server-only) | _(empty)_ |
| `CLIENT_URL` | Allowed CORS origin(s), comma-separated | `http://localhost:5173` |
| `RATE_LIMIT_GLOBAL_MAX` | Max global API requests per window | `100` |
| `RATE_LIMIT_GLOBAL_WINDOW_MS` | Global rate limit window (ms) | `900000` (15 min) |
| `RATE_LIMIT_TTS_MAX` | Max TTS requests per window | `10` |
| `RATE_LIMIT_TTS_WINDOW_MS` | TTS rate limit window (ms) | `60000` (1 min) |

## Deployment checks

- Configure exact origins, HTTPS and the trusted proxy addresses for each deployment. Review the [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies.html).
- Require verified PostgreSQL TLS. The public [Supabase root certificate](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt) in `server/config/supabase-ca.crt` expires on 26 April 2031. Verify replacement certificates against [Supabase's SSL setup](https://supabase.com/docs/guides/platform/ssl-enforcement) during rotation.
- Keep [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) enabled and public API roles off private tables. The server must scope reads and writes to the authenticated user.
- bcrypt passwords are limited to 72 UTF-8 bytes. See [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
