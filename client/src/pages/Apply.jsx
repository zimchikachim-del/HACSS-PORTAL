import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '../router.jsx';
import { api, fmtBytes, fmtDate } from '../api';
import SiteLayout from '../components/SiteLayout.jsx';
import { Alert, Field, KV, StatusBadge, TextArea } from '../components/ui.jsx';

const CLASSES = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'];
const STEP_TITLES = ['Student Information', 'Parent / Guardian', 'Additional Information', 'Declaration & Review'];
const MAX_PASSPORT = 2 * 1024 * 1024;
const MAX_DOC = 5 * 1024 * 1024;
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOC_TYPES = [...IMG_TYPES, 'application/pdf'];

const EMPTY = {
  full_name: '', dob: '', gender: '', class_applying: '', home_address: '', previous_school: '',
  parent_name: '', relationship: '', parent_phone: '', parent_email: '', parent_address: '',
  academic_records: '', medical_info: '', consent: false, consent_name: ''
};

const STEP_OF_ERROR = {
  full_name: 0, dob: 0, gender: 0, class_applying: 0, home_address: 0, previous_school: 0, passport: 0,
  parent_name: 1, relationship: 1, parent_phone: 1, parent_email: 1, parent_address: 1,
  academic_records: 2, medical_info: 2, documents: 2
};

function checkPassport(f) {
  if (!f) return 'A passport photograph is required.';
  if (!IMG_TYPES.includes(f.type)) return 'Passport photograph must be a JPG, PNG or WebP image.';
  if (f.size > MAX_PASSPORT) return 'Passport photograph must be 2 MB or smaller.';
  return null;
}
function checkDoc(f) {
  if (!DOC_TYPES.includes(f.type)) return `${f.name}: only PDF, JPG, PNG or WebP files are accepted.`;
  if (f.size > MAX_DOC) return `${f.name}: file must be 5 MB or smaller.`;
  return null;
}

