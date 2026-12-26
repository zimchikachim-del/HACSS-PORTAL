import React, { useState } from 'react';
import { Link, useRouter } from '../router.jsx';
import { api } from '../api';
import { useAuth, homeForRole } from '../auth.jsx';
import { Alert, Field } from '../components/ui.jsx';
import SiteLayout from '../components/SiteLayout.jsx';

export default function Activate() {
  const { path, navigate } = useRouter();
  const { setUser } = useAuth();
  const token = new URLSearchParams(path.split('?')[1] || '').get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    if (password.length < 8) return setFieldErrors({ password: 'Password must be at least 8 characters.' });
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return setFieldErrors({ password: 'Password must include at least one letter and one number.' });
    if (password !== confirm) return setFieldErrors({ confirm: 'Passwords do not match.' });
    setBusy(true);
    try {
      const data = await api.post('/api/auth/activate', { token, password });
      setUser(data.user);
      navigate(homeForRole(data.user.role), { replace: true });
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
          <p className="eyebrow">Account Activation</p>
          <h1>Activate your HACSS account</h1>
          {!token ? (
            <Alert kind="error">
              This activation link is incomplete. Open the exact link issued to you by the school, or contact the
              Admissions Office for a new link.
            </Alert>
          ) : (
            <>
              <p className="small muted">
                Choose a strong password to activate your account. For your security, activation links expire 14 days
                after they are issued and can only be used once.
              </p>
              {error ? <Alert kind="error">{error.message}</Alert> : null}
              <form onSubmit={onSubmit} noValidate>
                <Field label="New password" hint="At least 8 characters, with letters and numbers" error={fieldErrors.password} htmlFor="password">
                  <input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </Field>
                <Field label="Confirm password" error={fieldErrors.confirm} htmlFor="confirm">
                  <input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
                </Field>
                <button type="submit" className="btn btn-block btn-lg" disabled={busy}>{busy ? 'Activating…' : 'Activate account'}</button>
              </form>
            </>
          )}
          <p className="small muted mt-2"><Link to="/login">Back to sign in</Link></p>
        </div>
      </main>
    </SiteLayout>
  );
}
