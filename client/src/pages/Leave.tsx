import { useEffect, useState, type FormEvent } from 'react';
import { api, showDate, type LeaveRequest, type User } from '../api.ts';

type Balance = { credited: number; booked: number; available: number };
type Balances = { casual: Balance; sick: Balance };

export function Leave({ user }: { user: User }) {
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [form, setForm] = useState({ type: 'casual', startDate: user.today, endDate: user.today, reason: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadRequests = async () => setRequests(await api<LeaveRequest[]>('/leave'));
  // The balance depends on when the leave starts, so it follows the start date in the form.
  const loadBalances = async () => {
    if (form.startDate) setBalances(await api<Balances>(`/leave/balance?date=${form.startDate}`));
  };
  const showProblem = (problem: Error) => setError(problem.message);

  useEffect(() => {
    loadRequests().catch(showProblem);
  }, []);
  useEffect(() => {
    // Ignore half-typed years such as 0002.
    if (form.startDate >= '1950') loadBalances().catch(showProblem);
  }, [form.startDate]);

  /** Runs one change, shows its result, then reloads what is on screen. */
  async function run(change: () => Promise<string>) {
    setMessage('');
    setError('');
    try {
      setMessage(await change());
      await Promise.all([loadRequests(), loadBalances()]);
    } catch (problem) {
      showProblem(problem as Error);
    }
  }

  function apply(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      const { days } = await api<LeaveRequest>('/leave', 'POST', form);
      return `Request sent for ${days} working ${days === 1 ? 'day' : 'days'}.`;
    });
  }

  const act = (request: LeaveRequest, action: 'approve' | 'reject' | 'cancel', done: string) =>
    run(async () => {
      await api(`/leave/${request.id}/${action}`, 'POST');
      return `${request.employee_name}'s request was ${done}.`;
    });

  const table = (title: string, rows: LeaveRequest[], empty: string) => (
    <div className="card scroll">
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <table>
          <thead>
            <tr><th>Name</th><th>Type</th><th>From</th><th>To</th><th>Days</th><th>Reason</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.employee_name}</td>
                <td>{r.type === 'casual' ? 'Casual' : 'Sick'}</td>
                <td>{showDate(r.start_date)}</td>
                <td>{showDate(r.end_date)}</td>
                <td>{r.days}</td>
                <td className="wrap">{r.reason}</td>
                <td>
                  <span className={`tag ${r.status}`}>{r.status}</span>
                  {r.decided_by_name && <span className="muted"> by {r.decided_by_name}</span>}
                </td>
                <td className="row">
                  {r.can_decide && <button className="primary" onClick={() => act(r, 'approve', 'approved')}>Approve</button>}
                  {r.can_decide && <button onClick={() => act(r, 'reject', 'rejected')}>Reject</button>}
                  {r.can_cancel && <button onClick={() => act(r, 'cancel', 'cancelled')}>Cancel</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  const others = requests.filter((r) => r.employee_id !== user.id);

  return (
    <section>
      <h1>Leave</h1>
      {message && <p className="success" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="columns">
        <form className="card" onSubmit={apply}>
          <h2>Apply for leave</h2>
          <label>
            Type
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="casual">Casual</option>
              <option value="sick">Sick</option>
            </select>
          </label>
          <label>
            First day
            <input type="date" value={form.startDate} required
              onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </label>
          <label>
            Last day
            <input type="date" value={form.endDate} required
              onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </label>
          <label>
            Reason (optional)
            <input value={form.reason} maxLength={500} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </label>
          <p className="muted">Full days only. Weekends and holidays are not counted.</p>
          <button className="primary">Send request</button>
        </form>
        <div className="card">
          <h2>My balance for leave starting {form.startDate >= '1950' ? showDate(form.startDate) : '…'}</h2>
          {balances && (
            <table>
              <thead><tr><th>Type</th><th>Credited</th><th>Booked</th><th>Available</th></tr></thead>
              <tbody>
                {(['casual', 'sick'] as const).map((type) => (
                  <tr key={type}>
                    <td>{type === 'casual' ? 'Casual' : 'Sick'}</td>
                    <td>{balances[type].credited}</td>
                    <td>{balances[type].booked}</td>
                    <td><strong>{balances[type].available}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="muted">
            Booked includes pending and approved days for the whole year. Casual leave grows by one day each month.
          </p>
        </div>
      </div>
      {user.role !== 'employee' && table('Waiting for your decision', others.filter((r) => r.can_decide), 'Nothing to approve.')}
      {table('My requests', requests.filter((r) => r.employee_id === user.id), 'You have no leave requests.')}
      {user.role !== 'employee' &&
        table(user.role === 'hr_admin' ? 'All other requests' : 'Team requests', others.filter((r) => !r.can_decide), 'No other requests.')}
    </section>
  );
}
