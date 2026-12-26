import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from '../router.jsx';
import { api, fmtBytes, fmtDate, fmtDateTime } from '../api';
import DashboardLayout from '../components/DashboardLayout.jsx';
import { Alert, ErrorMessage, Field, KV, Spinner, StatusBadge, TextArea } from '../components/ui.jsx';

const EMPTY_REG = {
  student_phone: '', state_of_origin: '', nationality: '', religion: '', blood_group: '', allergies: '',
  parent_occupation: '', parent_work_address: '',
  emergency_name: '', emergency_relationship: '', emergency_phone: '', emergency_address: '',
  prev_school_name: '', prev_school_address: '', prev_class_completed: '', prev_school_results: '',
  class_confirmed: false, declaration_name: ''
};

const pick = (r) => {
  const o = { ...EMPTY_REG };
  if (r) {
    for (const k of Object.keys(EMPTY_REG)) {
      o[k] = k === 'class_confirmed' ? Boolean(r.class_confirmed) : (r[k] ?? '');
    }
  }
  return o;
};

export default function ParentHome() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/api/parent/overview');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <DashboardLayout title="Parent Portal" subtitle="Your children admitted to Holy Angels Comprehensive Secondary School">
      {error ? <ErrorMessage error={error} /> : null}
      {!data ? <Spinner label="Loading your children…" /> : null}

      {data ? (
        <>
          {data.students?.length ? data.students.map((s) => (
            <div key={s.id} className="card">
              <div className="row-between">
                <div>
                  <p className="eyebrow" style={{ marginBottom: '.2rem' }}>Admitted student</p>
                  <h2 style={{ margin: 0 }}>{s.full_name}</h2>
                  <p className="small muted">{s.class_name} · Admission {s.admission_number}</p>
                </div>
                <StatusBadge status={s.registration_status || 'in_progress'} />
              </div>
              <KV
                items={[
                  ['Admission number', s.admission_number],
                  ['Class', s.class_name],
                  ['Date of birth', fmtDate(s.dob)],
                  ['Registration', s.registration_submitted_at ? `Submitted ${fmtDateTime(s.registration_submitted_at)}` : 'In progress'],
                ]}
              />
              <div className="row mt-2">
                <Link className="btn" to={`/parent/students/${s.id}`}>
                  {s.registration_status === 'submitted' ? 'View registration' : 'Complete online registration'}
                </Link>
                {s.registration_status === 'submitted' ? (
                  <>
                    <a className="btn btn-ghost" href={`/api/parent/students/${s.id}/confirmation.pdf`}>Download confirmation PDF</a>
                    <Link className="btn btn-ghost" to={`/parent/students/${s.id}`}>Print confirmation slip</Link>
                  </>
                ) : null}
              </div>
            </div>
          )) : (
            <Alert kind="info">
              No admitted students are linked to your account yet. Students appear here only after the Admissions Office
              approves an application and creates the linked parent account.
            </Alert>
          )}
        </>
      ) : null}
    </DashboardLayout>
  );
}

