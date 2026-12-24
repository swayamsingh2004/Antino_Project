import type pg from 'pg';
import { canDecideLeave } from './access.ts';
import type { User } from './auth.ts';
import { countWorkingDays, todayInIndia, yearOf } from './dates.ts';
import { pool, transaction } from './db.ts';
import { HttpError } from './errors.ts';
import { creditedDays, findDateProblem, type LeaveType } from './leaveRules.ts';

type Database = pg.Pool | pg.PoolClient;
type NewLeave = { type: LeaveType; startDate: string; endDate: string; reason: string };

const OVERLAP_ERROR = '23P01'; // PostgreSQL's code for a broken exclusion constraint

/**
 * Pending and approved days both count as booked. Rejected and cancelled ones do not,
 * which is how their days return to the balance.
 */
async function calculateBalance(db: Database, employeeId: number, joinDate: string, type: LeaveType, onDate: string) {
  const { rows } = await db.query(
    `SELECT coalesce(sum(days), 0)::int AS booked FROM leave_requests
     WHERE employee_id = $1 AND type = $2 AND status IN ('pending', 'approved')
       AND extract(year FROM start_date) = $3`,
    [employeeId, type, yearOf(onDate)],
  );
  const booked: number = rows[0].booked;
  const credited = creditedDays(type, joinDate, onDate);
  return { credited, booked, available: Math.max(0, credited - booked) };
}

export async function getBalance(employeeId: number, type: LeaveType, onDate: string) {
  const { rows } = await pool.query('SELECT join_date FROM employees WHERE id = $1', [employeeId]);
  if (!rows[0]) throw new HttpError(404, 'Employee not found');
  return calculateBalance(pool, employeeId, rows[0].join_date, type, onDate);
}

export async function applyForLeave(employeeId: number, leave: NewLeave, today = todayInIndia()) {
  const { type, startDate, endDate, reason } = leave;
  try {
    return await transaction(async (client) => {
      // Lock the employee row first. A second request for the same person waits here until
      // this one is saved, so it then sees the days this one has booked.
      const employee = await client.query('SELECT join_date FROM employees WHERE id = $1 FOR UPDATE', [employeeId]);
      const joinDate: string = employee.rows[0].join_date;
      const holidayRows = await client.query('SELECT date FROM holidays');
      const holidays = new Set<string>(holidayRows.rows.map((row) => row.date));

      const problem = findDateProblem({ start: startDate, end: endDate, joinDate, today, holidays });
      if (problem) throw new HttpError(400, problem);

      const days = countWorkingDays(startDate, endDate, holidays);
      const { credited, booked, available } = await calculateBalance(client, employeeId, joinDate, type, startDate);
      if (days > available) {
        throw new HttpError(
          400,
          `${credited} ${type} ${credited === 1 ? 'day' : 'days'} credited by ${startDate}, ` +
            `${booked} already booked this year, so ${available} available. This request needs ${days}.`,
        );
      }

      const { rows } = await client.query(
        `INSERT INTO leave_requests (employee_id, type, start_date, end_date, days, reason)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [employeeId, type, startDate, endDate, days, reason],
      );
      return rows[0];
    });
  } catch (error) {
    if ((error as { code?: string }).code === OVERLAP_ERROR) {
      throw new HttpError(409, 'You already have a pending or approved request on some of these dates');
    }
    throw error;
  }
}

/** Loads a request and locks it, so two people cannot change it at the same moment. */
async function lockRequest(client: pg.PoolClient, requestId: number) {
  const { rows } = await client.query(
    `SELECT l.*, e.manager_id FROM leave_requests l JOIN employees e ON e.id = l.employee_id
     WHERE l.id = $1 FOR UPDATE OF l`,
    [requestId],
  );
  if (!rows[0]) throw new HttpError(404, 'Leave request not found');
  return rows[0];
}

async function setStatus(client: pg.PoolClient, requestId: number, status: string, userId: number) {
  const { rows } = await client.query(
    'UPDATE leave_requests SET status = $1, decided_by = $2, decided_at = now() WHERE id = $3 RETURNING *',
    [status, userId, requestId],
  );
  return rows[0];
}

export async function decideLeave(user: User, requestId: number, decision: 'approved' | 'rejected') {
  return transaction(async (client) => {
    const request = await lockRequest(client, requestId);
    if (!canDecideLeave(user, { id: request.employee_id, manager_id: request.manager_id })) {
      throw new HttpError(403, 'You cannot approve or reject this request');
    }
    if (request.status !== 'pending') throw new HttpError(409, `This request is already ${request.status}`);
    return setStatus(client, requestId, decision, user.id);
  });
}

/** Used when cancelling, and by the leave list to decide whether to show a Cancel button. */
export function whyCannotCancel(
  user: User,
  request: { employee_id: number; status: string; start_date: string },
  today: string,
): HttpError | null {
  const isHr = user.role === 'hr_admin';
  if (!isHr && request.employee_id !== user.id) {
    return new HttpError(403, 'You can cancel only your own leave');
  }
  if (request.status !== 'pending' && request.status !== 'approved') {
    return new HttpError(409, `This request is already ${request.status}`);
  }
  if (!isHr && request.status === 'approved' && request.start_date <= today) {
    return new HttpError(409, 'This leave has already started. Please ask HR to cancel it');
  }
  return null;
}

export async function cancelLeave(user: User, requestId: number, today = todayInIndia()) {
  return transaction(async (client) => {
    const problem = whyCannotCancel(user, await lockRequest(client, requestId), today);
    if (problem) throw problem;
    return setStatus(client, requestId, 'cancelled', user.id);
  });
}
