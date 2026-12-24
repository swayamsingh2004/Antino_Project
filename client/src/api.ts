export type Role = 'hr_admin' | 'manager' | 'employee';
export type User = { id: number; name: string; email: string; role: Role; today: string };

export type Employee = {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  department: string;
  job_title: string;
  role: Role;
  manager_id: number | null;
  manager_name: string | null;
  join_date: string;
  active: boolean;
};

export type LeaveRequest = {
  id: number;
  employee_id: number;
  employee_name: string;
  type: 'casual' | 'sick';
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  decided_by_name: string | null;
  can_decide: boolean;
  can_cancel: boolean;
};

export const roleNames = { hr_admin: 'HR admin', manager: 'Manager', employee: 'Employee' };
export const statusNames: Record<string, string> = {
  present: 'Present',
  half_day: 'Half day',
  absent: 'Absent',
  on_leave: 'On leave',
  not_marked: 'Not marked',
};

/** Calls the server. If the server refuses, throws an Error holding the server's message. */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({ error: 'The server did not respond properly' }));
  if (!response.ok) {
    // The session ended or the account was deactivated: reload, which shows the login page.
    if (response.status === 401 && path !== '/me' && path !== '/login') location.reload();
    throw new Error(data.error);
  }
  return data;
}

/** '2026-12-24' becomes 'Thu, 24 Dec 2026'. Always in UTC, so the day cannot shift. */
export function showDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
}