export function ParentRegistration({ studentId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(EMPTY_REG);
  const [errors, setErrors] = useState({});
  const [docs, setDocs] = useState([]);
  const [docLabel, setDocLabel] = useState('birth_certificate');
  const [files, setFiles] = useState([]);
  const [docMsg, setDocMsg] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [actionError, setActionError] = useState(null);
  const fileRef = useRef(null);

  const applyData = (res) => {
    setData(res);
    setForm(pick(res.registration));
    setDocs(res.documents || []);
  };

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/api/parent/students/${studentId}/registration`);
      applyData(res);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [studentId]);

  useEffect(() => { fetchAndSet(); async function fetchAndSet() { await load(); } }, [load]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const locked = data?.registration?.status === 'submitted';

  const save = async () => {
    setBusy(true);
    setActionError(null);
    setErrors({});
    setSavedAt(null);
    try {
      const res = await api.put(`/api/parent/students/${studentId}/registration`, form);
      await load();
      setSavedAt(res.saved_at || new Date().toISOString());
    } catch (err) {
      if (err.data?.errors) setErrors(err.data.errors);
      setActionError(err);
    } finally {
      setBusy(false);
    }
  };

  const uploadDocs = async () => {
    setDocMsg(null);
    if (!files.length) { setDocMsg('Select at least one file to upload.'); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('label', docLabel);
      for (const f of files) fd.append('documents', f);
      const res = await api.upload(`/api/parent/students/${studentId}/registration/documents`, fd);
      setDocs(res.documents || []);
      setFiles([]);
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setDocMsg(err.message);
    } finally {
      setUploading(false);
    }
  };

  const removeDoc = async (docId) => {
    try {
      await api.del(`/api/parent/students/${studentId}/registration/documents/${docId}`);
      setDocs((prev) => prev.filter((d) => d.id !== docId));
    } catch (err) {
      setDocMsg(err.message);
    }
  };

  const submit = async () => {
    setBusy(true);
    setActionError(null);
    setErrors({});
    try {
      await api.post(`/api/parent/students/${studentId}/registration/submit`, form);
      await load();
      window.scrollTo(0, 0);
    } catch (err) {
      if (err.data?.errors) setErrors(err.data.errors);
      setActionError(err);
    } finally {
      setBusy(false);
    }
  };

  if (!data && !error) {
    return (
      <DashboardLayout title="Online Registration">
        <Spinner label="Loading registration…" />
      </DashboardLayout>
    );
  }
  if (error && !data) {
    return (
      <DashboardLayout title="Online Registration">
        <ErrorMessage error={error} />
        <div><Link className="btn btn-ghost" to="/parent">← Back to my children</Link></div>
      </DashboardLayout>
    );
  }

  const { student, labels } = data;
  const reg = data.registration || {};
  const errCount = Object.values(errors).filter(Boolean).length;

  return (
    <DashboardLayout title="Online School Registration" subtitle={`${student.full_name} · ${student.admission_number} · ${student.class_name}`}>
      <div>
        <Link className="btn btn-sm btn-ghost" to="/parent">← Back to my children</Link>
      </div>

      {locked ? (
        <div className="card ack-box">
          <div className="row-between">
            <div>
              <p className="eyebrow" style={{ marginBottom: '.2rem' }}>Registration Confirmation</p>
              <h2 style={{ margin: 0 }}>{student.full_name}</h2>
              <p className="small muted">{student.admission_number} · {student.class_name}</p>
            </div>
            <StatusBadge status="submitted" />
          </div>
          <KV
            items={[
              ['Admission number', student.admission_number],
              ['Class confirmed', student.class_name],
              ['Date of birth', fmtDate(student.dob)],
              ['Registration submitted', reg.submitted_at ? fmtDateTime(reg.submitted_at) : '—'],
              ['Declaration signed by', reg.declaration_name || '—'],
              ['Emergency contact', `${reg.emergency_name || '—'} (${reg.emergency_relationship || '—'}) · ${reg.emergency_phone || '—'}`],
              ['Previous school', reg.prev_school_name || '—'],
              ['Documents uploaded', String(docs.length)],
            ]}
          />
          <p className="small muted mt-2">
            This registration is submitted and locked. Future changes require authorisation from the school administration.
          </p>
          <div className="row mt-2 no-print">
            <a className="btn btn-gold" href={`/api/parent/students/${student.id}/confirmation.pdf`}>Download confirmation PDF</a>
            <button type="button" className="btn btn-ghost" onClick={() => window.print()}>Print confirmation slip</button>
          </div>
        </div>
      ) : null}

      {!locked ? (
        <Alert kind="info">
          Complete every section and upload the required documents (birth certificate / age declaration and previous
          school results / testimonial), then submit. You can save your progress at any time before submitting.
        </Alert>
      ) : null}

      {actionError ? <Alert kind="error">{actionError.message}</Alert> : null}
      {errCount ? <Alert kind="error">Please correct the highlighted fields.</Alert> : null}
      {savedAt ? <Alert kind="ok">Progress saved ({fmtDateTime(savedAt)}).</Alert> : null}

      <div className="card">
        <h3>Student biodata</h3>
        <KV
          items={[
            ['Admission number', student.admission_number],
            ['Full name', student.full_name],
            ['Date of birth', fmtDate(student.dob)],
            ['Gender', student.gender],
            ['Class', student.class_name],
            ['Application reference', data.application?.ref || '—'],
          ]}
        />
        <div className="grid grid-2 mt-2">
          <Field label="Student phone" hint="optional" htmlFor="student_phone" error={errors.student_phone}>
            <input id="student_phone" type="tel" value={form.student_phone} onChange={set('student_phone')} disabled={locked} />
          </Field>
          <Field label="State of origin" htmlFor="state_of_origin" error={errors.state_of_origin} required>
            <input id="state_of_origin" value={form.state_of_origin} onChange={set('state_of_origin')} disabled={locked} required />
          </Field>
          <Field label="Nationality" htmlFor="nationality" error={errors.nationality} required>
            <input id="nationality" value={form.nationality} onChange={set('nationality')} disabled={locked} required />
          </Field>
          <Field label="Religion" hint="optional" htmlFor="religion" error={errors.religion}>
            <input id="religion" value={form.religion} onChange={set('religion')} disabled={locked} />
          </Field>
          <Field label="Blood group" hint="optional" htmlFor="blood_group" error={errors.blood_group}>
            <input id="blood_group" value={form.blood_group} onChange={set('blood_group')} disabled={locked} />
          </Field>
          <Field label="Medical notes / allergies" hint="optional — voluntarily provided" htmlFor="allergies" error={errors.allergies}>
            <input id="allergies" value={form.allergies} onChange={set('allergies')} disabled={locked} />
          </Field>
        </div>
      </div>

      <div className="card">
        <h3>Parent information</h3>
        <KV
          items={[
            ['Parent / guardian', data.application?.parent_name || '—'],
            ['Relationship', data.application?.relationship || '—'],
            ['Email address', data.application?.parent_email || '—'],
            ['Phone number', data.application?.parent_phone || '—'],
            ['Residential address', data.application?.parent_address || '—'],
          ]}
        />
        <div className="grid grid-2 mt-2">
          <Field label="Occupation" htmlFor="parent_occupation" error={errors.parent_occupation} required>
            <input id="parent_occupation" value={form.parent_occupation} onChange={set('parent_occupation')} disabled={locked} required />
          </Field>
          <Field label="Work address" hint="optional" htmlFor="parent_work_address" error={errors.parent_work_address}>
            <input id="parent_work_address" value={form.parent_work_address} onChange={set('parent_work_address')} disabled={locked} />
          </Field>
        </div>
      </div>

      <div className="card">
        <h3>Emergency contact</h3>
        <div className="grid grid-2">
          <Field label="Contact full name" htmlFor="emergency_name" error={errors.emergency_name} required>
            <input id="emergency_name" value={form.emergency_name} onChange={set('emergency_name')} disabled={locked} required />
          </Field>
          <Field label="Relationship to student" htmlFor="emergency_relationship" error={errors.emergency_relationship} required>
            <input id="emergency_relationship" value={form.emergency_relationship} onChange={set('emergency_relationship')} disabled={locked} required />
          </Field>
          <Field label="Phone number" htmlFor="emergency_phone" error={errors.emergency_phone} required>
            <input id="emergency_phone" type="tel" value={form.emergency_phone} onChange={set('emergency_phone')} disabled={locked} required />
          </Field>
          <Field label="Address" hint="optional" htmlFor="emergency_address" error={errors.emergency_address}>
            <input id="emergency_address" value={form.emergency_address} onChange={set('emergency_address')} disabled={locked} />
          </Field>
        </div>
      </div>

      <div className="card">
        <h3>Previous school</h3>
        <div className="grid grid-2">
          <Field label="Previous school name" htmlFor="prev_school_name" error={errors.prev_school_name}>
            <input id="prev_school_name" value={form.prev_school_name} onChange={set('prev_school_name')} disabled={locked} />
          </Field>
          <Field label="Previous school address" hint="optional" htmlFor="prev_school_address" error={errors.prev_school_address}>
            <input id="prev_school_address" value={form.prev_school_address} onChange={set('prev_school_address')} disabled={locked} />
          </Field>
          <Field label="Class completed" hint="optional" htmlFor="prev_class_completed" error={errors.prev_class_completed}>
            <input id="prev_class_completed" value={form.prev_class_completed} onChange={set('prev_class_completed')} disabled={locked} />
          </Field>
        </div>
        <Field label="Previous school results / summary" hint="optional" htmlFor="prev_school_results" error={errors.prev_school_results}>
          <TextArea id="prev_school_results" rows={2} value={form.prev_school_results} onChange={set('prev_school_results')} disabled={locked} />
        </Field>
      </div>

      <div className="card">
        <h3>Required supporting documents</h3>
        <p className="small muted">
          Upload the birth certificate / age declaration and the previous school results / testimonial (PDF, JPG, PNG or
          WebP, up to 5 MB each). Documents are stored privately and visible only to authorised staff.
        </p>
        {!locked ? (
          <>
            <div className="filter-bar">
              <Field label="Document type" htmlFor="docLabel">
                <select id="docLabel" value={docLabel} onChange={(e) => setDocLabel(e.target.value)}>
                  {Object.entries(labels || {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Select files" htmlFor="docFiles" hint="up to 4 at a time">
                <input id="docFiles" ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
              </Field>
              <button type="button" className="btn btn-sm" onClick={uploadDocs} disabled={uploading || !files.length}>
                {uploading ? 'Uploading…' : 'Upload documents'}
              </button>
            </div>
            {docMsg ? <Alert kind="error">{docMsg}</Alert> : null}
          </>
        ) : null}
        {docs.length ? (
          <ul className="doc-list">
            {docs.map((d) => (
              <li key={d.id} className="doc-item">
                <span>
                  <strong>{d.label_text || d.label}</strong> — {d.filename} <span className="tiny muted">({fmtBytes(d.size)}) · {fmtDateTime(d.uploaded_at)}</span>
                </span>
                <span className="row">
                  <a className="btn btn-sm btn-ghost" href={`/api/parent/students/${student.id}/registration/documents/${d.id}`} target="_blank" rel="noopener noreferrer">View</a>
                  <a className="btn btn-sm btn-ghost" href={`/api/parent/students/${student.id}/registration/documents/${d.id}?download=1`}>Download</a>
                  {!locked ? <button type="button" className="link-btn" onClick={() => removeDoc(d.id)}>Remove</button> : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">No documents uploaded yet.</p>
        )}
      </div>

      <div className="card">
        <h3>Class confirmation &amp; declaration</h3>
        <div className="ack-box">
          <p className="small">
            I confirm that the information provided in this registration is correct, that <strong>{student.full_name}</strong> has
            been admitted to <strong>{student.class_name}</strong> (admission number {student.admission_number}), and I accept
            the school&apos;s rules and regulations. I consent to HACSS holding the student&apos;s records securely for
            enrolment and school administration.
          </p>
          <label className="check-field">
            <input
              type="checkbox"
              checked={form.class_confirmed}
              onChange={(e) => setForm((f) => ({ ...f, class_confirmed: e.target.checked }))}
              disabled={locked}
            />
            <span>I confirm the class placement of <strong>{student.class_name}</strong>. *</span>
          </label>
          {errors.class_confirmed ? <span className="field-error" role="alert">{errors.class_confirmed}</span> : null}
          <Field label="Parent / guardian full name (electronic signature)" htmlFor="declaration_name" error={errors.declaration_name} required>
            <input id="declaration_name" value={form.declaration_name} onChange={set('declaration_name')} disabled={locked} required />
          </Field>
        </div>
        {errors.documents ? <Alert kind="error">{errors.documents}</Alert> : null}
        {!locked ? (
          <div className="form-nav no-print">
            <button type="button" className="btn btn-ghost" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save progress'}</button>
            <button type="button" className="btn btn-gold btn-lg" onClick={submit} disabled={busy}>
              {busy ? 'Submitting…' : 'Submit registration'}
            </button>
          </div>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
