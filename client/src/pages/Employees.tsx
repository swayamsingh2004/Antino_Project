import { useEffect, useState, type FormEvent } from 'react';
import { api, roleNames, type Employee, type User } from '../api.ts';

const blank = {
  employee_code: '', name: '', email: '', phone: '', address: '', department: '', job_title: '',
  role: 'employee', manager_id: null as number | null, join_date: '', password: '',
};
type Form = typeof blank & { id?: number };

const textFields = [
  ['employee_code', 'Employee code', 'text'], ['name', 'Name', 'text'], ['email', 'Email', 'email'],
  ['phone', 'Phone', 'tel'], ['address', 'Address', 'text'], ['department', 'Department', 'text'],
  ['job_title', 'Job title', 'text'], ['join_date', 'Joining date', 'date'],
] as const;

/** HR can change people here. Managers see the same list, limited by the server to their team. */
export function Employees({ user }: { user: User }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<Form | null>(null); // null = the form is closed
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const isHr = user.role === 'hr_admin';

  const load = async () => setEmployees(await api<Employee[]>('/employees'));
  useEffect(() => {
    load().catch((problem) => setError(problem.message));
  }, []);

  async function run(change: () => Promise<unknown>, done: string) {
    setMessage('');
    setError('');
    try {
      await change();
      await load();
      setForm(null);
      setMessage(done);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const { id, ...details } = form!;
    run(
      () => (id ? api(`/employees/${id}`, 'PUT', details) : api('/employees', 'POST', details)),
      `${details.name} was ${id ? 'updated' : 'added'}.`,
    );
  }

  function toggleActive(employee: Employee) {
    const word = employee.active ? 'deactivate' : 'reactivate';
    if (!confirm(`Do you want to ${word} ${employee.name}?`)) return;
    run(() => api(`/employees/${employee.id}/active`, 'PUT', { active: !employee.active }), `${employee.name} was ${word}d.`);
  }

  function open(next: Form) {
    setMessage('');
    setError('');
    setForm(next);
    window.scrollTo(0, 0);
  }

  const words = search.trim().toLowerCase();
  const found = employees.filter((e) =>
    [e.name, e.email, e.employee_code, e.department, e.job_title].some((value) => value.toLowerCase().includes(words)),
  );
  // The current manager stays in the list even if they are deactivated.
  const managers = employees.filter(
    (e) => e.id !== form?.id && ((e.active && e.role !== 'employee') || e.id === form?.manager_id),
  );

  return (
    <section>
      <h1>{isHr ? 'Employees' : 'My team'}</h1>
      {message && <p className="success" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {form && (
        <form className="card" onSubmit={save}>
          <h2>{form.id ? 'Edit employee' : 'Add employee'}</h2>
          <div className="fields">
            {textFields.map(([key, label, type]) => (
              <label key={key}>
                {label}
                <input type={type} value={form[key]} required={key !== 'phone' && key !== 'address'}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </label>
            ))}
            <label>
              Role
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>
              Manager
              <select value={form.manager_id ?? ''}
                onChange={(e) => setForm({ ...form, manager_id: e.target.value ? Number(e.target.value) : null })}>
                <option value="">None</option>
                {managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
              </select>
            </label>
            {!form.id && (
              <label>
                First password
                <input type="password" autoComplete="new-password" minLength={8} required value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </label>
            )}
          </div>
          <div className="row">
            <button className="primary">Save</button>
            <button type="button" onClick={() => setForm(null)}>Close</button>
          </div>
        </form>
      )}

      <div className="row toolbar">
        <input type="search" aria-label="Search employees" placeholder="Search name, email, code or department"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        {isHr && <button className="primary" onClick={() => open(blank)}>Add employee</button>}
        <span className="muted">{found.length} shown</span>
      </div>
      <div className="card scroll">
        <table>
          <thead>
            <tr>
              <th>Code</th><th>Name</th><th>Department</th><th>Role</th><th>Manager</th><th>Joined</th><th>Status</th>
              {isHr && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {found.map((e) => (
              <tr key={e.id}>
                <td>{e.employee_code}</td>
                <td>{e.name}<br /><span className="muted">{e.email}</span></td>
                <td>{e.department}<br /><span className="muted">{e.job_title}</span></td>
                <td>{roleNames[e.role]}</td>
                <td>{e.manager_name ?? 'None'}</td>
                <td>{e.join_date}</td>
                <td>{e.active ? 'Active' : 'Deactivated'}</td>
                {isHr && (
                  <td className="row">
                    <button onClick={() => open({ ...e, password: '' })}>Edit</button>
                    <button onClick={() => toggleActive(e)}>{e.active ? 'Deactivate' : 'Reactivate'}</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
