import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readdir, readFile } from 'node:fs/promises';

// Each node:test worker gets its own disposable PostgreSQL instance.
const db = new PGlite({ extensions: { pgcrypto } });
const migrations = new URL('../db/migrations/', import.meta.url);
await db.exec('CREATE TABLE schema_migrations (name text primary key)');
for (const file of (await readdir(migrations)).sort()) {
  if (file.endsWith('.sql')) await db.exec(await readFile(new URL(file, migrations), 'utf8'));
}

export async function testQuery(sql, params) {
  const result = await db.query(sql, params);
  return { ...result, rowCount: result.affectedRows || result.rows.length };
}
