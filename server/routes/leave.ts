import { Router } from 'express';
import { z } from 'zod';
import { canDecideLeave, canView } from '../access.ts';
import { todayInIndia } from '../dates.ts';
import { pool } from '../db.ts';
import { applyForLeave, cancelLeave, decideLeave, getBalance, whyCannotCancel } from '../leaveService.ts';
import { dateField, idParam } from '../validation.ts';

export const leaveRoutes = Router();

const applyBody = z.object({
  type: z.enum(['casual', 'sick'], 'Choose casual or sick leave'),
  startDate: dateField('first day'),
  endDate: dateField('last day'),
  reason: z.string().trim().max(500, 'The reason can be at most 500 characters').default(''),
});

// Everyone's own requests, plus the team's for a manager and all for HR.
leaveRoutes.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT l.id, l.employee_id, l.type, l.start_date, l.end_date, l.days, l.reason, l.status,
            e.name AS employee_name, e.manager_id, d.name AS decided_by_name
     FROM leave_requests l
     JOIN employees e ON e.id = l.employee_id
     LEFT JOIN employees d ON d.id = l.decided_by
     ORDER BY l.start_date DESC, l.id DESC`,
  );
  const today = todayInIndia();
  const visible = rows
    .map((request) => ({ request, owner: { id: request.employee_id, manager_id: request.manager_id } }))
    .filter(({ owner }) => canView(req.user, owner));

  // The two flags only decide which buttons to show. The service checks again on every action.
  res.json(
    visible.map(({ request, owner }) => ({
      ...request,
      can_decide: request.status === 'pending' && canDecideLeave(req.user, owner),
      can_cancel: whyCannotCancel(req.user, request, today) === null,
    })),
  );
});

// The logged-in user's own balance on a given date.
leaveRoutes.get('/balance', async (req, res) => {
  const { date } = z.object({ date: dateField('date') }).parse(req.query);
  res.json({
    casual: await getBalance(req.user.id, 'casual', date),
    sick: await getBalance(req.user.id, 'sick', date),
  });
});

leaveRoutes.post('/', async (req, res) => {
  const request = await applyForLeave(req.user.id, applyBody.parse(req.body));
  res.status(201).json(request);
});

leaveRoutes.post('/:id/approve', async (req, res) => {
  res.json(await decideLeave(req.user, idParam.parse(req.params.id), 'approved'));
});

leaveRoutes.post('/:id/reject', async (req, res) => {
  res.json(await decideLeave(req.user, idParam.parse(req.params.id), 'rejected'));
});

leaveRoutes.post('/:id/cancel', async (req, res) => {
  res.json(await cancelLeave(req.user, idParam.parse(req.params.id)));
});
