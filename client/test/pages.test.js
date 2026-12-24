import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

let vite, AuthContext, ThemeContext;
before(async () => {
  vite = await createServer({
    cacheDir: 'node_modules/.vite-tests',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  ({ AuthContext } = await vite.ssrLoadModule('/src/context/useAuth.js'));
  ({ ThemeContext } = await vite.ssrLoadModule('/src/context/useTheme.js'));
});
after(async () => vite?.close());

async function render(path, props = {}) {
  const { default: Component } = await vite.ssrLoadModule('/src/' + path + '.jsx');
  const user = { id: 'fixture', name: 'Test User', email: 'fixture@example.test' };
  return renderToStaticMarkup(h(MemoryRouter, null,
    h(AuthContext.Provider, { value: { user } },
      h(ThemeContext.Provider, { value: { theme: 'light' } }, h(Component, props)))));
}

for (const [name, pattern] of [
  ['Login', /type="password"/], ['Register', /type="email"/],
  ['CreateSpeech', /Synthesize Audio/], ['History', /Speech History/],
  ['Favorites', /Favorites/], ['Settings', /fixture@example.test/],
]) {
  test(name + ' renders with its providers', async () => {
    assert.match(await render('pages/' + name + 'Page'), pattern);
  });
}

test('records without stored audio have disabled playback', async () => {
  const html = await render('components/history/HistoryItem', {
    item: { id: 'test', text: 'Example', audioUrl: null },
  });
  assert.match(html, /<button[^>]+disabled=""[^>]+aria-label="Audio unavailable"/);
});

test('the generated result can render a playable recording', async () => {
  const html = await render('components/speech/AudioResult', { audioUrl: 'blob:fixture' });
  assert.match(html, /<audio[^>]*src="blob:fixture"/);
});
