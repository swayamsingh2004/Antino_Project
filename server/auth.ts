import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from './db.ts';

export type Role = 'hr_admin' | 'manager' | 'employee';
export type User = { id: number; name: string; email: string; role: Role };

declare global {
  namespace Express {
    interface Request {
      user: User; // set by requireUser
    }
  }
}

const SECRET = process.env.JWT_SECRET || randomBytes(32).toString('hex');
const COOKIE = 'session';
const EIGHT_HOURS = 8 * 60 * 60; // seconds

const loginBody = z.object({
  email: z.string('Enter your email').trim().toLowerCase().min(1, 'Enter your email'),
  password: z.string('Enter your password').min(1, 'Enter your password'),
});

export const authRoutes = Router();

authRoutes.post('/login', async (req, res) => {
  const { email, password } = loginBody.parse(req.body);
  const { rows } = await pool.query('SELECT id, active, password_hash FROM employees WHERE email = $1', [email]);
  const found = rows[0];

  if (!found || !(await bcrypt.compare(password, found.password_hash))) {
    res.status(401).json({ error: 'Wrong email or password' });
    return;
  }
  if (!found.active) {
    res.status(403).json({ error: 'This account is deactivated. Please contact HR.' });
    return;
  }

  // The token holds only the user id. The role is read from the database each time.
  const token = jwt.sign({}, SECRET, { subject: String(found.id), expiresIn: EIGHT_HOURS });
  res.cookie(COOKIE, token, {
    httpOnly: true, // page scripts cannot read it
    sameSite: 'strict', // other websites cannot send it
    secure: req.secure, // HTTPS only when the site itself is on HTTPS
    maxAge: EIGHT_HOURS * 1000,
  });
  res.json({ ok: true });
});

authRoutes.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE);
  res.json({ ok: true });
});

function readUserId(token: unknown): number | null {
  try {
    return Number(jwt.verify(String(token), SECRET, { algorithms: ['HS256'] }).sub);
  } catch {
    return null; // missing, expired or tampered with
  }
}

/** Guards every route after it. Loads the user fresh, so deactivation and role changes apply at once. */
export async function requireUser(req: Request, res: Response, next: NextFunction) {
  const id = readUserId(req.cookies[COOKIE]);
  const { rows } = await pool.query(
    'SELECT id, name, email, role FROM employees WHERE id = $1 AND active', [id],
  );
  if (!rows[0]) {
    res.status(401).json({ error: 'Please log in' });
    return;
  }
  req.user = rows[0];
  next();
}
