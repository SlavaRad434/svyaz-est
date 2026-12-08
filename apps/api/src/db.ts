/**
 * Подключение к PostgreSQL и простой runner миграций.
 * Миграции — SQL-файлы из migrations/, применяются по порядку имён,
 * журнал — таблица schema_migrations (ADR-002: «новая БД разворачивается
 * миграциями»).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { config } from './config';

export const pool = new Pool({ connectionString: config.databaseUrl });

const MIGRATIONS_DIR = join(__dirname, '..', 'migrations');

async function migrate(): Promise<void> {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       name TEXT PRIMARY KEY,
       applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
     )`,
  );
  const applied = await pool.query<{ name: string }>('SELECT name FROM schema_migrations');
  const appliedNames = new Set(applied.rows.map((row) => row.name));

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort();
  for (const file of files) {
    if (appliedNames.has(file)) {
      continue;
    }
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`миграция применена: ${file}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

// Запуск напрямую: npm run migrate (tsx src/db.ts migrate).
if (process.argv[1]?.endsWith('db.ts') && process.argv[2] === 'migrate') {
  migrate()
    .then(() => {
      console.log('миграции применены');
      return pool.end();
    })
    .catch((error) => {
      console.error('ошибка миграции:', error);
      process.exit(1);
    });
}
