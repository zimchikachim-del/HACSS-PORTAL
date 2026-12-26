import React, { useCallback, useEffect, useState } from 'react';
import { Link } from '../router.jsx';
import { api, fmtDate } from '../api';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { ErrorMessage, Field, Spinner, StatusBadge } from '../components/ui.jsx';

export default function AdminRegistrations({ basePath = '/admin' }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/admin/registrations');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = (data?.registrations || []).filter((r) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return [r.full_name, r.admission_number, r.class_name, r.parent_email].some((v) => String(v || '').toLowerCase().includes(needle));
  });

  const submitted = (data?.registrations || []).filter((r) => r.registration_status === 'submitted').length;
  const inProgress = (data?.registrations || []).length - submitted;

  return (
    <DashboardLayout title="Registrations" subtitle="Students admitted and completing online school registration">
      <div className="stat-strip">
        <div className="kpi"><span>Admitted students</span><strong>{data ? data.registrations.length : '—'}</strong></div>
        <div className="kpi"><span>Registration submitted</span><strong>{data ? submitted : '—'}</strong></div>
        <div className="kpi"><span>Registration in progress</span><strong>{data ? inProgress : '—'}</strong></div>
        <div className="kpi"><span>Awaiting parent activation</span><strong>{data ? data.registrations.filter((r) => !r.parent_active).length : '—'}</strong></div>
      </div>

      <div className="card">
        <Field label="Search students" htmlFor="regSearch">
          <input id="regSearch" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, admission number or class" />
        </Field>
      </div>

      {error ? <ErrorMessage error={error} /> : null}
      {loading && !data ? <Spinner label="Loading registrations…" /> : null}

      {data ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: 'none' }}>
            {rows.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Admission no.</th>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Parent / guardian</th>
                    <th>Registration</th>
                    <th>Docs</th>
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.student_id}>
                      <td><span className="code">{r.admission_number}</span></td>
                      <td><strong>{r.full_name}</strong><div className="tiny muted">{r.gender} · {fmtDate(r.dob)}</div></td>
                      <td>{r.class_name}</td>
                      <td>{r.parent_email}<div className="tiny muted">{r.parent_phone} · {r.parent_active ? 'Parent account active' : 'Activation pending'}</div></td>
                      <td>
                        <StatusBadge status={r.registration_status || 'in_progress'} />
                        {r.submitted_at ? <div className="tiny muted">Submitted {fmtDate(r.submitted_at)}</div> : null}
                      </td>
                      <td>{r.document_count}</td>
                      <td><Link className="btn btn-sm" to={`${basePath}/registrations/${r.student_id}`}>View</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted" style={{ padding: '1.4rem' }}>No students found. Students appear here only after an application is approved.</p>
            )}
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
