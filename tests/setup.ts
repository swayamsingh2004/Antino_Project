import pg from 'pg';

/** Runs once before all tests: gives them a fresh, seeded test database. */
export default async function setup() {
  const url = new URL(process.env.DATABASE_URL!);
  const name = url.pathname.slice(1);
  if (!name.endsWith('_test')) throw new Error(`Refusing to wipe "${name}": its name must end in _test`);

  // Connect to the standard "postgres" database to recreate the test one.
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.href });
  await client.connect();
  await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await client.query(`CREATE DATABASE "${name}"`);
  await client.end();

  const { migrate } = await import('../server/migrate.ts');
  const { seed } = await import('../server/seed.ts');
  const { pool } = await import('../server/db.ts');
  await migrate();
  await seed();
  await pool.end();
}
