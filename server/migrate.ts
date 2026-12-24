import { readdir, readFile } from 'node:fs/promises';
import { pool, transaction } from './db.ts';

const folder = new URL('./migrations/', import.meta.url);

/** Runs each .sql file once, in name order, and remembers which ones have run. */
export async function migrate() {
  await pool.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY)');
  const done = (await pool.query('SELECT name FROM migrations')).rows.map((row) => row.name);
  const files = (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort();

  for (const name of files) {
    if (done.includes(name)) continue;
    const sql = await readFile(new URL(name, folder), 'utf8');
    await transaction(async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO migrations (name) VALUES ($1)', [name]);
    });
    console.log(`Migration applied: ${name}`);
  }
}
