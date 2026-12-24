# Speech Engine audit

Reviewed the local client, server, provider integrations, schema, tests, setup instructions, Postman collection and deployment configuration against Git baseline `78100e4`. The local app was exercised with the configured Supabase project and ElevenLabs account. Changes are local. No deployment, Git push or live schema migration was performed.

## Findings addressed

| Area | Finding | Change and evidence |
| --- | --- | --- |
| Dependencies | npm initially reported 5 affected client packages and 9 server packages, including one critical entry in each tree. | Updated lockfiles and Express, removed nodemon and used the Node watcher. Both full npm audits returned zero known advisories. Isolated offline `npm ci --dry-run` checks accepted both lockfiles. |
| Database | The client disabled certificate verification and passed URI-encoded credentials through literally. | Parse the database URI once, enforce certificate and host verification, use the Supabase CA only on Supabase hosts, and bound connections and statements. Verified a live TLS connection and the required columns. |
| Database access | The original migrations did not reproduce the live table restrictions. | Migration 003 enables row-level security and removes public API grants. It passed in temporary PostgreSQL. Metadata checks showed that the three live tables already had RLS enabled and anonymous and authenticated clients lacked direct SELECT permission. The live schema was left unchanged. |
| Test isolation | Endpoint tests could load real credentials and make database writes and paid requests. Some tests could pass on a provider failure. | Run migrations in disposable PostgreSQL instances. Use storage and provider fixtures, assert success and rollback explicitly, and exercise the rate limiters in tests. |
| HTTP and sessions | Implicit proxy trust, permissive handling of browser origins, development stack traces, inconsistent token and cookie expiry, and character-only password checks. | Require explicitly trusted proxies and allowed browser origins. Mark API responses private, use safe errors, require expiring HS256 user claims and match cookie lifetime to expiry. Validate the bcrypt byte limit and compare passwords for missing accounts as well. |
| Speech and storage | Unvalidated audio responses, raw provider errors, repeated catalog requests, private path exposure and insufficient checks on the bucket. | Validate MP3 responses, sanitize failures, cache the catalog for five minutes, return authenticated playback routes, scope object access to the owner and reject uploads unless the bucket is confirmed private. |
| History | Loading all rows for both history and favorites scaled with the full account. | Use pages of 50 and filter favorites in PostgreSQL. Preserve timestamp precision and break ties by UUID. A 53-row test checks paging even after the last record of a page is deleted. |
| Client | Voice settings claimed success without persisting, failed logout looked successful, and clips could be relabeled when controls changed. | Save voice and language per account in browser storage, report logout errors, keep clip labels stable, stop stale playback requests and release audio resources. Show actual export settings and read-only profile fields. |
| Cleanup | Unreferenced starter assets, duplicate hooks and exports, mock history storage, nonfunctional controls and setup instructions for obsolete features. | Removed unused files and duplicate code, shared data-loading logic and documented current setup. Existing development credentials remain ignored by Git. |

## Verification

| Check | Result |
| --- | --- |
| Server test command | 153 passed, 0 failed, 0 skipped. Includes client API helper tests, isolated database and HTTP tests, authorization, error handling, storage and provider fixtures. |
| Client test command | 8 passed. Covers server rendering of six pages, the history item and the generated audio component. |
| Static checks | Client lint, server Oxlint, Git whitespace checks and Vite production build passed. |
| Active credentials | No literal matches for the configured database URI, database password, JWT secret, Supabase server key or ElevenLabs secret in the source and production files checked. This check excludes Git history. |
| Live auth and catalog | Through the local Vite proxy, registration returned 201, logout cleared the session, the guest profile request returned 401, login and profile returned 200, and the catalog contained 10 voices. |
| Live synthesis and playback | One short clip was generated. All 11,327 bytes retrieved through the authenticated history endpoint matched the generated response. The decoder produced approximately 0.65 seconds of non-silent 44.1 kHz audio without errors. Guest retrieval returned 401. |
| Live favorites and cleanup | Adding and removing a favorite changed the filtered history as expected. The temporary speech, storage object and test account were removed. After adding the final bucket guard, a separate temporary file passed upload, byte comparison, public access denial and verified removal. |

## Deployment and remaining work

- Deploy the client and API together so the client can follow `nextCursor`. The database migration is included for reproducibility. Review the target database role and existing grants before applying it outside the test environment.
- Set `CLIENT_URL` to the deployed browser origins and configure `TRUST_PROXY` only for the actual proxy chain. The local API binds to 127.0.0.1. Rate limits are per process. Shared limits and a per-account spend budget would be needed for coordinated enforcement across replicas.
- Logout clears the browser cookie. A separately retained token remains valid until expiry or account removal. Immediate revocation across devices would require server-side session state.
- Existing passwords over 72 UTF-8 bytes now fail validation. Affected accounts may need a password reset. Password recovery and profile editing are outside the implemented API.
- Database rows and storage objects are updated in separate operations. Cleanup is tested, but a process crash between services can still require reconciliation.
- No production traffic, load test, public deployment assessment, full interactive browser matrix or listening assessment was performed. The tests establish functional behavior in the reviewed environment. They cannot exclude every defect.

See [setup](README.md), [server configuration](server/README.md) and [security guidance](SECURITY.md) for commands and certificate maintenance.
