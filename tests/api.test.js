'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.ADMIN_USERNAME = 'admin@hacss.edu.ng';
process.env.ADMIN_PASSWORD = 'Adm1n-Passw0rd!';
process.env.TEACHER_USERNAME = 'teacher@hacss.edu.ng';
process.env.TEACHER_PASSWORD = 'Te4cher-Passw0rd!';
delete process.env.SMTP_HOST;
delete process.env.TWILIO_ACCOUNT_SID;

const { openDb } = require('../server/db');
const { createApp } = require('../server/app');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

class Client {
  constructor(base) {
    this.base = base;
    this.cookie = '';
  }
  async req(method, url, { json, form } = {}) {
    const headers = {};
    if (this.cookie) headers.cookie = this.cookie;
    let body;
    if (json !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(json);
    } else if (form) {
      body = form;
    }
    const res = await fetch(this.base + url, { method, headers, body, redirect: 'manual' });
    const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (set.length) this.cookie = set.map((c) => c.split(';')[0]).join('; ');
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, headers: res.headers };
  }
  get(u) { return this.req('GET', u); }
  post(u, json) { return this.req('POST', u, { json }); }
  put(u, json) { return this.req('PUT', u, { json }); }
  patch(u, json) { return this.req('PATCH', u, { json }); }
  del(u) { return this.req('DELETE', u); }
}

function applicationForm(overrides = {}) {
  const f = new FormData();
  const fields = {
    full_name: 'Chidinma Ada Okafor',
    dob: '2012-05-10',
    gender: 'Female',
    class_applying: 'JSS1',
    home_address: '12 Mission Road, Owerri, Imo State',
    previous_school: 'St. Mary Primary School',
    parent_name: 'Mr. Emeka Okafor',
    relationship: 'Father',
    parent_phone: '08031234567',
    parent_email: 'emeka.okafor@example.com',
    parent_address: '12 Mission Road, Owerri, Imo State',
    academic_records: 'Primary 6 promotion with distinction.',
    medical_info: '',
    consent: 'true',
    consent_name: 'Mr. Emeka Okafor',
    ...overrides
  };
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  f.append('passport', new Blob([PNG], { type: 'image/png' }), 'passport.png');
  f.append('documents', new Blob([PDF], { type: 'application/pdf' }), 'primary-result.pdf');
  return f;
}

