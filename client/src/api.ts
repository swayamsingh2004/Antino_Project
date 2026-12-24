export type User = { id: number; name: string; email: string; role: 'hr_admin' | 'manager' | 'employee' };

export type Employee = User & {
  employee_code: string;
  phone: string;
  address: string;
  department: string;
  job_title: string;
  manager_id: number | null;
  manager_name: string | null;
  join_date: string;
  active: boolean;
};

export const roleNames = { hr_admin: 'HR admin', manager: 'Manager', employee: 'Employee' };

/** Calls the server. If the server refuses, throws an Error holding the server's message. */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({ error: 'The server did not respond properly' }));
  if (!response.ok) throw new Error(data.error);
  return data;
}
