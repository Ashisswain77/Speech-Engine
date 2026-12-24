import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import app from '../server.js';
import { config } from '../config/env.js';
import { parseDatabaseConfig, query } from '../config/db.js';
import { isOwnedAudioPath } from '../services/storage.service.js';
import { validate } from '../services/tts.service.js';
import { ElevenLabsProvider, normalizeElevenLabsVoice } from '../services/providers/elevenlabs.provider.js';
import { generateToken, verifyToken, getCookieOptions } from '../utils/token.js';

let server, base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api';
});
after(() => server.close());

test('database config verifies TLS and decodes URI credentials exactly once', () => {
  const parsed = parseDatabaseConfig('postgresql://user:p%23%40%2520@db.example.supabase.co:5432/postgres?sslmode=require');
  assert.equal(parsed.password, 'p#@%20');
  assert.equal(parsed.database, 'postgres');
  assert.equal(parsed.ssl.rejectUnauthorized, true);
  assert.match(parsed.ssl.ca, /BEGIN CERTIFICATE/);
  assert.throws(() => parseDatabaseConfig('invalid'));
  assert.equal(config.databaseUrl, '');
  assert.equal(JSON.stringify(config).includes(config.jwtSecret), false);
});

test('migrations protect application tables with row security', async () => {
  const { rows } = await query("SELECT relrowsecurity FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ('users','speeches','schema_migrations')");
  assert.equal(rows.length, 3);
  assert.ok(rows.every(row => row.relrowsecurity));
});

test('only allowed origins can make browser requests and responses are private', async () => {
  const origin = config.corsOrigins[0];
  const res = await fetch(base + '/health', { headers: { origin } });
  assert.equal(res.headers.get('access-control-allow-origin'), origin);
  assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
  assert.match(res.headers.get('cache-control'), /no-store/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  const blocked = await fetch(base + '/auth/logout', { method: 'POST', headers: { origin: 'https://untrusted.invalid' } });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.headers.get('set-cookie'), null);
});

test('malformed and oversized bodies produce generic errors', async () => {
  for (const [body, status] of [['{"private":', 400], ['x'.repeat(34000), 413]]) {
    const res = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    assert.equal(res.status, status);
    assert.doesNotMatch(await res.text(), /stack|private|SyntaxError/);
  }
});

test('registration prevents silent bcrypt truncation of multi-byte passwords', async () => {
  const res = await fetch(base + '/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test', email: 'test@example.com', password: '🙂'.repeat(19) }) });
  assert.equal(res.status, 400);
  assert.match((await res.json()).message, /72 UTF-8 bytes/);
});

test('sessions require an expiring user identity and HTTP-only cookies', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  assert.throws(() => verifyToken(jwt.sign({ id }, config.jwtSecret)));
  assert.throws(() => verifyToken(jwt.sign({ id: 'invalid' }, config.jwtSecret, { expiresIn: '1h' })));
  assert.equal(getCookieOptions().httpOnly, true);
});

test('storage paths remain inside the authenticated user folder', () => {
  assert.ok(isOwnedAudioPath('users/owner/speeches/clip.mp3', 'owner'));
  for (const path of ['users/other/speeches/clip.mp3', 'users/owner/speeches/../clip.mp3', 'https://example.org/file']) {
    assert.equal(isOwnedAudioPath(path, 'owner'), false);
  }
});

test('speech validation accepts advertised locales and rejects non-string input', () => {
  normalizeElevenLabsVoice({ name: 'Test Voice', voice_id: 'fixture', verified_languages: [{ locale: 'en-CA' }] });
  assert.deepEqual(validate({ text: 'Hello', language: 'en-CA', voice: 'test_voice' }), []);
  for (const invalid of [{ language: [] }, { language: 'constructor' }, { voice: {} }, { text: 'bad\0text' }]) {
    assert.ok(validate({ text: 'Hello', ...invalid }).length);
  }
});

test('speech provider errors and invalid audio never reach the client as a successful clip', async () => {
  const provider = new ElevenLabsProvider();
  for (const status of [200, 400, 401, 402, 500]) {
    const result = await provider.synthesize({ text: 'test' }, {
      apiKey: 'fixture-only',
      fetchFn: async () => Response.json({ detail: { message: 'private provider message' } }, { status }),
    });
    assert.equal(result.success, false);
    assert.doesNotMatch(result.message, /private|fixture/);
  }
});

test('history pagination survives duplicate timestamps and deletion of the last item', async () => {
  const owner = (await query("INSERT INTO users(name,email,password_hash) VALUES('Paging','paging@example.test','fixture') RETURNING id")).rows[0];
  await query("INSERT INTO speeches(user_id,text,is_favorite) SELECT $1, 'Clip ' || n, n % 2 = 0 FROM generate_series(1,53) n", [owner.id]);
  const headers = { Authorization: 'Bearer ' + generateToken(owner) };
  async function page(suffix = '') {
    const response = await fetch(base + '/history' + suffix, { headers });
    assert.equal(response.status, 200);
    return (await response.json()).data;
  }
  const first = await page();
  assert.equal(first.items.length, 50);
  const fav = await page('?favorites=true');
  assert.equal(fav.items.length, 26);
  assert.ok(fav.items.every((item) => item.isFavorite));
  await query('DELETE FROM speeches WHERE id = $1', [first.nextCursor.id]);
  const next = await page('?' + new URLSearchParams(first.nextCursor));
  assert.equal(next.items.length, 3);
  assert.equal(next.nextCursor, null);
  assert.equal(new Set([...first.items, ...next.items].map((item) => item.id)).size, 53);
  const invalid = await fetch(base + '/history?before=invalid', { headers });
  assert.equal(invalid.status, 400);
});
