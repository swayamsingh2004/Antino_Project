import { useEffect, useState, type FormEvent } from 'react';
import { api, roleNames, showDate, type Employee, type User } from '../api.ts';

export function MyDetails({ user }: { user: User }) {
  const [me, setMe] = useState<Employee | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api<Employee>(`/employees/${user.id}`).then(setMe, (problem) => setError(problem.message));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      await api(`/employees/${user.id}/contact`, 'PUT', { phone: me!.phone, address: me!.address });
      setMessage('Your contact details were saved.');
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  return (
    <section>
      <h1>My details</h1>
      {message && <p className="success" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {me && (
        <div className="columns">
          <form className="card" onSubmit={save}>
            <h2>Contact details</h2>
            <label>Phone<input type="tel" value={me.phone} onChange={(e) => setMe({ ...me, phone: e.target.value })} /></label>
            <label>Address<input value={me.address} onChange={(e) => setMe({ ...me, address: e.target.value })} /></label>
            <button className="primary">Save</button>
          </form>
          <div className="card">
            <h2>Work details</h2>
            <table>
              <tbody>
                <tr><th>Employee code</th><td>{me.employee_code}</td></tr>
                <tr><th>Email</th><td>{me.email}</td></tr>
                <tr><th>Department</th><td>{me.department}</td></tr>
                <tr><th>Job title</th><td>{me.job_title}</td></tr>
                <tr><th>Role</th><td>{roleNames[me.role]}</td></tr>
                <tr><th>Manager</th><td>{me.manager_name ?? 'None'}</td></tr>
                <tr><th>Joined</th><td>{showDate(me.join_date)}</td></tr>
              </tbody>
            </table>
            <p className="muted">Only HR can change these.</p>
          </div>
        </div>
      )}
    </section>
  );
}
