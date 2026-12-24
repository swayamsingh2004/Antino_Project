import { useEffect, useState } from 'react';
import { api, roleNames, type User } from './api.ts';
import { Attendance } from './pages/Attendance.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { Employees } from './pages/Employees.tsx';
import { Leave } from './pages/Leave.tsx';
import { Login } from './pages/Login.tsx';
import { MyDetails } from './pages/MyDetails.tsx';
import { PolicyAssistant } from './pages/PolicyAssistant.tsx';
import { ResumeScreening } from './pages/ResumeScreening.tsx';

// The current page is kept in the address (#leave), so a refresh stays on the same page.
const currentPage = () => location.hash.slice(1) || 'dashboard';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(currentPage);

  async function loadUser() {
    // An error here only means nobody is logged in.
    setUser(await api<User>('/me').catch(() => null));
    setLoading(false);
  }

  async function logout() {
    await api('/logout', 'POST');
    location.hash = '';
    setUser(null);
  }

  useEffect(() => {
    loadUser();
    const update = () => setPage(currentPage());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  if (loading) return <p className="center">Loading…</p>;
  if (!user) return <Login onLogin={loadUser} />;

  const pages: Record<string, { label: string; view: React.ReactNode }> = {
    dashboard: { label: 'Dashboard', view: <Dashboard user={user} /> },
    leave: { label: 'Leave', view: <Leave user={user} /> },
    attendance: { label: 'Attendance', view: <Attendance user={user} /> },
    // The server limits what each role can load. This only hides a page employees do not need.
    ...(user.role !== 'employee' && { employees: { label: user.role === 'hr_admin' ? 'Employees' : 'My team', view: <Employees user={user} /> } }),
    policy: { label: 'Policy assistant (AI)', view: <PolicyAssistant /> },
    ...(user.role === 'hr_admin' && { resumes: { label: 'Resume screening (AI)', view: <ResumeScreening /> } }),
    details: { label: 'My details', view: <MyDetails user={user} /> },
  };

  return (
    <>
      <header>
        <strong>Northwind Labs HR</strong>
        <nav>
          {Object.entries(pages).map(([key, { label }]) => (
            <a key={key} href={`#${key}`} aria-current={key === page ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        <span className="who">{user.name} ({roleNames[user.role]})</span>
        <button onClick={logout}>Log out</button>
      </header>
      <main>{(pages[page] ?? pages.dashboard)!.view}</main>
      <footer className="muted">
        Pages marked (AI) use a large language model (LLM). Everything else uses plain rules.
      </footer>
    </>
  );
}
