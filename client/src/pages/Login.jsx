import ErrorNotice from '../components/ErrorNotice.jsx';
import FormField from '../components/FormField.jsx';
import { useState } from 'react';
import { apiClient } from '../services/api.js';

export default function Login({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const { token } = await apiClient()('/auth/' + (register ? 'register' : 'login'), {
        method: 'POST',
        body: fields,
      });
      onLogin(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <section className="panel">
        <h1>OpsPulse</h1>
        <h2>{register ? 'Create account' : 'Sign in'}</h2>
        <form onSubmit={submit}>
          <FormField label="Email" name="email" autoComplete="email" type="email" required />
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength="8"
            required
          />
          <ErrorNotice message={error} />
          <button disabled={busy}>{register ? 'Register' : 'Sign in'}</button>
        </form>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            setRegister(!register);
            setError('');
          }}
        >
          {register ? 'Use existing account' : 'Create account'}
        </button>
      </section>
    </main>
  );
}
