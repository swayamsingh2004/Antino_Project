import pg from 'pg';

// By default pg turns a DATE into a JavaScript Date, which can shift by a day
// between timezones. Keep it as the plain 'YYYY-MM-DD' string instead.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

/** Runs all queries in `work` as one unit: either everything is saved or nothing is. */
export async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
