import { useState, type FormEvent } from 'react';
import { api } from '../api.ts';

export function Login({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      await api('/login', 'POST', { email, password });
      onLogin();
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  return (
    <form className="card login" onSubmit={submit}>
      <h1>Northwind Labs HR</h1>
      <label>
        Email
        <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label>
        Password
        <input type="password" autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} required />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary">Log in</button>
    </form>
  );
}
