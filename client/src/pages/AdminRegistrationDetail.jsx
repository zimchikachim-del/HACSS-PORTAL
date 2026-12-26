import React, { useCallback, useEffect, useState } from 'react';
import { Link } from '../router.jsx';
import { api, fmtBytes, fmtDate, fmtDateTime } from '../api';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { ErrorMessage, KV, Spinner, StatusBadge } from '../components/ui.jsx';

const yn = (v) => (v ? 'Yes' : 'No');

export default function AdminRegistrationDetail({ studentId, basePath = '/admin' }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/admin/registrations/${studentId}`);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => { load(); }, [load]);

  if (loading && !data) {
    return (
      <DashboardLayout title="Registration">
        <Spinner label="Loading registration…" />
      </DashboardLayout>
    );
  }
  if (error && !data) {
    return (
      <DashboardLayout title="Registration">
        <ErrorMessage error={error} />
        <div><Link className="btn btn-ghost" to={`${basePath}/registrations`}>← Back to registrations</Link></div>
      </DashboardLayout>
    );
  }
  if (!data) return null;

  const { student, registration, documents, parent, student_user } = data;
  const reg = registration || { status: 'in_progress' };

  return (
    <DashboardLayout title="Online Registration" subtitle={`${student.full_name} · ${student.admission_number}`}>
      <div>
        <Link className="btn btn-sm btn-ghost" to={`${basePath}/registrations`}>← Back to registrations</Link>
      </div>

      <div className="card">
        <div className="row-between">
          <div>
            <p className="eyebrow" style={{ marginBottom: '.2rem' }}>Admitted student</p>
            <h2 style={{ margin: 0 }}>{student.full_name}</h2>
            <p className="small muted">{student.class_name} · Admission {student.admission_number}</p>
          </div>
          <StatusBadge status={reg.status || 'in_progress'} />
        </div>
        <KV
          items={[
            ['Admission number', student.admission_number],
            ['Assigned class', student.class_name],
            ['Date of birth', fmtDate(student.dob)],
            ['Gender', student.gender],
            ['Enrolled on', fmtDate(student.created_at)],
            ['Registration submitted', reg.submitted_at ? fmtDateTime(reg.submitted_at) : 'Not yet submitted'],
          ]}
        />
      </div>

      <div className="card">
        <h3>Linked accounts</h3>
        <KV
          items={[
            ['Parent account', `${parent?.username || '—'} · ${parent?.active ? 'Activated' : 'Activation pending'}${parent?.activation_expires && !parent.active ? ` (link expires ${fmtDate(parent.activation_expires)})` : ''}`],
            ['Parent contact', `${parent?.full_name || '—'} · ${parent?.email || '—'} · ${parent?.phone || '—'}`],
            ['Student account', `${student_user?.username || '—'} · ${student_user?.active ? 'Activated' : 'Activation pending'}`],
          ]}
        />
      </div>

      <div className="card">
        <h3>Student biodata</h3>
        <KV
          items={[
            ['Student phone', reg.student_phone || '—'],
            ['State of origin', reg.state_of_origin || '—'],
            ['Nationality', reg.nationality || '—'],
            ['Religion', reg.religion || '—'],
            ['Blood group', reg.blood_group || '—'],
            ['Medical notes / allergies', reg.allergies || '—'],
          ]}
        />
        <h3 className="mt-2">Parent information</h3>
        <KV
          items={[
            ['Parent / guardian', parent?.full_name || '—'],
            ['Email address', parent?.email || '—'],
            ['Phone number', parent?.phone || '—'],
            ['Occupation', reg.parent_occupation || '—'],
            ['Work address', reg.parent_work_address || '—'],
          ]}
        />
        <h3 className="mt-2">Emergency contact</h3>
        <KV
          items={[
            ['Contact name', reg.emergency_name || '—'],
            ['Relationship', reg.emergency_relationship || '—'],
            ['Phone number', reg.emergency_phone || '—'],
            ['Address', reg.emergency_address || '—'],
          ]}
        />
        <h3 className="mt-2">Previous school</h3>
        <KV
          items={[
            ['School name', reg.prev_school_name || '—'],
            ['School address', reg.prev_school_address || '—'],
            ['Class completed', reg.prev_class_completed || '—'],
            ['Results / summary', reg.prev_school_results || '—'],
          ]}
        />
        <h3 className="mt-2">Class confirmation &amp; declaration</h3>
        <KV
          items={[
            ['Class confirmed for', reg.class_confirmed ? student.class_name : 'Not confirmed'],
            ['Declaration signed by', reg.declaration_name || '—'],
            ['Declaration signed at', reg.declaration_at ? fmtDateTime(reg.declaration_at) : '—'],
            ['Last updated', reg.updated_at ? fmtDateTime(reg.updated_at) : '—'],
          ]}
        />
      </div>

      <div className="card">
        <h3>Registration documents</h3>
        <p className="small muted">Private to authorised staff. Document views are recorded in the audit trail.</p>
        {documents?.length ? (
          <ul className="doc-list">
            {documents.map((d) => (
              <li key={d.id} className="doc-item">
                <span>
                  <strong>{d.label_text || d.label}</strong> — {d.filename} <span className="tiny muted">({fmtBytes(d.size)}) · {fmtDateTime(d.uploaded_at)}</span>
                </span>
                <span className="row">
                  <a className="btn btn-sm btn-ghost" href={`/api/admin/registrations/${student.id}/documents/${d.id}`} target="_blank" rel="noopener noreferrer">View</a>
                  <a className="btn btn-sm btn-ghost" href={`/api/admin/registrations/${student.id}/documents/${d.id}?download=1`}>Download</a>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">No registration documents uploaded yet.</p>
        )}
        {yn(reg.status === 'submitted') === 'Yes' ? (
          <div className="row mt-2">
            <a className="btn btn-sm btn-gold" href={`/api/parent/students/${student.id}/confirmation.pdf`}>Download registration confirmation PDF</a>
          </div>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
