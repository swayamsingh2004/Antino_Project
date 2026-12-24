import { useEffect, useState } from 'react';
import { api, roleNames, type User } from './api.ts';
import { Employees } from './pages/Employees.tsx';
import { Login } from './pages/Login.tsx';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadUser() {
    // An error here only means nobody is logged in.
    setUser(await api<User>('/me').catch(() => null));
    setLoading(false);
  }

  async function logout() {
    await api('/logout', 'POST');
    setUser(null);
  }

  useEffect(() => {
    loadUser();
  }, []);

  if (loading) return <p className="center">Loading…</p>;
  if (!user) return <Login onLogin={loadUser} />;

  return (
    <>
      <header>
        <strong>Northwind Labs HR</strong>
        <span className="who">
          {user.name} ({roleNames[user.role]})
        </span>
        <button onClick={logout}>Log out</button>
      </header>
      <main>
        <Employees />
      </main>
    </>
  );
}
