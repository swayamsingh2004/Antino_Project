import { Router } from 'express';
import { z } from 'zod';
import { canView } from '../access.ts';
import { pool } from '../db.ts';

export const employeeRoutes = Router();

// Listed one by one so that password_hash can never be sent to the browser.
const FIELDS = `e.id, e.employee_code, e.name, e.email, e.phone, e.address, e.department, e.job_title,
  e.role, e.manager_id, m.name AS manager_name, e.join_date, e.active`;

const idParam = z.coerce.number('Employee id must be a number').int().positive().max(2147483647);

employeeRoutes.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${FIELDS} FROM employees e LEFT JOIN employees m ON m.id = e.manager_id ORDER BY e.name`,
  );
  res.json(rows.filter((employee) => canView(req.user, employee)));
});

employeeRoutes.get('/:id', async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { rows } = await pool.query(
    `SELECT ${FIELDS} FROM employees e LEFT JOIN employees m ON m.id = e.manager_id WHERE e.id = $1`, [id],
  );
  if (!rows[0]) {
    res.status(404).json({ error: 'Employee not found' });
    return;
  }
  if (!canView(req.user, rows[0])) {
    res.status(403).json({ error: 'You do not have access to this employee' });
    return;
  }
  res.json(rows[0]);
});
