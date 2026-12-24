import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { authRoutes, requireUser } from './auth.ts';
import { todayInIndia } from './dates.ts';
import { HttpError } from './errors.ts';
import { aiRoutes } from './routes/ai.ts';
import { attendanceRoutes } from './routes/attendance.ts';
import { dashboardRoutes } from './routes/dashboard.ts';
import { employeeRoutes } from './routes/employees.ts';
import { leaveRoutes } from './routes/leave.ts';

export const app = express();
app.set('trust proxy', 1); // a hosting proxy tells us whether the visitor used HTTPS
app.use(express.json());
app.use(cookieParser());

app.use('/api', authRoutes); // login and logout are the only open routes
app.use('/api', requireUser); // everything below needs a logged-in, active user

app.get('/api/me', (req, res) => {
  res.json({ ...req.user, today: todayInIndia() });
});
app.use('/api/employees', employeeRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// The built React app.
app.use(express.static(fileURLToPath(new URL('../dist', import.meta.url))));

// Express sends every thrown error here.
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof ZodError) {
    // "expected object" means the whole body is missing or is something else, such as a list.
    const messages = error.issues.map((issue) =>
      issue.code === 'invalid_type' && issue.expected === 'object' ? 'The request must be a JSON object' : issue.message);
    res.status(400).json({ error: [...new Set(messages)].join('. ') });
    return;
  }
  const { status, code } = error as { status?: number; code?: string };
  if (code === '22021') { // PostgreSQL cannot store the invisible "null" character
    res.status(400).json({ error: 'The text contains a character that cannot be saved' });
    return;
  }
  if (status && status >= 400 && status < 500) { // Express refused the request before our code ran
    const message = status === 413 ? 'The request is too large' : 'The request could not be understood';
    res.status(status).json({ error: message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});
