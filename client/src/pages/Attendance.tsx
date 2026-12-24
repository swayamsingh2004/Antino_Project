import { useEffect, useState } from 'react';
import { api, showDate, statusNames, type Employee, type User } from '../api.ts';

type Month = { join_date: string; days: { date: string; status: string | null; label: string }[] };

/** Moves '2026-12' by a number of months. */
function shiftMonth(month: string, by: number) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year!, number! - 1 + by, 1)).toISOString().slice(0, 7);
}

export function Attendance({ user }: { user: User }) {
  const [people, setPeople] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState(user.id);
  const [month, setMonth] = useState(user.today.slice(0, 7));
  const [data, setData] = useState<Month | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Employee[]>('/employees').then(setPeople, (problem) => setError(problem.message));
  }, []);

  useEffect(() => {
    // If the person or month changes again before this answer arrives, ignore the old answer.
    let current = true;
    setData(null);
    setError('');
    api<Month>(`/attendance/${employeeId}?month=${month}`).then(
      (result) => current && setData(result),
      (problem) => current && setError(problem.message),
    );
    return () => {
      current = false;
    };
  }, [employeeId, month]);

  async function mark(date: string, status: string) {
    setError('');
    try {
      await api(`/attendance/${employeeId}/${date}`, 'PUT', { status });
      setData(await api<Month>(`/attendance/${employeeId}?month=${month}`));
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  // The server checks this again. Here it only decides where to show the drop-down.
  const canMark = (date: string) =>
    user.role === 'hr_admin'
      ? date <= user.today && date >= data!.join_date
      : employeeId === user.id && date === user.today;

  const total = (status: string) => data?.days.filter((day) => day.status === status).length ?? 0;
  // Empty cells before the 1st, so that it lands under the right weekday. Monday comes first.
  const blanks = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  const monthName = new Date(`${month}-01T00:00:00Z`)
    .toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });

  return (
    <section>
      <h1>Attendance</h1>
      <div className="row toolbar">
        {people.length > 1 && (
          <select aria-label="Employee" value={employeeId} onChange={(e) => setEmployeeId(Number(e.target.value))}>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}{person.id === user.id && ' (me)'}{!person.active && ' (deactivated)'}
              </option>
            ))}
          </select>
        )}
        <button onClick={() => setMonth(shiftMonth(month, -1))}>Previous month</button>
        <strong>{monthName}</strong>
        <button onClick={() => setMonth(shiftMonth(month, 1))}>Next month</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {data && (
        <div className="card scroll">
          <p className="muted">
            {total('present')} present, {total('half_day')} half days, {total('absent')} absent
          </p>
          <div className="calendar">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name) => <strong key={name}>{name}</strong>)}
            {Array.from({ length: blanks }, (_, index) => <span key={index} />)}
            {data.days.map((day) => (
              <div key={day.date} className={`day ${day.status ?? ''} ${day.label ? 'labelled' : ''}`}>
                <span className={day.date === user.today ? 'today' : ''}>{Number(day.date.slice(8))}</span>
                {day.label && <small>{day.label}</small>}
                {canMark(day.date) ? (
                  <select aria-label={showDate(day.date)} value={day.status ?? ''}
                    onChange={(e) => mark(day.date, e.target.value)}>
                    <option value="" disabled>Mark…</option>
                    <option value="present">Present</option>
                    <option value="half_day">Half day</option>
                    <option value="absent">Absent</option>
                  </select>
                ) : (
                  day.status && <span>{statusNames[day.status]}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
