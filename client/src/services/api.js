// Base URL configured from Vite environment variables without hardcoded endpoints
export const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || '';

/**
 * Standardized API Error class providing distinct error categorization
 */
export class ApiError extends Error {
  constructor(message, { status = null, statusText = '', data = null, isNetworkError = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.statusText = statusText;
    this.data = data;
    this.isNetworkError = isNetworkError;
  }
}

/**
 * Core fetch wrapper
 * 
 * Handles:
 * - Base URL resolution (absolute vs relative endpoints)
 * - Automatic headers (Accept, Content-Type)
 * - Network failure detection
 * - HTTP status validation (4xx, 5xx)
 * - JSON and text response parsing
 * 
 * @param {string} endpoint - Relative path (e.g. '/api/tts') or absolute URL
 * @param {RequestInit} [options={}] - Standard fetch RequestInit options
 * @returns {Promise<any>} Parsed response data
 */
export async function apiFetch(endpoint, options = {}) {
  // 1. Resolve full URL
  const isAbsolute = endpoint.startsWith('http://') || endpoint.startsWith('https://');
  const url = isAbsolute
    ? endpoint
    : `${API_BASE_URL.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}`;

  // 2. Configure default headers
  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const config = {
    credentials: 'include',
    ...options,
    headers,
  };

  // 3. Execute network request
  let response;
  try {
    response = await fetch(url, config);
  } catch (err) {
    // Distinguish network / connection / offline / CORS errors
    throw new ApiError(
      `Network error: Unable to reach the server. Please check your network connection. (${err.message})`,
      { isNetworkError: true }
    );
  }

  // 4. Parse response safely
  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    try {
      const text = await response.text();
      data = text ? { message: text } : null;
    } catch {
      data = null;
    }
  }

  // 5. Handle HTTP error status codes (e.g., 400, 404, 500)
  if (!response.ok) {
    const errorMsg = data?.message || data?.error || `HTTP Error ${response.status}: ${response.statusText || 'Request failed'}`;
    throw new ApiError(errorMsg, {
      status: response.status,
      statusText: response.statusText,
      data,
      isNetworkError: false,
    });
  }

  return data;
}

/**
 * Standardized HTTP convenience methods
 */
export const api = {
  get: (endpoint, options = {}) => apiFetch(endpoint, { ...options, method: 'GET' }),
  
  post: (endpoint, body, options = {}) => apiFetch(endpoint, {
    ...options,
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }),

  delete: (endpoint, options = {}) => apiFetch(endpoint, { ...options, method: 'DELETE' }),
};

async function readAudio(response) {
  if (response.headers.get('content-type')?.split(';')[0] !== 'audio/mpeg') {
    throw new ApiError('The server returned an invalid audio response.');
  }
  const blob = await response.blob();
  if (!blob.size) throw new ApiError('The server returned an empty recording.');
  return blob;
}

export const ttsService = {
  // GET /api/voices
  getVoices: async (signal) => {
    const res = await api.get('/api/voices', { signal });
    return res?.data || res;
  },

  generateSpeechAudio: async (payload) => {
    const url = `${API_BASE_URL.replace(/\/$/, '')}/api/tts`;

    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg',
        },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      throw new ApiError(
        `Network error: Unable to reach the server. (${err.message})`,
        { isNetworkError: true }
      );
    }

    // Error responses come back as JSON
    if (!response.ok) {
      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      const errorMsg = data?.message || `HTTP Error ${response.status}: ${response.statusText || 'Request failed'}`;
      throw new ApiError(errorMsg, {
        status: response.status,
        statusText: response.statusText,
        data,
        isNetworkError: false,
      });
    }

    // Success: return the audio as a Blob and the persisted PostgreSQL speech UUID
    const audioBlob = await readAudio(response);
    const speechId = response.headers.get('X-Speech-Id') || null;

    return {
      audioBlob,
      speechId,
    };
  },

  // GET /api/history
  getHistory: async ({ signal, cursor, favoritesOnly } = {}) => {
    const params = new URLSearchParams(cursor || {});
    if (favoritesOnly) params.set('favorites', 'true');
    const res = await api.get('/api/history' + (params.size ? '?' + params : ''), { signal });
    return res?.data || res;
  },

  // POST /api/history/:id/favorite
  favoriteSpeech: async (id) => {
    return await api.post(`/api/history/${encodeURIComponent(id)}/favorite`, {});
  },

  // DELETE /api/history/:id/favorite
  unfavoriteSpeech: async (id) => {
    return await api.delete(`/api/history/${encodeURIComponent(id)}/favorite`);
  },

  // DELETE /api/history/:id
  deleteHistoryItem: async (id) => {
    return await api.delete(`/api/history/${encodeURIComponent(id)}`);
  },

  // GET /api/history/:id/audio (Phase 4 historical audio playback)
  getSpeechAudio,
};

/**
 * GET /api/history/:id/audio
 * 
 * Fetches authenticated private speech audio as a binary Blob.
 * 
 * @param {string} id - Speech record UUID
 * @returns {Promise<Blob>} Raw audio/mpeg Blob
 */
export async function getSpeechAudio(id, signal) {
  if (!id || typeof id !== 'string') {
    throw new ApiError('Invalid speech ID for audio playback.', { status: 400 });
  }

  const url = `${API_BASE_URL.replace(/\/$/, '')}/api/history/${encodeURIComponent(id)}/audio`;

  let response;
  try {
    response = await fetch(url, {
      method: 'GET',
      signal,
      credentials: 'include',
      headers: {
        'Accept': 'audio/mpeg, application/json',
      },
    });
  } catch (err) {
    throw new ApiError(
      `Network error: Unable to reach the server. (${err.message})`,
      { isNetworkError: true }
    );
  }

  // Error responses come back as JSON
  if (!response.ok) {
    let data = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    } else {
      try {
        const text = await response.text();
        data = text ? { message: text } : null;
      } catch {
        data = null;
      }
    }

    const errorMsg = data?.message || data?.error || `HTTP Error ${response.status}: ${response.statusText || 'Failed to fetch speech audio'}`;
    throw new ApiError(errorMsg, {
      status: response.status,
      statusText: response.statusText,
      data,
      isNetworkError: false,
    });
  }

  // Success: return raw audio binary as a Blob
  return readAudio(response);
}



/**
 * Authentication Service
 * Communicates with Express backend using HTTP-only cookie session.
 */
export const authService = {
  /**
   * Register a new user account.
   * @param {{ name: string, email: string, password: string }} payload
   */
  register: async (payload) => {
    return await api.post('/api/auth/register', payload);
  },

  /**
   * Authenticate user credentials.
   * @param {{ email: string, password: string }} payload
   */
  login: async (payload) => {
    return await api.post('/api/auth/login', payload);
  },

  /**
   * Fetch current authenticated user profile based on active session cookie.
   */
  getCurrentUser: async () => {
    return await api.get('/api/auth/me');
  },

  /**
   * Log out active session and clear HTTP-only cookie.
   */
  logout: async () => {
    return await api.post('/api/auth/logout', {});
  },
};

