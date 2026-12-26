import React, { useState } from 'react';
import { Link, useRouter } from '../router.jsx';
import { api } from '../api';
import { useAuth, homeForRole } from '../auth.jsx';
import { Alert, Field } from '../components/ui.jsx';
import SiteLayout from '../components/SiteLayout.jsx';

export default function Login() {
  const { path, navigate } = useRouter();
  const { setUser } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const next = new URLSearchParams(path.split('?')[1] || '').get('next');

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await api.post('/api/auth/login', { identifier, password });
      setUser(data.user);
      const home = homeForRole(data.user.role);
      const allowedPrefix = { admin: '/admin', teacher: '/admin', parent: '/parent', student: '/student' }[data.user.role];
      const target = next && next.startsWith(allowedPrefix) ? next : home;
      navigate(target, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SiteLayout>
      <main className="auth-wrap">
        <div className="card card-lg auth-card">
          <p className="eyebrow">HACSS Portal</p>
          <h1>Sign in</h1>
          <p className="small muted">
            Administrators, teaching staff, parents and students sign in here. Parents use their email address; students
            use the username issued in their activation message; staff use their staff username.
          </p>
          {error ? <Alert kind="error">{error.message}</Alert> : null}
          <form onSubmit={onSubmit} noValidate>
            <Field label="Username or email" htmlFor="identifier">
              <input id="identifier" name="identifier" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
            </Field>
            <Field label="Password" htmlFor="password">
              <input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            <button type="submit" className="btn btn-block btn-lg" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <p className="small muted mt-2">
            Not activated yet? Open the activation link sent to you after admission approval. <Link to="/track">Track an application</Link> · <Link to="/apply">Apply for admission</Link>
          </p>
        </div>
      </main>
    </SiteLayout>
  );
}
