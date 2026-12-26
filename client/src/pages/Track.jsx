import React, { useState } from 'react';
import { Link, useRouter } from '../router.jsx';
import { api, fmtDate, fmtDateTime } from '../api';
import SiteLayout from '../components/SiteLayout.jsx';
import { Alert, Field, StatusBadge } from '../components/ui.jsx';

export default function Track() {
  const { path } = useRouter();
  const initialRef = new URLSearchParams(path.split('?')[1] || '').get('ref') || '';
  const [ref, setRef] = useState(initialRef);
  const [dob, setDob] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [result, setResult] = useState(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const data = await api.post('/api/track', { ref, dob, parent_email: email });
      setResult(data);
    } catch (err) {
      if (err.data?.errors) setFieldErrors(err.data.errors);
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SiteLayout>
      <main className="page-narrow" style={{ padding: '2rem 1rem 3rem' }}>
        <p className="eyebrow">Application Tracking</p>
        <h1>Check your application progress</h1>
        <p className="muted">
          Enter your application reference number, the student&apos;s date of birth and the parent/guardian email used
          on the application. For privacy, all three must match before any details are shown.
        </p>

        <div className="card card-lg mt-2">
          <form onSubmit={onSubmit} noValidate>
            <div className="grid grid-3">
              <Field label="Application reference" htmlFor="ref" error={fieldErrors.ref} required>
                <input id="ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="HACSS-ADM-XXXXXX" autoComplete="off" required />
              </Field>
              <Field label="Student date of birth" htmlFor="dob" error={fieldErrors.dob} required>
                <input id="dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} required />
              </Field>
              <Field label="Parent email address" htmlFor="email" error={fieldErrors.parent_email} required>
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
              </Field>
            </div>
            <button type="submit" className="btn btn-lg" disabled={busy}>{busy ? 'Checking…' : 'Check application status'}</button>
          </form>
          {error ? <Alert kind="error">{error.message}</Alert> : null}
        </div>

        {result ? (
          <section className="card card-lg mt-2" aria-label="Application status">
            <div className="row-between">
              <div>
                <p className="eyebrow" style={{ marginBottom: '.2rem' }}>Application</p>
                <h2 style={{ margin: 0 }}>{result.full_name}</h2>
                <p className="small muted">{result.class_applying} · Applied {fmtDate(result.date_of_application)}</p>
              </div>
              <StatusBadge status={result.status} />
            </div>
            <div className="ref-chip mt-2">{result.ref}</div>

            {result.requested_info ? (
              <Alert kind="warn">
                <strong>Additional information required</strong>
                <div style={{ whiteSpace: 'pre-wrap' }}>{result.requested_info}</div>
                <div className="small mt-1">Contact the Admissions Office with your reference number to provide this information.</div>
              </Alert>
            ) : null}
            {result.decision_reason ? (
              <Alert kind="error">
                <strong>Admission declined</strong>
                <div style={{ whiteSpace: 'pre-wrap' }}>{result.decision_reason}</div>
              </Alert>
            ) : null}

            <Alert kind={result.status === 'approved' ? 'ok' : 'info'}>
              <strong>Next step</strong>
              <div>{result.next_step}</div>
            </Alert>

            {result.status === 'approved' ? (
              <Alert kind="info">
                <strong>Activating your accounts</strong>
                <div>
                  After approval, the school issues the parent account username and a secure activation link (sent to
                  the parent email, and visible to the Admissions Office). Open that link to set your password, then
                  sign in at the portal to complete online school registration. Never share your activation link.
                </div>
              </Alert>
            ) : null}

            <div className="row mt-2">
              <a className="btn btn-ghost" href={result.acknowledgement_path}>Download acknowledgement PDF</a>
              <Link to="/login" className="btn btn-ghost">Portal sign in</Link>
            </div>

            <h3 className="mt-3">Updates</h3>
            {result.updates?.length ? (
              <ul className="timeline">
                {result.updates.map((u, i) => (
                  <li key={i}>
                    <strong>{u.title}</strong>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{u.body}</div>
                    <div className="tiny muted mt-1">{fmtDateTime(u.created_at)}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">No updates have been issued yet.</p>
            )}
          </section>
        ) : null}
      </main>
    </SiteLayout>
  );
}
