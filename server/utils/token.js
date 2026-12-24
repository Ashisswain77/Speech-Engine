import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export const COOKIE_NAME = 'token';
const units = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };
export const COOKIE_MAX_AGE = Number(config.jwtExpiresIn.slice(0, -1)) * units[config.jwtExpiresIn.at(-1)];

/**
 * Sign a JWT token containing minimal authoritative identity information.
 *
 * @param {object} payload - Identity payload (contains only user id)
 * @param {string} payload.id - User UUID
 * @returns {string} Signed JWT string
 */
export function generateToken(payload) {
  if (!payload || !payload.id) {
    throw new Error('Token payload must contain user id');
  }

  // Only store minimum required identity: id
  const minimalPayload = { id: payload.id };

  return jwt.sign(minimalPayload, config.jwtSecret, {
    expiresIn: COOKIE_MAX_AGE / 1000,
    algorithm: 'HS256',
  });
}

/**
 * Synchronously or asynchronously verify a JWT token.
 *
 * @param {string} token - Raw JWT string
 * @returns {object} Decoded token payload
 */
export function verifyToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('No token provided');
  }
  const claims = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  if (!Number.isInteger(claims.exp) || typeof claims.id !== 'string' ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(claims.id)) {
    throw new Error('Invalid session claims.');
  }
  return claims;
}

/**
 * Standard HTTP-only cookie configuration.
 *
 * - httpOnly: true (prevents client-side JS access)
 * - secure: true in production (requires HTTPS)
 * - sameSite: 'strict' in production / 'lax' in development
 * - maxAge: matches JWT expiry
 * - path: '/'
 */
export function getCookieOptions() {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? 'strict' : 'lax',
    maxAge: COOKIE_MAX_AGE,
    path: '/',
  };
}

/**
 * Attach the JWT authentication cookie to an HTTP response.
 *
 * @param {import('express').Response} res
 * @param {string} token
 */
export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, getCookieOptions());
}

/**
 * Clear the authentication cookie from an HTTP response.
 *
 * @param {import('express').Response} res
 */
export function clearAuthCookie(res) {
  const options = getCookieOptions();
  delete options.maxAge; // clearCookie uses expires in the past
  res.clearCookie(COOKIE_NAME, options);
}
