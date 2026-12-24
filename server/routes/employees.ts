import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { canView } from '../access.ts';
import { pool } from '../db.ts';
import { addEmployee, setActive, updateEmployee } from '../employeeService.ts';
import { HttpError } from '../errors.ts';
import { dateField, idParam } from '../validation.ts';

export const employeeRoutes = Router();

// Listed one by one so that password_hash can never be sent to the browser.
const SELECT_EMPLOYEES = `SELECT e.id, e.employee_code, e.name, e.email, e.phone, e.address, e.department,
    e.job_title, e.role, e.manager_id, m.name AS manager_name, e.join_date, e.active
  FROM employees e LEFT JOIN employees m ON m.id = e.manager_id`;

const required = (label: string) => z.string(`Enter the ${label}`).trim().min(1, `Enter the ${label}`)
  .max(100, `The ${label} can be at most 100 characters`);

const contactFields = {
  phone: z.string('Enter the phone number').trim()
    .regex(/^(\+?[0-9 -]{7,20})?$/, 'Enter a valid phone number, using digits, spaces and dashes'),
  address: z.string('Enter the address').trim().max(300, 'The address can be at most 300 characters'),
};

// strictObject refuses extra fields, so an employee who sends "role" gets an error.
const contactBody = z.strictObject(contactFields, 'You can change only your phone and address');

const employeeBody = z.object({
  ...contactFields,
  employee_code: required('employee code'),
  name: required('name'),
  email: z.string('Enter the email').trim().toLowerCase().pipe(z.email('Enter a valid email')),
  department: required('department'),
  job_title: required('job title'),
  role: z.enum(['hr_admin', 'manager', 'employee'], 'Choose a role'),
  manager_id: idParam.nullable(),
  join_date: dateField,
});

const passwordBody = z.object({
  password: z.string('Enter a password').min(8, 'The password needs at least 8 characters')
    .max(72, 'The password can be at most 72 characters'),
});

function requireHr(req: Request, _res: Response, next: NextFunction) {
  if (req.user.role !== 'hr_admin') throw new HttpError(403, 'Only HR can do this');
  next();
}

employeeRoutes.get('/', async (req, res) => {
  const { rows } = await pool.query(`${SELECT_EMPLOYEES} ORDER BY e.name`);
  res.json(rows.filter((employee) => canView(req.user, employee)));
});

employeeRoutes.get('/:id', async (req, res) => {
  const { rows } = await pool.query(`${SELECT_EMPLOYEES} WHERE e.id = $1`, [idParam.parse(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, 'Employee not found');
  if (!canView(req.user, rows[0])) throw new HttpError(403, 'You do not have access to this employee');
  res.json(rows[0]);
});

employeeRoutes.post('/', requireHr, async (req, res) => {
  const details = employeeBody.parse(req.body);
  const { password } = passwordBody.parse(req.body);
  res.status(201).json({ id: await addEmployee(details, password) });
});

employeeRoutes.put('/:id', requireHr, async (req, res) => {
  await updateEmployee(idParam.parse(req.params.id), employeeBody.parse(req.body));
  res.json({ ok: true });
});

employeeRoutes.put('/:id/active', requireHr, async (req, res) => {
  const { active } = z.object({ active: z.boolean('Active must be true or false') }).parse(req.body);
  await setActive(idParam.parse(req.params.id), active);
  res.json({ ok: true });
});

// People can change their own phone and address, and nothing else.
employeeRoutes.put('/:id/contact', async (req, res) => {
  if (idParam.parse(req.params.id) !== req.user.id) throw new HttpError(403, 'You can edit only your own details');
  const { phone, address } = contactBody.parse(req.body);
  await pool.query('UPDATE employees SET phone = $1, address = $2 WHERE id = $3', [phone, address, req.user.id]);
  res.json({ ok: true });
});
