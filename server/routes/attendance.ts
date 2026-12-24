import { Router } from 'express';
import { z } from 'zod';
import { canView } from '../access.ts';
import { isWeekend, nextDay, todayInIndia } from '../dates.ts';
import { pool } from '../db.ts';
import { HttpError } from '../errors.ts';
import { dateField, idParam } from '../validation.ts';

export const attendanceRoutes = Router();

const monthField = z.string('Choose a month').regex(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/, 'The month must look like 2026-12');
const statusBody = z.object({
  status: z.enum(['present', 'absent', 'half_day'], 'Choose present, absent or half day'),
});

async function findEmployee(id: number) {
  const { rows } = await pool.query('SELECT id, manager_id, join_date FROM employees WHERE id = $1', [id]);
  if (!rows[0]) throw new HttpError(404, 'Employee not found');
  return rows[0];
}

// One entry for every day of the month, with its mark and a label such as "Weekend".
attendanceRoutes.get('/:employeeId', async (req, res) => {
  const employee = await findEmployee(idParam.parse(req.params.employeeId));
  if (!canView(req.user, employee)) throw new HttpError(403, 'You do not have access to this employee');
  const month = monthField.parse(req.query.month);

  const dates: string[] = [];
  for (let date = `${month}-01`; date.startsWith(month); date = nextDay(date)) dates.push(date);
  const range = [dates[0], dates.at(-1)];

  const marks = await pool.query(
    'SELECT date, status FROM attendance WHERE employee_id = $1 AND date BETWEEN $2 AND $3', [employee.id, ...range],
  );
  const holidays = await pool.query('SELECT date, name FROM holidays WHERE date BETWEEN $1 AND $2', range);
  const leaves = await pool.query(
    "SELECT start_date, end_date FROM leave_requests WHERE employee_id = $1 AND status = 'approved'", [employee.id],
  );

  function labelFor(date: string) {
    const holiday = holidays.rows.find((row) => row.date === date);
    if (holiday) return holiday.name;
    if (isWeekend(date)) return 'Weekend';
    if (leaves.rows.some((leave) => leave.start_date <= date && date <= leave.end_date)) return 'On leave';
    return '';
  }

  res.json({
    join_date: employee.join_date,
    days: dates.map((date) => ({
      date,
      status: marks.rows.find((row) => row.date === date)?.status ?? null,
      label: labelFor(date),
    })),
  });
});

// HR can mark any day for anyone. Everyone else can mark only themselves, only today.
attendanceRoutes.put('/:employeeId/:date', async (req, res) => {
  const employeeId = idParam.parse(req.params.employeeId);
  const date = dateField('date').parse(req.params.date);
  const { status } = statusBody.parse(req.body);
  const today = todayInIndia();

  if (req.user.role !== 'hr_admin') {
    if (employeeId !== req.user.id) throw new HttpError(403, 'You can mark only your own attendance');
    if (date !== today) throw new HttpError(403, 'You can mark only today. Ask HR to change another day');
  }
  const employee = await findEmployee(employeeId);
  if (date > today) throw new HttpError(400, 'Attendance cannot be marked for a future date');
  if (date < employee.join_date) throw new HttpError(400, `This person joined on ${employee.join_date}`);

  // Marking the same day again replaces the earlier mark.
  await pool.query(
    `INSERT INTO attendance (employee_id, date, status) VALUES ($1, $2, $3)
     ON CONFLICT (employee_id, date) DO UPDATE SET status = EXCLUDED.status`,
    [employeeId, date, status],
  );
  res.json({ ok: true });
});
