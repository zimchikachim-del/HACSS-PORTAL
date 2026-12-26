import React, { useCallback, useEffect, useState } from 'react';
import { api, fmtDate, fmtDateTime } from '../api';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { Alert, ErrorMessage, Field, Spinner } from '../components/ui.jsx';

const EMPTY = { role: 'teacher', full_name: '', username: '', email: '', password: '' };

export default function AdminStaff() {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState(null);
  const [formOk, setFormOk] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/users');
      setUsers(res.users || []);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    setFormOk(null);
    try {
      await api.post('/api/admin/users', { ...form, username: form.username.trim().toLowerCase(), email: form.email.trim().toLowerCase() });
      setFormOk(`Staff account created for ${form.username.trim().toLowerCase()}.`);
      setForm(EMPTY);
      await load();
    } catch (err) {
      setFormError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout title="Staff & accounts" subtitle="Administrator and teacher accounts with access to admission records">
      {error ? <ErrorMessage error={error} /> : null}

      <div className="card">
        <h3>Add staff account</h3>
        <p className="small muted">
          Administrators can review and decide on applications and view registrations. Teachers have read-only access to
          applications and documents. Parent and student accounts are created automatically only when an application is approved.
        </p>
        {formOk ? <Alert kind="ok">{formOk}</Alert> : null}
        {formError ? <Alert kind="error">{formError.message}</Alert> : null}
        <form onSubmit={create}>
          <div className="grid grid-2">
            <Field label="Role" htmlFor="role" required>
              <select id="role" value={form.role} onChange={set('role')}>
                <option value="teacher">Teacher (read-only)</option>
                <option value="admin">Administrator</option>
              </select>
            </Field>
            <Field label="Full name" htmlFor="full_name" required>
              <input id="full_name" value={form.full_name} onChange={set('full_name')} required />
            </Field>
            <Field label="Username" htmlFor="username" required>
              <input id="username" value={form.username} onChange={set('username')} autoComplete="off" required />
            </Field>
            <Field label="Email address" htmlFor="email" required>
              <input id="email" type="email" value={form.email} onChange={set('email')} required />
            </Field>
          </div>
          <Field label="Initial password" hint="minimum 10 characters; share it securely and ask the staff member to change it" htmlFor="password" required>
            <input id="password" type="password" value={form.password} onChange={set('password')} autoComplete="new-password" minLength={10} required />
          </Field>
          <button type="submit" className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create staff account'}</button>
        </form>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap" style={{ border: 'none' }}>
          {!users ? <Spinner label="Loading staff…" /> : users.length ? (
            <table>
              <thead>
                <tr><th>Username</th><th>Name</th><th>Role</th><th>Email</th><th>Status</th><th>Created</th><th>Last sign-in</th></tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><span className="code">{u.username}</span></td>
                    <td><strong>{u.full_name}</strong></td>
                    <td style={{ textTransform: 'capitalize' }}>{u.role}</td>
                    <td>{u.email || '—'}</td>
                    <td>{u.active ? 'Active' : 'Activation pending'}</td>
                    <td>{fmtDate(u.created_at)}</td>
                    <td>{u.last_login ? fmtDateTime(u.last_login) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="muted" style={{ padding: '1.4rem' }}>No staff accounts yet.</p>}
        </div>
      </div>
    </DashboardLayout>
  );
}
