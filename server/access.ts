import type { NextFunction, Request, Response } from 'express';
import type { User } from './auth.ts';
import { HttpError } from './errors.ts';

/** HR sees everyone, a manager sees their direct reports, and everyone sees themselves. */
export function canView(user: User, target: { id: number; manager_id: number | null }): boolean {
  if (user.role === 'hr_admin') return true;
  if (user.id === target.id) return true;
  return user.role === 'manager' && target.manager_id === user.id;
}

/** HR and the direct manager can approve or reject leave, but never their own. */
export function canDecideLeave(user: User, owner: { id: number; manager_id: number | null }): boolean {
  return user.id !== owner.id && canView(user, owner);
}

/** Placed in front of routes that only HR may use. */
export function requireHr(req: Request, _res: Response, next: NextFunction) {
  if (req.user.role !== 'hr_admin') throw new HttpError(403, 'Only HR can do this');
  next();
}
