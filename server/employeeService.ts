import bcrypt from 'bcryptjs';
import type pg from 'pg';
import type { Role } from './auth.ts';
import { transaction } from './db.ts';
import { HttpError } from './errors.ts';

export type EmployeeDetails = {
  employee_code: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  department: string;
  job_title: string;
  role: Role;
  manager_id: number | null;
  join_date: string;
};

/**
 * Walks up from the new manager. If we reach the employee, they would end up managing
 * themselves through other people. `managerOf` maps each employee id to their manager's id.
 */
export function createsLoop(employeeId: number, managerId: number | null, managerOf: Map<number, number | null>) {
  const seen = new Set<number>();
  let current = managerId;
  while (current !== null && !seen.has(current)) {
    if (current === employeeId) return true;
    seen.add(current);
    current = managerOf.get(current) ?? null;
  }
  return false;
}

/**
 * Runs an HR change while no other HR change can run. Without this, two changes made at the
 * same moment could each look fine but together make a loop or remove the last HR admin.
 */
async function changeEmployees<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  try {
    return await transaction(async (client) => {
      await client.query('LOCK TABLE employees IN SHARE ROW EXCLUSIVE MODE');
      return work(client);
    });
  } catch (error) {
    const { code, constraint } = error as { code?: string; constraint?: string };
    if (code === '23505') { // a value that must be unique already exists
      const field = constraint === 'employees_email_key' ? 'email' : 'employee code';
      throw new HttpError(409, `Another employee already has this ${field}`);
    }
    throw error;
  }
}

async function checkManager(client: pg.PoolClient, managerId: number | null) {
  if (managerId === null) return;
  const { rows } = await client.query(
    "SELECT 1 FROM employees WHERE id = $1 AND active AND role IN ('manager', 'hr_admin')", [managerId],
  );
  if (!rows[0]) throw new HttpError(400, 'Choose an active manager');
}

async function checkHrAdminRemains(client: pg.PoolClient) {
  const { rows } = await client.query("SELECT 1 FROM employees WHERE active AND role = 'hr_admin' LIMIT 1");
  // Throwing undoes the change, because we are inside a transaction.
  if (!rows[0]) throw new HttpError(409, 'There must be at least one active HR admin');
}

export async function addEmployee(e: EmployeeDetails, password: string): Promise<number> {
  const passwordHash = await bcrypt.hash(password, 10);
  return changeEmployees(async (client) => {
    await checkManager(client, e.manager_id);
    const { rows } = await client.query(
      `INSERT INTO employees
         (employee_code, name, email, phone, address, department, job_title, role, manager_id, join_date, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
      [e.employee_code, e.name, e.email, e.phone, e.address, e.department, e.job_title, e.role, e.manager_id,
        e.join_date, passwordHash],
    );
    return rows[0].id;
  });
}

export async function updateEmployee(id: number, e: EmployeeDetails) {
  await changeEmployees(async (client) => {
    const { rows } = await client.query('SELECT id, manager_id FROM employees');
    const managerOf = new Map<number, number | null>(rows.map((row) => [row.id, row.manager_id]));
    if (!managerOf.has(id)) throw new HttpError(404, 'Employee not found');

    // An unchanged manager is not checked again, so the team of a deactivated manager stays editable.
    if (e.manager_id !== managerOf.get(id)) {
      await checkManager(client, e.manager_id);
      if (createsLoop(id, e.manager_id, managerOf)) {
        throw new HttpError(400, 'This manager reports to this employee, so it would create a loop');
      }
    }
    if (e.role === 'employee' && [...managerOf.values()].includes(id)) {
      throw new HttpError(409, 'This person still manages a team. Give the team another manager first');
    }
    const earlier = await client.query(
      `SELECT 1 FROM leave_requests WHERE employee_id = $1 AND start_date < $2 AND status IN ('pending', 'approved')
       UNION ALL SELECT 1 FROM attendance WHERE employee_id = $1 AND date < $2 LIMIT 1`,
      [id, e.join_date],
    );
    if (earlier.rows[0]) {
      throw new HttpError(409, 'This person already has leave or attendance before that joining date');
    }

    await client.query(
      `UPDATE employees SET employee_code = $1, name = $2, email = $3, phone = $4, address = $5, department = $6,
         job_title = $7, role = $8, manager_id = $9, join_date = $10 WHERE id = $11`,
      [e.employee_code, e.name, e.email, e.phone, e.address, e.department, e.job_title, e.role, e.manager_id,
        e.join_date, id],
    );
    await checkHrAdminRemains(client);
  });
}

/** Deactivating only switches the account off. Nothing is deleted, so the history stays. */
export async function setActive(id: number, active: boolean) {
  await changeEmployees(async (client) => {
    const result = await client.query('UPDATE employees SET active = $1 WHERE id = $2', [active, id]);
    if (result.rowCount === 0) throw new HttpError(404, 'Employee not found');
    await checkHrAdminRemains(client);
  });
}
