import { useEffect, useState } from 'react';
import { api, showDate, statusNames, type User } from '../api.ts';

type Summary = {
  today: string;
  holiday: string | null;
  headcount: number;
  attendance: Record<string, number>;
  pending_approvals: number;
  my_pending: number;
  my_status: string;
};

export function Dashboard({ user }: { user: User }) {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState('');

  const load = () => api<Summary>('/dashboard').then(setData, (problem) => setError(problem.message));
  useEffect(() => {
    load();
  }, []);

  async function mark(status: string) {
    setError('');
    try {
      await api(`/attendance/${user.id}/${data!.today}`, 'PUT', { status });
      await load();
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p>Loading…</p>;
  const leads = user.role !== 'employee';

  return (
    <section>
      <h1>{showDate(data.today)}{data.holiday && `: ${data.holiday}`}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="tiles">
        {leads && (
          <>
            <div className="card">
              <h2>{user.role === 'hr_admin' ? 'Headcount' : 'Team headcount'}</h2>
              <p className="big">{data.headcount}</p>
              <p className="muted">Active employees</p>
            </div>
            <div className="card">
              <h2>Pending approvals</h2>
              <p className="big">{data.pending_approvals}</p>
              <a href="#leave">Review leave requests</a>
            </div>
          </>
        )}
        <div className="card">
          <h2>My pending leave</h2>
          <p className="big">{data.my_pending}</p>
          <a href="#leave">See my leave</a>
        </div>
        <div className="card">
          <h2>My attendance today</h2>
          <p className="big">{statusNames[data.my_status]}</p>
          <div className="row">
            {['present', 'half_day', 'absent'].map((status) => (
              <button key={status} disabled={data.my_status === status} onClick={() => mark(status)}>
                {statusNames[status]}
              </button>
            ))}
          </div>
        </div>
      </div>
      {leads && (
        <div className="card">
          <h2>{user.role === 'hr_admin' ? "Today's attendance" : "My team's attendance today"}</h2>
          <div className="counts">
            {Object.entries(data.attendance).map(([status, count]) => (
              <div key={status}><span className="big">{count}</span> {statusNames[status]}</div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
