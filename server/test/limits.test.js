import { test } from 'node:test';
import { once } from 'node:events';
import assert from 'node:assert/strict';

// This test runs in its own worker with deliberately small limits.
process.env.RATE_LIMIT_AUTH_MAX = '2';
process.env.RATE_LIMIT_TTS_MAX = '2';
process.env.RATE_LIMIT_GLOBAL_MAX = '7';
const { default: app } = await import('../server.js');

test('login, generation and global rate limits run independently', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  for (const [route, normal] of [['auth/login', 400], ['tts', 401]]) {
    for (const expected of [normal, normal, 429]) {
      const res = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      assert.equal(res.status, expected);
      if (expected === 429) assert.ok(res.headers.get('retry-after'));
    }
  }
  assert.equal((await fetch(base + 'health')).status, 200);
  assert.equal((await fetch(base + 'health')).status, 429);
});
