import { readFileSync } from 'node:fs';
import pg from 'pg';
import { config } from './env.js';

const { Pool } = pg;

// Only use Supabase's published CA for their database and pooler hosts.
export function parseDatabaseConfig(rawUrl) {
  if (!rawUrl?.trim()) return null;
  try {
    const url = new URL(rawUrl.trim());
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname ||
        !url.username || !url.password || url.hash) throw new Error();
    const host = url.hostname;
    const ssl = { rejectUnauthorized: true };
    if (host.endsWith('.supabase.co') || host.endsWith('.pooler.supabase.com')) {
      ssl.ca = readFileSync(new URL('./supabase-ca.crt', import.meta.url), 'utf8');
    }
    return {
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      host,
      port: Number(url.port || 5432),
      database: decodeURIComponent(url.pathname.slice(1)) || 'postgres',
      ssl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      statement_timeout: 30000,
    };
  } catch {
    throw new Error('Check DATABASE_URL and percent-encode the password.');
  }
}

const dbConfig = parseDatabaseConfig(config.databaseUrl);

export const pool = dbConfig ? new Pool(dbConfig) : null;

// Pool-level error listener to prevent process crashes on background network drops
if (pool) {
  pool.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]', err.code || 'connection failed');
  });
}

/**
 * Execute a SQL query using the connection pool.
 *
 * @param {string} text - SQL statement
 * @param {Array} [params] - Query parameters
 * @returns {Promise<pg.QueryResult>}
 */
export async function query(text, params) {
  if (config.isTest) {
    const { testQuery } = await import('../testing/database.js');
    return testQuery(text, params);
  }
  if (!pool) {
    throw new Error('Database connection is not initialized. Please verify DATABASE_URL in server/.env.');
  }
  return pool.query(text, params);
}

/**
 * Safely verify connectivity to Supabase PostgreSQL without exposing credentials.
 *
 * @returns {Promise<{ ok: boolean, host: string, database: string, user: string, version: string, latencyMs: number }>}
 */
export async function testConnection() {
  if (!pool || !dbConfig) {
    throw new Error('DATABASE_URL is missing or invalid in server/.env');
  }

  const start = Date.now();
  const res = await pool.query('SELECT NOW() as current_time, version() as pg_version;');
  const latencyMs = Date.now() - start;

  return {
    ok: true,
    host: dbConfig.host,
    port: dbConfig.port,
    database: dbConfig.database,
    user: dbConfig.user,
    version: res.rows[0].pg_version,
    currentTime: res.rows[0].current_time,
    latencyMs,
  };
}
