import React, { useCallback, useEffect, useState } from 'react';
import { Link } from '../router.jsx';
import { api, fmtBytes, fmtDate, fmtDateTime } from '../api';
import { useAuth } from '../auth.jsx';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { Alert, ErrorMessage, Field, KV, Spinner, StatusBadge, TextArea } from '../components/ui.jsx';

const CLASSES = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'];
const ALL_STATUSES = ['submitted', 'under_review', 'info_required', 'approved', 'rejected'];

function prettyDetail(detail) {
  if (!detail) return '';
  try {
    const obj = typeof detail === 'string' ? JSON.parse(detail) : detail;
    return Object.entries(obj)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join(' · ');
  } catch {
    return String(detail);
  }
}

export default function AdminApplicationDetail({ id, basePath = '/admin' }) {
  const { user } = useAuth();
  const canDecide = user?.role === 'admin';
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nextStatus, setNextStatus] = useState('');
  const [requestedInfo, setRequestedInfo] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [classAssigned, setClassAssigned] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [notesSaved, setNotesSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [result, setResult] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/admin/applications/${id}`);
      setData(res);
      setAdminNotes(res.application.admin_notes || '');
      setNotesDraft(res.application.admin_notes || '');
      setClassAssigned(res.application.class_applying);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setResult(null);
    setActionError(null);
    setNextStatus('');
    setRequestedInfo('');
    setDecisionReason('');
    load();
  }, [id, load]);

  const updateStatus = async () => {
    setActionError(null);
    if (!nextStatus) { setActionError(new Error('Choose the new status first.')); return; }
    if (nextStatus === 'info_required' && requestedInfo.trim().length < 5) {
      setActionError(new Error('Describe what additional information is required.'));
      return;
    }
    if (nextStatus === 'rejected' && decisionReason.trim().length < 5) {
      setActionError(new Error('Record the reason for rejecting the application.'));
      return;
    }
    setBusy(true);
    try {
      const body = { status: nextStatus };
      if (adminNotes.trim()) body.admin_notes = adminNotes.trim();
      if (nextStatus === 'info_required') body.requested_info = requestedInfo.trim();
      if (nextStatus === 'rejected') body.decision_reason = decisionReason.trim();
      if (nextStatus === 'approved') body.class_assigned = classAssigned;
      const res = await api.patch(`/api/admin/applications/${id}/status`, body);
      setResult(res);
      setNextStatus('');
      setRequestedInfo('');
      setDecisionReason('');
      await load();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  };

  const saveNotes = async () => {
    setBusy(true);
    setActionError(null);
    setNotesSaved(false);
    try {
      await api.post(`/api/admin/applications/${id}/notes`, { admin_notes: notesDraft });
      setNotesSaved(true);
      await load();
      setNotesDraft(notesDraft);
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const res = await api.post(`/api/admin/applications/${id}/resend-activation`);
      setResult({ ok: true, activation: { parent: res.parent, student: res.student }, admission_number: res.admission_number, resent: true });
      await load();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <DashboardLayout title="Application">
        <Spinner label="Loading application…" />
      </DashboardLayout>
    );
  }
  if (error && !data) {
    return (
      <DashboardLayout title="Application">
        <ErrorMessage error={error} />
        <div><Link className="btn btn-ghost" to={basePath}>← Back to admissions</Link></div>
      </DashboardLayout>
    );
  }
  if (!data) return null;

  const { application: app, documents, student, accounts, registration, audit, deliveries, notifications, status_labels } = data;
  const locked = app.status === 'approved';
  const available = ALL_STATUSES.filter((s) => s !== app.status && !(app.status === 'rejected' && s === 'approved'));
  const parentAcct = (accounts || []).find((a) => a.role === 'parent');
  const studentAcct = (accounts || []).find((a) => a.role === 'student');

  return (
    <DashboardLayout title={`Application ${app.ref}`} subtitle={`${app.full_name} · ${app.class_applying}`}>
      <div>
        <Link className="btn btn-sm btn-ghost" to={basePath}>← Back to admissions</Link>
      </div>

      {result ? (
        <div className="card">
          <Alert kind="ok">
            <strong>{result.resent ? 'Activation links re-issued.' : `Application status updated to ${status_labels?.[result.status] || result.status}.`}</strong>
            {result.admission_number ? <div>Admission number: <span className="code">{result.admission_number}</span></div> : null}
          </Alert>
          {result.activation ? (
            <div className="ack-box">
              <h3>Account activation links</h3>
              <p className="small muted">
                Share these one-time links only with the parent/guardian through a secure channel. They expire after 14 days.
                Each link can be used once to set a password.
              </p>
              <KV
                items={[
                  ['Parent username', result.activation.parent?.username || '—'],
                  ['Parent status', result.activation.parent?.active ? 'Activated' : result.activation.parent?.link ? 'Activation pending' : 'Activated'],
                  ['Student username', result.activation.student?.username || '—'],
                  ['Student status', result.activation.student?.active ? 'Activated' : result.activation.student?.link ? 'Activation pending' : 'Activated'],
                ]}
              />
              {result.activation.parent?.link ? (
                <p className="small mt-2"><strong>Parent activation link: </strong><span className="code">{result.activation.parent.link}</span></p>
              ) : null}
              {result.activation.student?.link ? (
                <p className="small"><strong>Student activation link: </strong><span className="code">{result.activation.student.link}</span></p>
              ) : null}
            </div>
          ) : null}
          {result.deliveries?.length ? (
            <div className="mt-2">
              <h4>Notification delivery</h4>
              <ul className="small" style={{ paddingLeft: '1.1rem' }}>
                {result.deliveries.map((d, i) => (
                  <li key={i}>{d.channel} → {d.recipient || 'n/a'}: <strong>{d.status}</strong>{d.error ? ` (${d.error})` : ''}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {actionError ? <Alert kind="error">{actionError.message}</Alert> : null}

      <div className="card">
        <div className="row-between">
          <div>
            <p className="eyebrow" style={{ marginBottom: '.2rem' }}>Applicant</p>
            <h2 style={{ margin: 0 }}>{app.full_name}</h2>
            <p className="small muted">{app.class_applying} · Applied {fmtDate(app.date_of_application)} · Updated {fmtDateTime(app.updated_at)}</p>
          </div>
          <StatusBadge status={app.status} />
        </div>
        <div className="ref-chip mt-2">{app.ref}</div>
        {app.requested_info ? <Alert kind="warn"><strong>Additional information requested:</strong> {app.requested_info}</Alert> : null}
        {app.decision_reason ? <Alert kind="error"><strong>Rejection reason recorded:</strong> {app.decision_reason}</Alert> : null}
        {locked ? (
          <Alert kind="ok">
            <strong>Admission approved and locked.</strong> Approved admission records cannot be changed without a separate
            administrative reversal, and applicants cannot edit them.
          </Alert>
        ) : null}
      </div>

      <div className="card">
        <h3>Student information</h3>
        <KV
          items={[
            ['Full name', app.full_name],
            ['Date of birth', fmtDate(app.dob)],
            ['Gender', app.gender],
            ['Class applying for', app.class_applying],
            ['Previous school', app.previous_school || '—'],
            ['Home address', app.home_address],
          ]}
        />
        <h3 className="mt-2">Parent / guardian information</h3>
        <KV
          items={[
            ['Full name', app.parent_name],
            ['Relationship', app.relationship],
            ['Phone number', app.parent_phone],
            ['Email address', app.parent_email],
            ['Residential address', app.parent_address],
          ]}
        />
        <h3 className="mt-2">Additional information</h3>
        <KV
          items={[
            ['Previous academic records', app.academic_records || '—'],
            ['Medical / accessibility information', app.medical_info || '—'],
            ['Declaration accepted', app.consent ? `Yes — signed by ${app.consent_name || app.parent_name}` : 'No'],
          ]}
        />
      </div>

      <div className="card">
        <h3>Submitted documents</h3>
        <p className="small muted">Documents are stored privately and can only be viewed by authorised staff. Views are recorded in the audit trail.</p>
        {documents.length ? (
          <ul className="doc-list">
            {documents.map((d) => (
              <li key={d.id} className="doc-item">
                <span>
                  <strong>{d.label || d.kind}</strong> — {d.filename} <span className="tiny muted">({fmtBytes(d.size)}) · uploaded {fmtDateTime(d.uploaded_at)}</span>
                </span>
                <span className="row">
                  <a className="btn btn-sm btn-ghost" href={`/api/admin/applications/${app.id}/documents/${d.id}`} target="_blank" rel="noopener noreferrer">View</a>
                  <a className="btn btn-sm btn-ghost" href={`/api/admin/applications/${app.id}/documents/${d.id}?download=1`}>Download</a>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">No documents uploaded.</p>
        )}
      </div>

      {canDecide && !locked ? (
        <div className="card">
          <h3>Admission decision</h3>
          <p className="small muted">
            Changing to <strong>Approved</strong> generates the admission number, assigns the class, creates the linked
            parent and student accounts and issues secure activation links. Accounts are never created for applications
            that are not approved.
          </p>
          <div className="grid grid-2">
            <Field label="New status" htmlFor="nextStatus" required>
              <select id="nextStatus" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                <option value="">Select new status…</option>
                {available.map((s) => <option key={s} value={s}>{status_labels?.[s] || s}</option>)}
              </select>
            </Field>
            {nextStatus === 'approved' ? (
              <Field label="Approved class" htmlFor="classAssigned" required>
                <select id="classAssigned" value={classAssigned} onChange={(e) => setClassAssigned(e.target.value)}>
                  {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            ) : <div />}
          </div>
          {nextStatus === 'info_required' ? (
            <Field label="Information required from the parent / guardian" htmlFor="requestedInfo" error={actionError && requestedInfo.trim().length < 5 ? actionError.message : undefined} required>
              <TextArea id="requestedInfo" rows={3} value={requestedInfo} onChange={(e) => setRequestedInfo(e.target.value)} />
            </Field>
          ) : null}
          {nextStatus === 'rejected' ? (
            <Field label="Recorded reason for rejection" htmlFor="decisionReason" error={actionError && decisionReason.trim().length < 5 ? actionError.message : undefined} required>
              <TextArea id="decisionReason" rows={3} value={decisionReason} onChange={(e) => setDecisionReason(e.target.value)} />
            </Field>
          ) : null}
          <Field label="Administrator notes" hint="confidential — never shown to applicants" htmlFor="adminNotes">
            <TextArea id="adminNotes" rows={2} value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} />
          </Field>
          <div className="form-nav">
            <span />
            <button type="button" className="btn btn-lg" onClick={updateStatus} disabled={busy || !nextStatus}>
              {busy ? 'Saving…' : 'Update status'}
            </button>
          </div>
        </div>
      ) : null}

      {canDecide && locked ? (
        <div className="card">
          <h3>Confidential administrator notes</h3>
          <Field label="Notes (internal only)" htmlFor="notesDraft">
            <TextArea id="notesDraft" rows={2} value={notesDraft} onChange={(e) => { setNotesDraft(e.target.value); setNotesSaved(false); }} />
          </Field>
          <div className="row">
            <button type="button" className="btn btn-sm" onClick={saveNotes} disabled={busy}>Save notes</button>
            {notesSaved ? <span className="small" style={{ color: 'var(--ok)' }}>Notes saved.</span> : null}
          </div>
          {student ? (
            <div className="mt-2">
              <h3>Enrolled student</h3>
              <KV
                items={[
                  ['Admission number', student.admission_number],
                  ['Assigned class', student.class_name],
                  ['Enrolment date', fmtDate(student.created_at)],
                  ['Registration status', registration ? `Registration ${registration.status === 'submitted' ? 'submitted ' + fmtDate(registration.submitted_at) : 'in progress'}` : 'Not started'],
                ]}
              />
              <div className="row mt-2">
                <Link className="btn btn-sm" to={`${basePath}/registrations/${student.id}`}>View registration</Link>
                <button type="button" className="btn btn-sm btn-ghost" onClick={resend} disabled={busy}>Re-issue activation links</button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {!canDecide ? (
        <Alert kind="info">Teacher access is read-only: you can review applications and documents but cannot change admission decisions.</Alert>
      ) : null}

      {student && !canDecide ? (
        <div className="card">
          <h3>Enrolled student</h3>
          <KV items={[['Admission number', student.admission_number], ['Assigned class', student.class_name], ['Enrolment date', fmtDate(student.created_at)]]} />
          <div className="row mt-2">
            <Link className="btn btn-sm" to={`${basePath}/registrations/${student.id}`}>View registration</Link>
          </div>
        </div>
      ) : null}

      {student && (!locked || !canDecide) && accounts ? (
        <div className="card">
          <h3>Linked accounts</h3>
          <KV
            items={[
              ['Parent account', `${parentAcct?.username || '—'} (${parentAcct?.active ? 'Activated' : 'Activation pending'})`],
              ['Student account', `${studentAcct?.username || '—'} (${studentAcct?.active ? 'Activated' : 'Activation pending'})`],
            ]}
          />
        </div>
      ) : null}

      <div className="card">
        <h3>Audit trail</h3>
        {audit.length ? (
          <ul className="timeline">
            {audit.map((a) => (
              <li key={a.id}>
                <strong>{a.action.replace(/_/g, ' ')} — {a.actor_name} ({a.actor_role})</strong>
                {a.detail ? <div className="code" style={{ display: 'inline-block', marginTop: '.25rem' }}>{prettyDetail(a.detail)}</div> : null}
                <div className="tiny muted mt-1">{fmtDateTime(a.created_at)}</div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">No audit entries recorded yet.</p>
        )}
      </div>

      {notifications.length ? (
        <div className="card">
          <h3>Notifications issued</h3>
          <ul className="timeline">
            {notifications.map((n) => (
              <li key={n.id}>
                <strong>{n.title}</strong>
                <div style={{ whiteSpace: 'pre-wrap' }}>{n.body}</div>
                <div className="tiny muted mt-1">{n.audience} · {fmtDateTime(n.created_at)}</div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {deliveries.length ? (
        <div className="card">
          <h3>Email / SMS delivery log</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Channel</th><th>Recipient</th><th>Type</th><th>Status</th><th>Details</th><th>Time</th></tr>
              </thead>
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td>{d.channel}</td>
                    <td>{d.recipient || '—'}</td>
                    <td>{d.type}</td>
                    <td>{d.status}</td>
                    <td className="tiny muted">{d.error || '—'}</td>
                    <td>{fmtDateTime(d.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