export default function Apply() {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [passport, setPassport] = useState(null);
  const [preview, setPreview] = useState(null);
  const [docs, setDocs] = useState([]);
  const [errors, setErrors] = useState({});
  const [docNote, setDocNote] = useState(null);
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const topRef = useRef(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const errCount = useMemo(() => Object.values(errors).filter(Boolean).length, [errors]);

  const validateStep = (i) => {
    const e = {};
    if (i === 0) {
      if (form.full_name.trim().length < 3) e.full_name = "Enter the student's full name (3–120 characters).";
      if (!form.dob) e.dob = 'Enter a valid date of birth.';
      else {
        const d = new Date(`${form.dob}T00:00:00`);
        const age = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
        if (Number.isNaN(d.getTime()) || age < 2 || age > 30) e.dob = 'Date of birth is outside the expected range for secondary school admission.';
      }
      if (!form.gender) e.gender = "Select the student's gender.";
      if (!form.class_applying) e.class_applying = 'Select a class from JSS1–JSS3 or SS1–SS3.';
      if (form.home_address.trim().length < 5) e.home_address = "Enter the student's home address.";
      const p = checkPassport(passport);
      if (p) e.passport = p;
    }
    if (i === 1) {
      if (form.parent_name.trim().length < 3) e.parent_name = "Enter the parent or guardian's full name.";
      if (form.relationship.trim().length < 2) e.relationship = 'Enter the relationship to the student.';
      const digits = form.parent_phone.replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 15) e.parent_phone = 'Enter a valid phone number.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.parent_email.trim())) e.parent_email = 'Enter a valid email address.';
      if (form.parent_address.trim().length < 5) e.parent_address = "Enter the parent or guardian's residential address.";
    }
    if (i === 3) {
      if (!form.consent) e.consent = 'The parent or guardian must accept the declaration and consent.';
      if (form.consent_name.trim().length < 3) e.consent_name = 'Enter the full name of the parent or guardian giving consent.';
    }
    return e;
  };

  const next = () => {
    const e = validateStep(step);
    setErrors(e);
    if (Object.keys(e).length) {
      if (topRef.current) topRef.current.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setStep((s) => Math.min(3, s + 1));
    window.scrollTo(0, 0);
  };
  const back = () => { setErrors({}); setStep((s) => Math.max(0, s - 1)); window.scrollTo(0, 0); };

  const onPassport = (e) => {
    const f = e.target.files?.[0] || null;
    setPassport(f);
    setErrors((prev) => ({ ...prev, passport: f ? checkPassport(f) : 'A passport photograph is required.' }));
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f && IMG_TYPES.includes(f.type) ? URL.createObjectURL(f) : null);
  };

  const onDocs = (e) => {
    const incoming = Array.from(e.target.files || []);
    const accepted = [];
    const notes = [];
    for (const f of incoming) {
      const msg = checkDoc(f);
      if (msg) notes.push(msg);
      else accepted.push(f);
    }
    const room = Math.max(0, 5 - docs.length);
    if (accepted.length > room) notes.push('You may upload up to 5 supporting documents (extra files were not added).');
    setDocs((prev) => [...prev, ...accepted.slice(0, room)]);
    setDocNote(notes.length ? notes.join(' ') : null);
    e.target.value = '';
  };
  const removeDoc = (idx) => setDocs((prev) => prev.filter((_, i) => i !== idx));

  const submit = async () => {
    const e = validateStep(3);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setServerError(null);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (k === 'consent') fd.append('consent', v ? 'true' : 'false');
        else fd.append(k, v);
      });
      fd.append('passport', passport);
      for (const d of docs) fd.append('documents', d);
      const data = await api.upload('/api/applications', fd);
      setResult({ ...data, full_name: form.full_name, class_applying: form.class_applying, dob: form.dob, parent_email: form.parent_email.trim() });
      window.scrollTo(0, 0);
    } catch (err) {
      if (err.data?.errors) {
        setErrors(err.data.errors);
        const steps = Object.keys(err.data.errors).map((k) => STEP_OF_ERROR[k]).filter((n) => n !== undefined);
        if (steps.length) setStep(Math.min(...steps));
      }
      setServerError(err);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const ackUrl = `/api/track/acknowledgement?ref=${encodeURIComponent(result.ref)}&dob=${encodeURIComponent(result.dob)}&parent_email=${encodeURIComponent(result.parent_email)}`;
    return (
      <SiteLayout>
        <main className="page-narrow" style={{ padding: '2rem 1rem 3rem' }}>
          <Alert kind="ok">
            <strong>Application submitted successfully.</strong> Please keep your reference number safe — you will need
            it to track your application.
          </Alert>
          <div className="card card-lg ack-box mt-2">
            <div className="row-between">
              <div>
                <p className="eyebrow" style={{ marginBottom: '.2rem' }}>Application Acknowledgement</p>
                <h1 style={{ margin: 0 }}>Holy Angels Comprehensive Secondary School</h1>
                <p className="small muted">Online Admission Portal</p>
              </div>
              <StatusBadge status="submitted" />
            </div>
            <div className="ref-chip mt-2">{result.ref}</div>
            <KV
              items={[
                ['Student name', result.full_name],
                ['Class applying for', result.class_applying],
                ['Date of application', fmtDate(result.date_of_application)],
                ['Application status', 'Submitted'],
              ]}
            />
            <h3 className="mt-2">What happens next</h3>
            <ol className="small" style={{ paddingLeft: '1.2rem' }}>
              <li>The Admissions Office reviews your application (status: Under Review).</li>
              <li>If anything is missing, the status will change to Additional Information Required with instructions.</li>
              <li>Once a decision is made, your status updates to Approved or Rejected with any instructions.</li>
              <li>On approval, the parent account is created and an activation link is issued so you can sign in and complete online school registration.</li>
            </ol>
            <p className="small muted">
              Track your application at any time using your reference number, the student&apos;s date of birth and the
              parent email address ({result.parent_email}).
            </p>
          </div>
          <div className="row mt-2 no-print">
            <button type="button" className="btn btn-gold" onClick={() => window.print()}>Print acknowledgement</button>
            <a className="btn btn-ghost" href={ackUrl}>Download acknowledgement PDF</a>
            <Link className="btn btn-ghost" to={`/track?ref=${encodeURIComponent(result.ref)}`}>Track application</Link>
          </div>
        </main>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout>
      <main className="page-narrow" style={{ padding: '2rem 1rem 3rem' }}>
        <div ref={topRef} />
        <p className="eyebrow">Online Admission</p>
        <h1>Apply for Admission</h1>
        <p className="muted">
          Complete all sections below. Fields marked * are required. No existing student login is needed — you will
          receive a unique application reference number after submitting.
        </p>

        <ol className="stepper mt-2" aria-label="Application steps">
          {STEP_TITLES.map((t, i) => (
            <li key={t} className="step-item">
              <button type="button" className={i === step ? 'active' : i < step ? 'done' : ''} onClick={() => { if (i < step) setStep(i); }} disabled={i > step}>
                <span className="n">{i + 1}</span> {t}
              </button>
            </li>
          ))}
        </ol>

        {errCount ? <Alert kind="error">Please correct the highlighted fields before continuing.</Alert> : null}
        {serverError ? <Alert kind="error">{serverError.message}</Alert> : null}

        <div className="card card-lg mt-2">
          {step === 0 ? (
            <>
              <h2>Student Information</h2>
              <div className="grid grid-2">
                <Field label="Student full name" htmlFor="full_name" error={errors.full_name} required>
                  <input id="full_name" value={form.full_name} onChange={set('full_name')} autoComplete="name" required />
                </Field>
                <Field label="Date of birth" htmlFor="dob" error={errors.dob} required>
                  <input id="dob" type="date" value={form.dob} onChange={set('dob')} required />
                </Field>
                <Field label="Gender" htmlFor="gender" error={errors.gender} required>
                  <select id="gender" value={form.gender} onChange={set('gender')} required>
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </Field>
                <Field label="Class applying for" htmlFor="class_applying" error={errors.class_applying} required>
                  <select id="class_applying" value={form.class_applying} onChange={set('class_applying')} required>
                    <option value="">Select class</option>
                    {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Home address" htmlFor="home_address" error={errors.home_address} required>
                <textarea id="home_address" rows={2} value={form.home_address} onChange={set('home_address')} required />
              </Field>
              <Field label="Previous school" hint="optional" htmlFor="previous_school" error={errors.previous_school}>
                <input id="previous_school" value={form.previous_school} onChange={set('previous_school')} />
              </Field>
              <Field label="Passport photograph" hint="JPG, PNG or WebP · up to 2 MB" htmlFor="passport" error={errors.passport} required>
                <input id="passport" type="file" accept="image/jpeg,image/png,image/webp" onChange={onPassport} />
              </Field>
              {preview ? <img className="thumb" src={preview} alt="Passport photograph preview" /> : null}
            </>
          ) : null}

          {step === 1 ? (
            <>
              <h2>Parent / Guardian Information</h2>
              <div className="grid grid-2">
                <Field label="Parent / guardian full name" htmlFor="parent_name" error={errors.parent_name} required>
                  <input id="parent_name" value={form.parent_name} onChange={set('parent_name')} autoComplete="name" required />
                </Field>
                <Field label="Relationship to student" hint="e.g. Mother, Father, Guardian" htmlFor="relationship" error={errors.relationship} required>
                  <input id="relationship" value={form.relationship} onChange={set('relationship')} required />
                </Field>
                <Field label="Phone number" htmlFor="parent_phone" error={errors.parent_phone} required>
                  <input id="parent_phone" type="tel" value={form.parent_phone} onChange={set('parent_phone')} autoComplete="tel" required />
                </Field>
                <Field label="Email address" hint="used later for tracking and portal activation" htmlFor="parent_email" error={errors.parent_email} required>
                  <input id="parent_email" type="email" value={form.parent_email} onChange={set('parent_email')} autoComplete="email" required />
                </Field>
              </div>
              <Field label="Residential address" htmlFor="parent_address" error={errors.parent_address} required>
                <textarea id="parent_address" rows={2} value={form.parent_address} onChange={set('parent_address')} required />
              </Field>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <h2>Additional Information</h2>
              <Field label="Previous academic records" hint="optional — summary of results, subjects or achievements" htmlFor="academic_records" error={errors.academic_records}>
                <TextArea id="academic_records" rows={3} value={form.academic_records} onChange={set('academic_records')} />
              </Field>
              <Field label="Medical or accessibility information" hint="optional — voluntarily provided, shared only with authorised staff" htmlFor="medical_info" error={errors.medical_info}>
                <TextArea id="medical_info" rows={3} value={form.medical_info} onChange={set('medical_info')} />
              </Field>
              <Field label="Supporting documents" hint="optional · up to 5 files, PDF/JPG/PNG/WebP, 5 MB each (e.g. birth certificate, results, testimonial)" htmlFor="documents" error={errors.documents}>
                <input id="documents" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={onDocs} />
              </Field>
              {docNote ? <Alert kind="warn">{docNote}</Alert> : null}
              {docs.length ? (
                <ul className="doc-list">
                  {docs.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="doc-item">
                      <span>{f.name} <span className="tiny muted">({fmtBytes(f.size)})</span></span>
                      <button type="button" className="link-btn" onClick={() => removeDoc(i)}>Remove</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="small muted">No supporting documents added.</p>}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <h2>Declaration, Consent &amp; Review</h2>
              <div className="grid grid-2">
                <div>
                  <h3>Student</h3>
                  <KV items={[
                    ['Full name', form.full_name], ['Date of birth', fmtDate(form.dob)], ['Gender', form.gender],
                    ['Class applying for', form.class_applying], ['Home address', form.home_address],
                    ['Previous school', form.previous_school || '—'],
                    ['Passport photograph', passport ? `${passport.name} (${fmtBytes(passport.size)})` : '—'],
                  ]} />
                </div>
                <div>
                  <h3>Parent / Guardian</h3>
                  <KV items={[
                    ['Full name', form.parent_name], ['Relationship', form.relationship],
                    ['Phone', form.parent_phone], ['Email', form.parent_email], ['Residential address', form.parent_address],
                  ]} />
                </div>
              </div>
              <h3 className="mt-2">Additional information</h3>
              <KV items={[
                ['Academic records', form.academic_records || '—'],
                ['Medical / accessibility', form.medical_info || '—'],
                ['Supporting documents', docs.length ? docs.map((d) => d.name).join(', ') : 'None uploaded'],
              ]} />

              <div className="ack-box mt-2">
                <h3>Declaration and consent</h3>
                <p className="small">
                  I confirm that the information provided in this application is true and complete to the best of my
                  knowledge. I authorise Holy Angels Comprehensive Secondary School (HACSS) to verify the information and
                  documents submitted, to contact the previous school where necessary, and to process this application
                  for admission. I understand that admission is granted only by a decision of the school administration;
                  an application does not guarantee a place. I consent to HACSS holding the student&apos;s personal data
                  and uploaded documents securely for admission and enrolment purposes, accessible only to authorised
                  staff, and I understand that records will not be shared publicly.
                </p>
                <label className="check-field">
                  <input type="checkbox" checked={form.consent} onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))} />
                  <span>I am the parent or guardian of the applicant and I accept the declaration and consent above. *</span>
                </label>
                {errors.consent ? <span className="field-error" role="alert">{errors.consent}</span> : null}
                <Field label="Parent / guardian full name (electronic signature)" htmlFor="consent_name" error={errors.consent_name} required>
                  <input id="consent_name" value={form.consent_name} onChange={set('consent_name')} required />
                </Field>
              </div>
            </>
          ) : null}

          <div className="form-nav">
            {step > 0 ? <button type="button" className="btn btn-ghost" onClick={back} disabled={busy}>← Back</button> : <span />}
            {step < 3 ? (
              <button type="button" className="btn btn-lg" onClick={next}>Continue →</button>
            ) : (
              <button type="button" className="btn btn-gold btn-lg" onClick={submit} disabled={busy}>
                {busy ? 'Submitting application…' : 'Submit Application'}
              </button>
            )}
          </div>
        </div>
      </main>
    </SiteLayout>
  );
}
