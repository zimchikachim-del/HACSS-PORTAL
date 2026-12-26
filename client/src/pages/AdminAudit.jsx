import React, { useCallback, useEffect, useState } from 'react';
import { Link } from '../router.jsx';
import { api, fmtDateTime } from '../api';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { ErrorMessage, Field, Spinner } from '../components/ui.jsx';

export default function AdminAudit() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/audit');
      setRows(res.audit || []);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const needle = filter.trim().toLowerCase();
  const visible = (rows || []).filter((r) => {
    if (!needle) return true;
    return [r.action, r.actor_name, r.actor_role, String(r.application_id || ''), String(r.student_id || ''), r.detail]
      .some((v) => String(v || '').toLowerCase().includes(needle));
  });

  return (
    <DashboardLayout title="Audit trail" subtitle="Record of admission decisions, account actions and document access (most recent 200 entries)">
      <div className="card">
        <Field label="Filter entries" htmlFor="auditFilter" hint="action, staff name or application id">
          <input id="auditFilter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="e.g. application_status_approved" />
        </Field>
      </div>

      {error ? <ErrorMessage error={error} /> : null}
      {!rows ? <Spinner label="Loading audit trail…" /> : null}

      {rows ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: 'none' }}>
            {visible.length ? (
              <table>
                <thead>
                  <tr><th>When</th><th>Action</th><th>Actor</th><th>Application</th><th>Details</th></tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id}>
                      <td className="tiny">{fmtDateTime(r.created_at)}</td>
                      <td><span className="code">{r.action}</span></td>
                      <td>{r.actor_name}<div className="tiny muted" style={{ textTransform: 'capitalize' }}>{r.actor_role}</div></td>
                      <td>
                        {r.application_id ? <Link className="link-btn" to={`/admin/applications/${r.application_id}`}>#{r.application_id}</Link> : '—'}
                        {r.student_id ? <div className="tiny muted">student #{r.student_id}</div> : null}
                      </td>
                      <td className="tiny muted" style={{ maxWidth: 360, wordBreak: 'break-word' }}>{r.detail || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted" style={{ padding: '1.4rem' }}>No audit entries match this filter.</p>
            )}
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
