import { randomBytes } from 'node:crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// Resolve explicit path to server/.env relative to this configuration module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverEnvPath = path.resolve(__dirname, '../.env');

// Tests must never inherit local service credentials or use the live database.
const testRunner = Boolean(process.env.NODE_TEST_CONTEXT) || /\.test\.[cm]?js$/.test(process.argv[1] || '');
if (testRunner) {
  for (const key of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_STORAGE_BUCKET', 'ELEVENLABS_API_KEY', 'TTS_API_KEY']) {
    delete process.env[key];
  }
}
if (!testRunner) dotenv.config({ path: serverEnvPath });

function parseOrigins(raw = 'http://localhost:5173') {
  return [...new Set(raw.split(',').map((value) => {
    const url = new URL(value.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) {
      throw new Error('CLIENT_URL must contain only HTTP(S) origins.');
    }
    return url.origin;
  }))];
}

function parsePositiveInt(value, fallback) {
  if (!value) return fallback;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) throw new Error('Expected a positive integer in server configuration.');
  return n;
}

const port = parsePositiveInt(process.env.PORT, 5000);
if (port > 65535) throw new Error('Invalid PORT.');
const nodeEnv = testRunner ? 'test' : (process.env.NODE_ENV || 'development').trim().toLowerCase();
const corsOrigins = parseOrigins(process.env.CLIENT_URL);
const databaseUrl = testRunner ? '' : (process.env.DATABASE_URL || '').trim();
const jwtSecret = testRunner ? randomBytes(32).toString('hex') : (process.env.JWT_SECRET || '').trim();
if (jwtSecret.length < 32 || jwtSecret === 'your_jwt_secret_key_minimum_32_characters') {
  throw new Error('Set JWT_SECRET to a private random value of at least 32 characters.');
}
const jwtExpiresIn = (process.env.JWT_EXPIRES_IN || '7d').trim();
if (!/^[1-9]\d{0,6}[smhdw]$/.test(jwtExpiresIn)) throw new Error('Use a duration like 7d for JWT_EXPIRES_IN.');

/**
 * Centralized Application Configuration
 * All other modules import environment configuration from here.
 * Direct access to process.env throughout the app is avoided.
 */
export const config = Object.freeze({
  port,
  nodeEnv,
  host: process.env.HOST || (nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1'),
  trustProxy: process.env.TRUST_PROXY?.trim() || false,
  corsOrigins,
  databaseUrl,
  jwtSecret,
  jwtExpiresIn,
  isProduction: nodeEnv === 'production',
  isTest: testRunner,
  toJSON() { return { port, nodeEnv }; },
  
  // ElevenLabs TTS Provider Configuration (Day 10)
  elevenlabs: Object.freeze({
    toJSON() { return { modelId: this.modelId }; },
    get apiKey() {
      return testRunner ? '' : (process.env.ELEVENLABS_API_KEY || process.env.TTS_API_KEY || '').trim();
    },
    get modelId() {
      return (process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2').trim();
    },
    get requestTimeoutMs() {
      return parsePositiveInt(
        process.env.TTS_PROVIDER_TIMEOUT_MS || process.env.ELEVENLABS_TIMEOUT_MS,
        15000 // 15 seconds safe development/default timeout
      );
    },
  }),

  // Supabase Storage Configuration (Phase 1)
  supabase: (() => {
    const obj = {
      get url() {
        return (process.env.SUPABASE_URL || '').trim();
      },
      get bucket() {
        return (process.env.SUPABASE_STORAGE_BUCKET || 'speech-audio').trim();
      },
      toJSON() {
        return {
          url: this.url,
          bucket: this.bucket,
        };
      },
    };

    // Keep serviceRoleKey non-enumerable to prevent accidental logging or JSON serialization leaks
    Object.defineProperty(obj, 'serviceRoleKey', {
      get() {
        return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      },
      enumerable: false,
      configurable: false,
    });

    return Object.freeze(obj);
  })(),

  // Rate limiting configuration (environment-overridable with secure defaults)
  rateLimit: Object.freeze({
    global: Object.freeze({
      windowMs: parsePositiveInt(process.env.RATE_LIMIT_GLOBAL_WINDOW_MS, 15 * 60 * 1000), // 15 minutes
      max: parsePositiveInt(process.env.RATE_LIMIT_GLOBAL_MAX, 100),                        // 100 requests per window
    }),
    tts: Object.freeze({
      windowMs: parsePositiveInt(process.env.RATE_LIMIT_TTS_WINDOW_MS, 60 * 1000),          // 1 minute
      max: parsePositiveInt(process.env.RATE_LIMIT_TTS_MAX, testRunner ? 100 : 10),                             // 10 requests per window
    }),
    auth: Object.freeze({
      windowMs: parsePositiveInt(process.env.RATE_LIMIT_AUTH_WINDOW_MS, 15 * 60 * 1000), // 15 minutes
      max: parsePositiveInt(process.env.RATE_LIMIT_AUTH_MAX, testRunner ? 100 : 15),                         // 15 requests per window
    }),
  }),
});
