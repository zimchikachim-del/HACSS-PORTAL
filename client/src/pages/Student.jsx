import React, { useCallback, useEffect, useState } from 'react';
import { api, fmtBytes, fmtDate, fmtDateTime } from '../api';
import { useAuth } from '../auth.jsx';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { Alert, ErrorMessage, KV, Spinner, StatusBadge } from '../components/ui.jsx';

export default function Student() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/api/student/overview');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const reg = data?.registration || { status: 'in_progress' };
  const submitted = reg.status === 'submitted';

  return (
    <DashboardLayout title="Student Portal" subtitle={`Welcome, ${user?.full_name || 'student'}`}>
      {error ? <ErrorMessage error={error} /> : null}
      {!data ? <Spinner label="Loading your portal…" /> : null}

      {data ? (
        <>
          {!submitted ? (
            <Alert kind="info">
              Your school registration is still in progress. Your parent or guardian completes the online registration
              from the parent portal; once it is submitted it will appear here.
            </Alert>
          ) : (
            <Alert kind="ok">
              Your school registration has been submitted ({fmtDateTime(reg.submitted_at)}). A confirmation slip is
              available from your parent or guardian&apos;s account.
            </Alert>
          )}

          <div className="card">
            <div className="row-between">
              <div>
                <p className="eyebrow" style={{ marginBottom: '.2rem' }}>Enrolled student</p>
                <h2 style={{ margin: 0 }}>{data.student.full_name}</h2>
                <p className="small muted">{data.student.class_name} · Admission {data.student.admission_number}</p>
              </div>
              <StatusBadge status={reg.status || 'in_progress'} />
            </div>
            <KV
              items={[
                ['Admission number', data.student.admission_number],
                ['Class', data.student.class_name],
                ['Date of birth', fmtDate(data.student.dob)],
                ['Gender', data.student.gender],
                ['Enrolled on', fmtDate(data.student.created_at)],
                ['Application reference', data.application?.ref || '—'],
              ]}
            />
          </div>

          <div className="card">
            <h3>Registration</h3>
            <KV
              items={[
                ['Status', submitted ? 'Submitted' : 'In progress'],
                ['Submitted at', reg.submitted_at ? fmtDateTime(reg.submitted_at) : '—'],
                ['Class confirmed', reg.class_confirmed ? data.student.class_name : 'Pending'],
                ['State of origin', reg.state_of_origin || '—'],
                ['Nationality', reg.nationality || '—'],
                ['Emergency contact', reg.emergency_name ? `${reg.emergency_name} (${reg.emergency_relationship || '—'})` : '—'],
                ['Emergency phone', reg.emergency_phone || '—'],
                ['Previous school', reg.prev_school_name || '—'],
              ]}
            />
          </div>

          <div className="card">
            <h3>Parent / guardian</h3>
            <KV
              items={[
                ['Name', data.parent?.full_name || '—'],
                ['Phone', data.parent?.phone || '—'],
                ['Email', data.parent?.email || '—'],
              ]}
            />
          </div>

          <div className="card">
            <h3>Your registration documents</h3>
            {data.documents?.length ? (
              <ul className="doc-list">
                {data.documents.map((d) => (
                  <li key={d.id} className="doc-item">
                    <span><strong>{d.label_text || d.label}</strong> — {d.filename} <span className="tiny muted">({fmtBytes(d.size)})</span></span>
                    <span className="tiny muted">{fmtDateTime(d.uploaded_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">No documents have been uploaded yet.</p>
            )}
          </div>
        </>
      ) : null}
    </DashboardLayout>
  );
}
