import {
  elevenlabsProvider,
  LOCALE_METADATA,
  dynamicVoiceRegistry,
  voiceLocales,
} from './providers/elevenlabs.provider.js';

// Static choices remain available when the provider catalog cannot load.
const SUPPORTED_LANGUAGES = new Set([
  'en-US', 'hi-IN', 'gu-IN', 'mr-IN', 'es-ES', 'fr-FR', 'de-DE',
]);

const VOICES_BY_LANGUAGE = {
  'en-US': new Set(['sarah', 'david', 'sonia', 'marcus']),
  'hi-IN': new Set(['priya', 'aarav']),
  'gu-IN': new Set(['diya', 'karan']),
  'mr-IN': new Set(['ananya', 'rohan']),
  'es-ES': new Set(['elena', 'carlos']),
  'fr-FR': new Set(['chloe', 'lucas']),
  'de-DE': new Set(['hannah', 'felix']),
};

// ---------------------------------------------------------------------------
// Defaults & constraints
// ---------------------------------------------------------------------------

const DEFAULTS = {
  language: 'en-US',
  voice: 'sarah',
};

const CONSTRAINTS = {
  text: { minLength: 1, maxLength: 5000 },
};

// ---------------------------------------------------------------------------
// 1. SpeechEngine Request Validation
// ---------------------------------------------------------------------------

/**
 * Validates the raw incoming TTS payload.
 * Returns an array of error message strings (empty if valid).
 *
 * @param {object} body - Raw request body from the client
 * @returns {string[]} Array of validation error messages
 */
function validate(body) {
  const errors = [];

  // Defense-in-depth: reject non-object payloads (arrays, strings, numbers, null)
  // The validateRequest middleware also checks this, but the service layer should be self-contained.
  if (body === null || body === undefined || typeof body !== 'object' || Array.isArray(body)) {
    return ['Request body must be a JSON object.'];
  }


  // --- text (required, string, non-empty, max 5000 after trim) ---
  if (body.text === undefined || body.text === null) {
    errors.push('Text is required.');
  } else if (typeof body.text !== 'string') {
    errors.push('Text must be a string.');
  } else {
    const trimmed = body.text.trim();
    if (trimmed.length < CONSTRAINTS.text.minLength) {
      errors.push('Text must not be empty.');
    }
    if (trimmed.length > CONSTRAINTS.text.maxLength) {
      errors.push(`Text must not exceed ${CONSTRAINTS.text.maxLength} characters.`);
    }
  }

  if (typeof body.text === 'string' && body.text.includes('\0')) errors.push('Text contains invalid characters.');
  for (const field of ['language', 'voice']) {
    if (body[field] != null && (typeof body[field] !== 'string' || body[field].length > 50)) {
      errors.push('Invalid ' + field + '.');
    }
  }
  if (errors.length) return errors;

  // --- language (optional) ---
  const language = resolveOptionalString(body.language, DEFAULTS.language);

  const voice = resolveOptionalString(body.voice, DEFAULTS.voice).toLowerCase();
  const advertised = voiceLocales.get(voice)?.has(language);
  const isKnownLanguage = advertised || SUPPORTED_LANGUAGES.has(language) || Object.hasOwn(LOCALE_METADATA, language);
  if (!isKnownLanguage) {
    errors.push(`Unsupported language: "${language}". Supported: ${[...SUPPORTED_LANGUAGES].join(', ')}.`);
  }

  if (advertised) return errors;

  const languageVoices = Object.hasOwn(VOICES_BY_LANGUAGE, language) ? VOICES_BY_LANGUAGE[language] : undefined;
  const isCatalogVoice = languageVoices && languageVoices.has(voice);
  const isDynamicVoice = dynamicVoiceRegistry.has(voice);

  // Check if voice belongs to a different static language catalog
  const isDifferentLanguageVoice = Object.entries(VOICES_BY_LANGUAGE).some(
    ([lang, voices]) => lang !== language && voices.has(voice)
  );

  if (languageVoices && (!isCatalogVoice && (!isDynamicVoice || isDifferentLanguageVoice))) {
    errors.push(`Unsupported voice "${voice}" for language "${language}". Available: ${[...languageVoices].join(', ')}.`);
  } else if (!languageVoices && !isDynamicVoice) {
    errors.push(`Unsupported voice "${voice}".`);
  }

  return errors;
}

// ---------------------------------------------------------------------------
// 2. SpeechEngine Normalization
// ---------------------------------------------------------------------------

/**
 * Normalizes a validated payload by trimming text and applying defaults.
 * Only call this after validate() returns no errors.
 *
 * @param {object} body - Raw request body (already validated)
 * @returns {object} Normalized TTS request object
 */
function normalize(body) {
  // Explicitly extract only allowed fields — any extra or injected properties are stripped and never reach the provider.
  return {
    text: body.text.trim(),
    language: resolveOptionalString(body.language, DEFAULTS.language),
    voice: resolveOptionalString(body.voice, DEFAULTS.voice).toLowerCase(),
  };
}

/**
 * Resolve an optional string field, falling back to a default.
 */
function resolveOptionalString(value, fallback) {
  if (value !== undefined && value !== null && value !== '') {
    return String(value).trim();
  }
  return fallback;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

// Provider override mechanism for testing (mirrors setStorageClientOverride in storage.js)
let providerOverride = null;

export function setTtsProviderOverride(override) {
  providerOverride = override;
}

export function resetTtsProviderOverride() {
  providerOverride = null;
}

/**
 * Process a TTS synthesis request.
 *
 * Validates and normalizes the request, then delegates synthesis
 * to the configured cloud provider adapter (ElevenLabs).
 *
 * @param {object} payload - Raw request body
 * @param {object} [options={}] - Optional overrides (e.g. mock provider for testing)
 * @returns {Promise<{ success: boolean, statusCode: number, message: string, data?: object, audioBuffer?: Buffer }>}
 */
export async function synthesize(payload, options = {}) {
  // 1. Validate
  const errors = validate(payload);

  if (errors.length > 0) {
    return {
      success: false,
      statusCode: 400,
      message: errors.join(' '),
    };
  }

  // 2. Normalize (defaults applied, text trimmed)
  const normalized = normalize(payload);

  // 3. Provider interaction (ElevenLabs adapter or test override)
  const provider = options.provider || providerOverride || elevenlabsProvider;
  const result = await provider.synthesize(normalized, options);
  return result.success ? { ...result, normalized } : result;
}

/**
 * Retrieves the available voice catalog and derived languages
 * directly from the configured cloud provider (ElevenLabs).
 *
 * @param {object} [options={}] - Optional injection for testing
 * @returns {Promise<{ success: boolean, statusCode: number, data?: { voices: Array, languages: Array }, message?: string }>}
 */
let catalog;
let catalogExpires = 0;
let pendingCatalog;

export async function getVoices(options = {}) {
  const provider = options.provider || providerOverride || elevenlabsProvider;
  if (providerOverride || Object.keys(options).length) return provider.getVoices(options);
  if (catalog && Date.now() < catalogExpires) return catalog;
  pendingCatalog ??= provider.getVoices().then((result) => {
    if (result.success) {
      catalog = result;
      catalogExpires = Date.now() + 5 * 60_000;
    }
    return result;
  }).finally(() => { pendingCatalog = null; });
  return pendingCatalog;
}

export { validate, normalize };