test('HACSS admission → approval → activation → registration → student portal workflow', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hacss-test-'));
  const db = openDb(path.join(dir, 'test.db'));
  const { app } = createApp(db, { distDir: path.join(dir, 'dist') });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => {
    server.close();
    try { db.close(); } catch { /* ignore */ }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const anon = new Client(base);
  const admin = new Client(base);
  const parent = new Client(base);
  const student = new Client(base);
  const other = new Client(base);

  let appId;
  let ref;
  let docId;

  await t.test('health check', async () => {
    const r = await anon.get('/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.ok, true);
  });

  await t.test('public application can be submitted and tracked', async () => {
    const bad = await anon.req('POST', '/api/applications', { form: applicationForm({ full_name: '' }) });
    assert.equal(bad.status, 422);
    assert.ok(bad.data.errors.full_name);

    const created = await anon.req('POST', '/api/applications', { form: applicationForm() });
    assert.equal(created.status, 201);
    assert.match(created.data.ref, /^HACSS-ADM-[A-Z0-9]{6}$/);
    ref = created.data.ref;
    appId = created.data.applicationId;

    const wrong = await anon.post('/api/track', { ref, dob: '2011-01-01', parent_email: 'emeka.okafor@example.com' });
    assert.equal(wrong.status, 404);

    const tracked = await anon.post('/api/track', { ref, dob: '2012-05-10', parent_email: 'emeka.okafor@example.com' });
    assert.equal(tracked.status, 200);
    assert.equal(tracked.data.status, 'submitted');
    assert.equal(tracked.data.full_name, 'Chidinma Ada Okafor');
    assert.equal('admin_notes' in tracked.data, false, 'confidential admin notes must not be exposed');
    assert.ok(tracked.data.updates.some((u) => u.type === 'application_received'));

    const ack = await anon.get(tracked.data.acknowledgement_path);
    assert.equal(ack.status, 200);
    assert.equal(ack.headers.get('content-type'), 'application/pdf');
    assert.equal(ack.data.subarray(0, 5).toString(), '%PDF-');
  });

  await t.test('admission records are restricted to authorised staff', async () => {
    assert.equal((await anon.get('/api/admin/applications')).status, 401);
    assert.equal((await anon.get(`/api/admin/applications/${appId}`)).status, 401);
    assert.equal((await anon.get(`/api/admin/applications/${appId}/documents/1`)).status, 401);
    assert.equal((await other.post('/api/auth/login', { identifier: 'nobody@example.com', password: 'Passw0rd!' })).status, 401);
  });

  await t.test('admin signs in, reviews and sees searchable/filterable list + documents', async () => {
    const login = await admin.post('/api/auth/login', { identifier: 'admin@hacss.edu.ng', password: 'Adm1n-Passw0rd!' });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, 'admin');

    const list = await admin.get('/api/admin/applications?search=Chidinma&class=JSS1');
    assert.equal(list.status, 200);
    assert.ok(list.data.applications.some((a) => a.ref === ref && a.class_applying === 'JSS1'));
    assert.equal(list.data.applications.some((a) => a.class_applying === 'SS3'), false);

    const detail = await admin.get(`/api/admin/applications/${appId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.application.full_name, 'Chidinma Ada Okafor');
    assert.ok(detail.data.documents.length >= 2);
    docId = detail.data.documents[0].id;

    const doc = await admin.get(`/api/admin/applications/${appId}/documents/${docId}`);
    assert.equal(doc.status, 200);
    assert.equal(doc.headers.get('content-disposition').includes('inline'), true);
    assert.ok(doc.data.length > 0);
  });

  await t.test('status transitions: under review → additional info → rejected → reopened → approved', async () => {
    const review = await admin.patch(`/api/admin/applications/${appId}/status`, { status: 'under_review' });
    assert.equal(review.status, 200);

    const needInfoNoReason = await admin.patch(`/api/admin/applications/${appId}/status`, { status: 'info_required', requested_info: '' });
    assert.equal(needInfoNoReason.status, 422);
    const needInfo = await admin.patch(`/api/admin/applications/${appId}/status`, {
      status: 'info_required',
      requested_info: 'Upload the latest terminal report and birth certificate.'
    });
    assert.equal(needInfo.status, 200);

    const tracked = await anon.post('/api/track', { ref, dob: '2012-05-10', parent_email: 'emeka.okafor@example.com' });
    assert.equal(tracked.data.status, 'info_required');
    assert.equal(tracked.data.requested_info, 'Upload the latest terminal report and birth certificate.');

    const rejectNoReason = await admin.patch(`/api/admin/applications/${appId}/status`, { status: 'rejected', decision_reason: '' });
    assert.equal(rejectNoReason.status, 422);
    const rejected = await admin.patch(`/api/admin/applications/${appId}/status`, { status: 'rejected', decision_reason: 'Documents did not match name.' });
    assert.equal(rejected.status, 200);

    const approveFromRejected = await admin.patch(`/api/admin/applications/${appId}/status`, { status: 'approved' });
    assert.equal(approveFromRejected.status, 409);

    const reopen = await admin.patch(`/api/admin/applications/${appId}/status`, { status: 'info_required', requested_info: 'Resubmit corrected documents.' });
    assert.equal(reopen.status, 200);

    const notes = await admin.post(`/api/admin/applications/${appId}/notes`, { admin_notes: 'Guardian verified by phone.' });
    assert.equal(notes.status, 200);
  });

  let activation;
  let admissionNumber;

  await t.test('approval creates admission number, class, parent/student accounts and activation links', async () => {
    const approve = await admin.patch(`/api/admin/applications/${appId}/status`, { status: 'approved', class_assigned: 'JSS2' });
    assert.equal(approve.status, 200);
    assert.equal(approve.data.status, 'approved');
    activation = approve.data.activation;
    assert.equal(activation.class_assigned, 'JSS2');
    assert.match(activation.admission_number, /^HACSS\/\d{4}\/\d{4,}$/);
    admissionNumber = activation.admission_number;
    assert.equal(activation.parent.username, 'emeka.okafor@example.com');
    assert.match(activation.parent.link, /\/activate\?token=[a-f0-9]+$/);
    assert.match(activation.student.link, /\/activate\?token=[a-f0-9]+$/);

    // Approved records are locked against further status changes.
    const locked = await admin.patch(`/api/admin/applications/${appId}/status`, { status: 'rejected', decision_reason: 'Changed mind' });
    assert.equal(locked.status, 409);

    const detail = await admin.get(`/api/admin/applications/${appId}`);
    assert.equal(detail.data.accounts.every((a) => a.activation_pending === true), true);
    const actions = detail.data.audit.map((a) => a.action);
    assert.ok(actions.includes('application_approved'));
    assert.ok(actions.includes('application_status_rejected'));
    assert.ok(actions.includes('application_status_under_review'));
  });

  await t.test('inactive accounts cannot sign in before activation', async () => {
    const r = await parent.post('/api/auth/login', { identifier: 'emeka.okafor@example.com', password: 'Parent-Passw0rd!' });
    assert.equal(r.status, 401);
  });

  await t.test('parent activates account and completes online school registration', async () => {
    const token = new URL(activation.parent.link).searchParams.get('token');
    const weak = await parent.post('/api/auth/activate', { token, password: 'weak' });
    assert.equal(weak.status, 422);
    const ok = await parent.post('/api/auth/activate', { token, password: 'Parent-Passw0rd!' });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.user.role, 'parent');

    const overview = await parent.get('/api/parent/overview');
    assert.equal(overview.status, 200);
    assert.equal(overview.data.students.length, 1);
    const studentId = overview.data.students[0].id;
    assert.equal(overview.data.students[0].admission_number, admissionNumber);
    assert.equal(overview.data.students[0].class_name, 'JSS2');

    // Other users (including student) cannot read parent data.
    assert.equal((await anon.get(`/api/parent/students/${studentId}/registration`)).status, 401);
    assert.equal((await admin.post(`/api/parent/students/${studentId}/registration/documents`)).status, 403);

    const saved = await parent.put(`/api/parent/students/${studentId}/registration`, {
      student_phone: '08035551234',
      state_of_origin: 'Imo',
      nationality: 'Nigerian',
      parent_occupation: 'Civil Servant',
      emergency_name: 'Mrs. Ngozi Okafor',
      emergency_relationship: 'Mother',
      emergency_phone: '08035559999',
      prev_school_name: 'St. Mary Primary School',
      prev_class_completed: 'Primary 6'
    });
    assert.equal(saved.status, 200);

    const upload = (label, name, blob) => {
      const f = new FormData();
      f.append('label', label);
      f.append('documents', blob, name);
      return parent.req('POST', `/api/parent/students/${studentId}/registration/documents`, { form: f });
    };
    const birth = await upload('birth_certificate', 'birth.pdf', new Blob([PDF], { type: 'application/pdf' }));
    assert.equal(birth.status, 201);
    const prev = await upload('previous_results', 'results.pdf', new Blob([PDF], { type: 'application/pdf' }));
    assert.equal(prev.status, 201);

    const submitBody = {
      student_phone: '08035551234',
      state_of_origin: 'Imo',
      nationality: 'Nigerian',
      parent_occupation: 'Civil Servant',
      emergency_name: 'Mrs. Ngozi Okafor',
      emergency_relationship: 'Mother',
      emergency_phone: '08035559999',
      prev_school_name: 'St. Mary Primary School',
      prev_class_completed: 'Primary 6',
      declaration_name: 'Mr. Emeka Okafor',
      class_confirmed: true
    };
    const incomplete = await parent.post(`/api/parent/students/${studentId}/registration/submit`, { ...submitBody, class_confirmed: false });
    assert.equal(incomplete.status, 422);
    assert.ok(incomplete.data.errors.class_confirmed);

    const submitted = await parent.post(`/api/parent/students/${studentId}/registration/submit`, submitBody);
    assert.equal(submitted.status, 200);
    assert.equal(submitted.data.confirmation_path, `/api/parent/students/${studentId}/confirmation.pdf`);

    const slip = await parent.get(submitted.data.confirmation_path);
    assert.equal(slip.status, 200);
    assert.equal(slip.headers.get('content-type'), 'application/pdf');
    assert.equal(slip.data.subarray(0, 5).toString(), '%PDF-');

    // Submitted registration is locked.
    const editAfterSubmit = await parent.put(`/api/parent/students/${studentId}/registration`, { nationality: 'Ghanaian' });
    assert.equal(editAfterSubmit.status, 409);

    const detail = await admin.get(`/api/admin/registrations/${studentId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.registration.status, 'submitted');
    assert.equal(detail.data.registration.emergency_name, 'Mrs. Ngozi Okafor');
    assert.equal(detail.data.documents.length, 2);
  });

  await t.test('student activates and accesses the student portal only after approval', async () => {
    const token = new URL(activation.student.link).searchParams.get('token');
    assert.equal((await student.get('/api/student/overview')).status, 401);
    const act = await student.post('/api/auth/activate', { token, password: 'Student-Passw0rd!' });
    assert.equal(act.status, 200);
    assert.equal(act.data.user.role, 'student');

    const overview = await student.get('/api/student/overview');
    assert.equal(overview.status, 200);
    assert.equal(overview.data.student.admission_number, admissionNumber);
    assert.equal(overview.data.student.class_name, 'JSS2');
    assert.equal(overview.data.registration.status, 'submitted');
    assert.equal(overview.data.parent.full_name, 'Mr. Emeka Okafor');
    assert.equal(overview.data.documents.length, 2);

    assert.equal((await student.get('/api/admin/applications')).status, 403);
    assert.equal((await student.get('/api/parent/overview')).status, 403);
  });
});
