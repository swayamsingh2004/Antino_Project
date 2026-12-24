import { Router } from 'express';
import { canDecideLeave, canView } from '../access.ts';
import { todayInIndia } from '../dates.ts';
import { pool } from '../db.ts';

export const dashboardRoutes = Router();

// HR gets the whole company, a manager gets their direct reports, an employee gets only themselves.
dashboardRoutes.get('/', async (req, res) => {
  const { user } = req;
  const today = todayInIndia();

  // One row per active employee. A mark wins over leave; without either it is "not_marked".
  const people = await pool.query(
    `SELECT e.id, e.manager_id,
       CASE WHEN a.status IS NOT NULL THEN a.status
            WHEN EXISTS (SELECT 1 FROM leave_requests l WHERE l.employee_id = e.id AND l.status = 'approved'
                         AND $1 BETWEEN l.start_date AND l.end_date) THEN 'on_leave'
            ELSE 'not_marked' END AS status
     FROM employees e LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = $1
     WHERE e.active`,
    [today],
  );
  const pending = await pool.query(
    `SELECT e.id, e.manager_id FROM leave_requests l JOIN employees e ON e.id = l.employee_id
     WHERE l.status = 'pending'`,
  );
  const holiday = await pool.query('SELECT name FROM holidays WHERE date = $1', [today]);

  const visible = people.rows.filter((person) => canView(user, person));
  // A manager's team does not include the manager.
  const group = user.role === 'manager' ? visible.filter((person) => person.id !== user.id) : visible;

  const attendance = { present: 0, half_day: 0, absent: 0, on_leave: 0, not_marked: 0 };
  for (const person of group) attendance[person.status as keyof typeof attendance]++;

  res.json({
    today,
    holiday: holiday.rows[0]?.name ?? null,
    headcount: group.length,
    attendance,
    pending_approvals: pending.rows.filter((owner) => canDecideLeave(user, owner)).length,
    my_pending: pending.rows.filter((owner) => owner.id === user.id).length,
    my_status: visible.find((person) => person.id === user.id)!.status,
  });
});
