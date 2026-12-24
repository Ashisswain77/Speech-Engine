import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ElevenLabsProvider,
  resolveProviderVoiceId,
  ELEVENLABS_VOICE_MAP,
  DEFAULT_ELEVENLABS_VOICE_ID,
} from '../services/providers/elevenlabs.provider.js';

describe('ElevenLabs Provider Unit Tests', () => {
  describe('Voice ID Mapping', () => {
    it('maps all defined SpeechEngine voice IDs to valid ElevenLabs voice ID strings', () => {
      const expectedVoices = [
        'sarah', 'david', 'sonia', 'marcus',
        'priya', 'aarav', 'diya', 'karan',
        'ananya', 'rohan', 'elena', 'carlos',
        'chloe', 'lucas', 'hannah', 'felix',
      ];

      for (const voiceId of expectedVoices) {
        const resolved = resolveProviderVoiceId(voiceId);
        assert.ok(resolved, `Voice ${voiceId} must resolve to a valid string`);
        assert.strictEqual(typeof resolved, 'string');
        assert.ok(resolved.length > 5, `Voice ${voiceId} should resolve to a non-trivial ID`);
      }
    });

    it('falls back to default verified usable voice ID (Sarah) for unknown or empty voices', () => {
      assert.strictEqual(DEFAULT_ELEVENLABS_VOICE_ID, 'EXAVITQu4vr4xnSDxMaL');
      assert.strictEqual(resolveProviderVoiceId('unknown_voice'), 'EXAVITQu4vr4xnSDxMaL');
      assert.strictEqual(resolveProviderVoiceId(''), 'EXAVITQu4vr4xnSDxMaL');
      assert.strictEqual(resolveProviderVoiceId(null), 'EXAVITQu4vr4xnSDxMaL');
      assert.strictEqual(resolveProviderVoiceId(undefined), 'EXAVITQu4vr4xnSDxMaL');
    });

    it('handles voice case-insensitively and trims whitespace', () => {
      assert.strictEqual(resolveProviderVoiceId('  SARAH  '), ELEVENLABS_VOICE_MAP['sarah']);
      assert.strictEqual(resolveProviderVoiceId('David'), ELEVENLABS_VOICE_MAP['david']);
    });
  });

  describe('Missing API Key Handling', () => {
    it('returns statusCode 500 when API key is missing or empty', async () => {
      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'Test phrase', voice: 'sarah' },
        { apiKey: '' }
      );

      assert.strictEqual(result.success, false);
      assert.strictEqual(result.statusCode, 500);
      assert.match(result.message, /ElevenLabs API key is not configured/);
    });
  });

  describe('API Synthesis Flow (Mocked Network)', () => {
    it('successfully calls ElevenLabs API and parses MP3 binary response', async () => {
      let capturedUrl = '';
      let capturedHeaders = {};
      let capturedBody = null;

      const dummyAudioBytes = new Uint8Array([0xFF, 0xFB, 0x90, 0x64]); // Mock MP3 bytes

      const mockFetch = async (url, init) => {
        capturedUrl = url;
        capturedHeaders = init.headers;
        capturedBody = JSON.parse(init.body);

        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: new Headers({ 'content-type': 'audio/mpeg' }),
          arrayBuffer: async () => dummyAudioBytes.buffer.slice(0, 4),
        };
      };

      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'Hello, this is a test speech.', voice: 'david' },
        {
          apiKey: 'test_elevenlabs_key_123',
          modelId: 'eleven_multilingual_v2',
          fetchFn: mockFetch,
        }
      );

      // Verify request to ElevenLabs
      assert.ok(capturedUrl.includes('/v1/text-to-speech/pNInz6obpgDQGcFmaJgB'));
      assert.ok(capturedUrl.includes('output_format=mp3_44100_128'));
      assert.strictEqual(capturedHeaders['xi-api-key'], 'test_elevenlabs_key_123');
      assert.strictEqual(capturedHeaders['Content-Type'], 'application/json');
      assert.strictEqual(capturedHeaders['Accept'], 'audio/mpeg');

      assert.strictEqual(capturedBody.text, 'Hello, this is a test speech.');
      assert.strictEqual(capturedBody.model_id, 'eleven_multilingual_v2');
      assert.deepStrictEqual(capturedBody.voice_settings, {
        stability: 0.5,
        similarity_boost: 0.75,
      });
      assert.strictEqual(capturedBody.voice_settings.speed, undefined);
      assert.strictEqual(capturedBody.voice_settings.pitch, undefined);
      assert.strictEqual(capturedBody.voice_settings.volume, undefined);

      // Verify returned result
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.statusCode, 200);
      assert.strictEqual(result.data.provider, 'elevenlabs');
      assert.strictEqual(result.data.format, 'mp3');
      assert.strictEqual(result.data.characterCount, 29);
      assert.strictEqual(result.data.audioSizeBytes, 4);
      assert.strictEqual(result.data.pitch, undefined);
      assert.strictEqual(result.data.speed, undefined);
      assert.ok(Buffer.isBuffer(result.audioBuffer));
      assert.strictEqual(result.audioBuffer.length, 4);
    });

    it('safely handles 401 Unauthorized from ElevenLabs without leaking secrets', async () => {
      const mockFetch = async () => ({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }),
      });

      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'Valid test text', voice: 'sarah' },
        { apiKey: 'secret_invalid_key', fetchFn: mockFetch }
      );

      assert.strictEqual(result.success, false);
      assert.strictEqual(result.statusCode, 502);
      assert.match(result.message, /ElevenLabs authentication failed/);
      assert.doesNotMatch(result.message, /secret_invalid_key/);
    });

    it('safely handles 402 Payment Required for Voice Library voices on Free plan', async () => {
      const mockFetch = async () => ({
        ok: false,
        status: 402,
        statusText: 'Payment Required',
        json: async () => ({ detail: { status: 'voice_not_available', message: 'Free users cannot use library voices via the API. Please upgrade your subscription to use this voice.' } }),
      });

      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'Valid test text', voice: 'priya' },
        { apiKey: 'valid_key', fetchFn: mockFetch }
      );

      assert.strictEqual(result.success, false);
      assert.strictEqual(result.statusCode, 402);
      assert.match(result.message, /Free users cannot use library voices via the API/);
    });

    it('safely handles 429 Rate Limit from ElevenLabs', async () => {
      const mockFetch = async () => ({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        json: async () => ({ detail: { status: 'quota_exceeded', message: 'Quota exceeded' } }),
      });

      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'Valid test text', voice: 'sarah' },
        { apiKey: 'valid_key', fetchFn: mockFetch }
      );

      assert.strictEqual(result.success, false);
      assert.strictEqual(result.statusCode, 429);
      assert.match(result.message, /rate limit or quota exceeded/);
    });

    it('safely handles network connectivity failures', async () => {
      const mockFetch = async () => {
        throw new Error('getaddrinfo ENOTFOUND api.elevenlabs.io');
      };

      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'Valid test text', voice: 'sarah' },
        { apiKey: 'valid_key', fetchFn: mockFetch }
      );

      assert.strictEqual(result.success, false);
      assert.strictEqual(result.statusCode, 503);
      assert.match(result.message, /Failed to reach ElevenLabs API/);
    });

    it('safely handles request timeout when external provider hangs and returns 504 JSON error without partial audio', async () => {
      // Mock fetch that hangs longer than the configured timeout
      const mockHangingFetch = () => new Promise((resolve) => setTimeout(resolve, 300));

      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'Timeout test text', voice: 'sarah' },
        { apiKey: 'valid_key', fetchFn: mockHangingFetch, timeoutMs: 30 }
      );

      assert.strictEqual(result.success, false);
      assert.strictEqual(result.statusCode, 504);
      assert.strictEqual(result.message, 'Speech generation timed out. Please try again.');
      assert.strictEqual(result.audioBuffer, undefined, 'Must not return partial audio on timeout');
    });

    it('safely triggers and respects AbortSignal when provider request times out', async () => {
      let receivedSignal = null;
      let abortedSignalTriggered = false;

      const mockFetchWithSignal = (url, init = {}) => {
        receivedSignal = init.signal;
        return new Promise((_, reject) => {
          if (init.signal) {
            init.signal.addEventListener('abort', () => {
              abortedSignalTriggered = true;
              const err = new Error('The operation was aborted');
              err.name = 'AbortError';
              reject(err);
            });
          }
        });
      };

      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'AbortSignal timeout test', voice: 'sarah' },
        { apiKey: 'valid_key', fetchFn: mockFetchWithSignal, timeoutMs: 30 }
      );

      assert.ok(receivedSignal, 'Must pass AbortSignal to fetchFn');
      assert.strictEqual(abortedSignalTriggered, true, 'AbortSignal must fire abort event on timeout');
      assert.strictEqual(result.success, false);
      assert.strictEqual(result.statusCode, 504);
      assert.strictEqual(result.message, 'Speech generation timed out. Please try again.');
      assert.strictEqual(result.audioBuffer, undefined);
    });

    it('safely handles timeout during audio binary response parsing without returning partial audio', async () => {
      // Headers return 200 immediately, but arrayBuffer hangs longer than timeout
      const mockHangingAudioFetch = async () => ({
        ok: true,
        status: 200,
        statusText: 'OK',
        arrayBuffer: () => new Promise((resolve) => setTimeout(resolve, 300)),
      });

      const provider = new ElevenLabsProvider();
      const result = await provider.synthesize(
        { text: 'Audio parsing timeout test', voice: 'sarah' },
        { apiKey: 'valid_key', fetchFn: mockHangingAudioFetch, timeoutMs: 30 }
      );

      assert.strictEqual(result.success, false);
      assert.strictEqual(result.statusCode, 504);
      assert.strictEqual(result.message, 'Speech generation timed out. Please try again.');
      assert.strictEqual(result.audioBuffer, undefined, 'Must not return partial audio if stream hangs');
    });
  });

  describe('Voice Discovery Flow (getVoices)', () => {
    it('queries official ElevenLabs v2/voices endpoint with xi-api-key', async () => {
      let capturedUrl = '';
      let capturedHeaders = {};

      const mockFetch = async (url, init = {}) => {
        capturedUrl = url;
        capturedHeaders = init.headers || {};
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({
            voices: [
              {
                voice_id: 'v2_voice_abc',
                name: 'Sarah - Mature, Reassuring',
                category: 'premade',
                labels: { language: 'en', gender: 'female', accent: 'american', use_case: 'conversational' },
                verified_languages: [{ locale: 'en-US' }, { locale: 'hi-IN' }],
              },
            ],
          }),
        };
      };

      const provider = new ElevenLabsProvider();
      const result = await provider.getVoices({
        apiKey: 'secret_key_v2_test',
        fetchFn: mockFetch,
      });

      assert.strictEqual(capturedUrl, 'https://api.elevenlabs.io/v2/voices');
      assert.strictEqual(capturedHeaders['xi-api-key'], 'secret_key_v2_test');
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.statusCode, 200);
      assert.strictEqual(result.data.voices.length, 1);

      const voice = result.data.voices[0];
      assert.strictEqual(voice.id, 'sarah');
      assert.strictEqual(voice.name, 'Sarah');
      assert.strictEqual(voice.language, 'en-US');
      assert.strictEqual(voice.gender, 'Female');
      assert.strictEqual(voice.accent, 'American');
      assert.strictEqual(voice.style, 'Conversational');
      assert.ok(!('voice_id' in voice), 'Must not expose provider internal voice_id');
      assert.ok(result.data.languages.length > 0);
    });

    it('falls back to v1/voices when v2 endpoint returns 401 or 404', async () => {
      const urlsCalled = [];

      const mockFetch = async (url) => {
        urlsCalled.push(url);
        if (url === 'https://api.elevenlabs.io/v2/voices') {
          return {
            ok: false,
            status: 401,
            statusText: 'Unauthorized',
          };
        }
        if (url === 'https://api.elevenlabs.io/v1/voices') {
          return {
            ok: true,
            status: 200,
            statusText: 'OK',
            json: async () => ({
              voices: [
                {
                  voice_id: 'v1_voice_xyz',
                  name: 'Roger - Laid-Back, Casual',
                  category: 'premade',
                  labels: { language: 'en', gender: 'male', accent: 'american' },
                },
              ],
            }),
          };
        }
        throw new Error(`Unexpected URL: ${url}`);
      };

      const provider = new ElevenLabsProvider();
      const result = await provider.getVoices({
        apiKey: 'key_without_voices_read',
        fetchFn: mockFetch,
      });

      assert.deepStrictEqual(urlsCalled, [
        'https://api.elevenlabs.io/v2/voices',
        'https://api.elevenlabs.io/v1/voices',
      ]);
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.statusCode, 200);
      assert.strictEqual(result.data.voices[0].id, 'roger');
    });
  });
});

