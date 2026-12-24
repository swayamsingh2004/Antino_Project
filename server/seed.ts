import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { pool, transaction } from './db.ts';

const employeeRow = z.object({
  employee_code: z.string().min(1),
  name: z.string().min(1),
  email: z.email().toLowerCase(),
  phone: z.string(),
  address: z.string(),
  department: z.string().min(1),
  job_title: z.string().min(1),
  role: z.enum(['hr_admin', 'manager', 'employee']),
  manager_email: z.string().toLowerCase(),
  join_date: z.iso.date(),
});

const holidayRow = z.object({ date: z.iso.date(), name: z.string().min(1) });

/** Reads a CSV from /data and checks every row, so a bad file stops with a clear message. */
async function readCsv<T>(file: string, schema: z.ZodType<T>): Promise<T[]> {
  const text = await readFile(new URL(`../data/${file}`, import.meta.url), 'utf8');
  const rows: unknown[] = parse(text, { columns: true, trim: true, bom: true, skip_empty_lines: true });
  return rows.map((row, index) => {
    const result = schema.safeParse(row);
    if (!result.success) {
      throw new Error(`${file}, data row ${index + 1}: ${z.prettifyError(result.error)}`);
    }
    return result.data;
  });
}

/** Loads the CSV files, but only into an empty database. */
export async function seed() {
  const { rows } = await pool.query('SELECT 1 FROM employees LIMIT 1');
  if (rows.length > 0) return;

  const employees = await readCsv('employees.csv', employeeRow);
  const holidays = await readCsv('holidays.csv', holidayRow);
  // All demo accounts share one password, so it only needs hashing once.
  const passwordHash = await bcrypt.hash(process.env.SEED_PASSWORD || 'Northwind@123', 10);

  await transaction(async (client) => {
    for (const e of employees) {
      await client.query(
        `INSERT INTO employees
           (employee_code, name, email, phone, address, department, job_title, role, join_date, password_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [e.employee_code, e.name, e.email, e.phone, e.address, e.department, e.job_title, e.role, e.join_date, passwordHash],
      );
    }
    // Managers are linked second, because a manager may come later in the file.
    for (const e of employees) {
      if (!e.manager_email) continue;
      const result = await client.query(
        `UPDATE employees SET manager_id = (SELECT id FROM employees WHERE email = $1 AND role <> 'employee')
         WHERE email = $2 RETURNING manager_id`,
        [e.manager_email, e.email],
      );
      if (!result.rows[0].manager_id) {
        throw new Error(`employees.csv: ${e.email} has an unknown manager ${e.manager_email}`);
      }
    }
    for (const h of holidays) {
      await client.query('INSERT INTO holidays (date, name) VALUES ($1, $2)', [h.date, h.name]);
    }
  });
  console.log(`Seeded ${employees.length} employees and ${holidays.length} holidays`);
}
