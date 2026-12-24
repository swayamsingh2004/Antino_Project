import type { User } from './auth.ts';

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
