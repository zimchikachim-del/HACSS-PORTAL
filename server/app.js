'use strict';

const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const multer = require('multer');

const { ensureSeedAdmin, hashPassword, verifyPassword, tokenHash, randomToken, nowIso } = require('./db');
const V = require('./validate');
const auth = require('./auth');
const { notifyApplicant, channelConfig } = require('./notify');
const { acknowledgementPdf, confirmationPdf } = require('./pdf');

const PASSPORT_FIELDS = ['passport'];
const DOC_FIELDS = ['documents'];

const REG_REQUIRED_LABEL = {
  birth_certificate: 'Birth certificate / age declaration',
  previous_results: 'Previous school results / testimonial',
  other: 'Other supporting document'
};

function createApp(db, { distDir } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  const seed = ensureSeedAdmin(db);

  // Seed one teacher account (useful for the staff dashboard) if none exists.
  if (!db.get("SELECT id FROM users WHERE role = 'teacher' LIMIT 1")) {
    const tUser = (process.env.TEACHER_USERNAME || 'teacher').toLowerCase();
    const tPass = process.env.TEACHER_PASSWORD || `Staff-${randomToken(4)}!`;
    if (!db.get('SELECT id FROM users WHERE username = ?', [tUser])) {
      db.run(
        `INSERT INTO users (role, username, email, full_name, password_hash, active, created_at)
         VALUES ('teacher', ?, ?, 'Academic Staff (Teacher)', ?, 1, ?)`,
        [tUser, process.env.TEACHER_EMAIL || 'staff@hacss.edu.ng', hashPassword(tPass), nowIso()]
      );
    }
  }

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '200kb' }));

  // Same-origin guard for state-changing requests (defence in depth on top of SameSite cookies).
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api')) return next();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (origin) {
      try {
        const o = new URL(origin);
        if (o.host !== req.headers.host) return res.status(403).json({ error: 'Cross-origin request blocked.' });
      } catch {
        return res.status(403).json({ error: 'Cross-origin request blocked.' });
      }
    }
    return next();
  });

  // Lightweight in-memory rate limiting for abuse-prone endpoints.
  const buckets = new Map();
  function limit(name, max, windowMs) {
    return (req, res, next) => {
      const key = `${name}:${req.ip}`;
      const now = Date.now();
      const entry = buckets.get(key);
      if (!entry || entry.reset < now) {
        buckets.set(key, { count: 1, reset: now + windowMs });
        return next();
      }
      entry.count += 1;
      if (entry.count > max) {
        res.setHeader('Retry-After', Math.ceil((entry.reset - now) / 1000));
        return res.status(429).json({ error: 'Too many requests. Please wait and try again.' });
      }
      return next();
    };
  }

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 6, fields: 60 },
    defParamCharset: 'utf8'
  });

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const baseUrl = (req) => process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`;

  function streamDocument(res, row, forceDownload = false) {
    const name = V.safeFilename(row.filename);
    res.setHeader('Content-Type', row.mime);
    res.setHeader('Content-Length', row.size);
    res.setHeader('Content-Disposition', `${forceDownload ? 'attachment' : 'inline'}; filename="${name.replace(/"/g, '')}"`);
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox"); // neutralise any active content in uploaded files
    res.end(Buffer.from(row.data));
  }

  /* ----------------------------- public meta ----------------------------- */

  app.get('/api/health', (req, res) => res.json({ ok: true, service: 'hacss-portal' }));

  app.get('/api/meta', (req, res) => {
    res.json({
      school: 'Holy Angels Comprehensive Secondary School',
      shortName: 'HACSS',
      classes: V.CLASSES,
      statuses: V.STATUSES.map((s) => ({ value: s, label: V.STATUS_LABELS[s] }))
    });
  });

  /* --------------------------- admission submit -------------------------- */

  app.post(
    '/api/applications',
    limit('apply', 10, 60 * 60 * 1000),
    upload.fields([{ name: 'passport', maxCount: 1 }, { name: 'documents', maxCount: 5 }]),
    wrap(async (req, res) => {
      const { errors, data } = V.validateApplication(req.body || {});
      const passport = req.files?.passport?.[0];
      const docs = req.files?.documents || [];

      const passportError = V.validatePassport(passport);
      if (passportError) errors.passport = passportError;
      if (docs.length > 5) errors.documents = 'You may upload up to 5 supporting documents.';
      const docErrors = [];
      for (const f of docs) {
        const e = V.validateSupportingFile(f);
        if (e) docErrors.push(e);
      }
      if (docErrors.length) errors.documents = docErrors.join(' ');

      if (Object.keys(errors).length) {
        return res.status(422).json({ error: 'Please correct the highlighted fields.', errors });
      }

      const now = nowIso();
      const today = now.slice(0, 10);
      let ref;
      do {
        ref = `HACSS-ADM-${randomToken(3).toUpperCase()}`;
      } while (db.get('SELECT id FROM applications WHERE ref = ?', [ref]));

      db.exec('BEGIN');
      let appId;
      try {
        const r = db.run(
          `INSERT INTO applications (ref, full_name, dob, gender, class_applying, home_address, previous_school,
             parent_name, relationship, parent_phone, parent_email, parent_address, academic_records, medical_info,
             consented, consent_name, consent_at, date_of_application, status, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'submitted', ?, ?)`,
          [
            ref, data.full_name, data.dob, data.gender, data.class_applying, data.home_address, data.previous_school || null,
            data.parent_name, data.relationship, data.parent_phone, data.parent_email, data.parent_address,
            data.academic_records || null, data.medical_info || null, 1, data.consent_name, now, today, now, now
          ]
        );
        appId = Number(r.lastInsertRowid);
        const insertDoc = (kind, label, file) => {
          db.run(
            `INSERT INTO application_documents (application_id, kind, label, filename, mime, size, data, uploaded_at)
             VALUES (?,?,?,?,?,?,?,?)`,
            [appId, kind, label || null, V.safeFilename(file.originalname), file.mimetype, file.size, new Uint8Array(file.buffer), now]
          );
        };
        insertDoc('passport', 'Passport photograph', passport);
        for (const d of docs) insertDoc('supporting', 'Supporting document', d);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }

      const application = db.get('SELECT * FROM applications WHERE id = ?', [appId]);
      auth.audit(db, null, 'application_submitted', { applicationId: appId, detail: { ref, class: data.class_applying } });
      const deliveries = await notifyApplicant(db, {
        application,
        type: 'application_received',
        title: 'Application received',
        body: `Your application (ref ${ref}) for ${data.class_applying} has been received. Track it online with your reference number, the student's date of birth and this email address.`
      });
      auth.audit(db, null, 'notification_dispatched', { applicationId: appId, detail: { type: 'application_received', deliveries } });

      res.status(201).json({ ref, date_of_application: today, applicationId: appId });
    })
  );

  /* ------------------------------- tracking ------------------------------- */

  function verifyTracking(req, res) {
    const payload = req.method === 'GET' ? req.query || {} : req.body || {};
    const { errors, data } = V.validateTracking(payload);
    if (Object.keys(errors).length) {
      res.status(422).json({ error: 'Please correct the highlighted fields.', errors });
      return null;
    }
    const appRow = db.get('SELECT * FROM applications WHERE ref = ?', [data.ref]);
    const ok = appRow && appRow.dob === data.dob && appRow.parent_email.toLowerCase() === data.parent_email;
    if (!ok) {
      res.status(404).json({ error: 'No application matches those details. Please check the reference number, date of birth and email address.' });
      return null;
    }
    return appRow;
  }

  app.post('/api/track', limit('track', 30, 15 * 60 * 1000), (req, res) => {
    const application = verifyTracking(req, res);
    if (!application) return;
    const notifications = db
      .all(
        `SELECT type, title, body, created_at FROM notifications
          WHERE application_id = ? AND audience IN ('applicant','parent') ORDER BY id DESC LIMIT 20`,
        [application.id]
      );
    const student = db.get('SELECT id FROM students WHERE application_id = ?', [application.id]);
    res.json({
      ref: application.ref,
      full_name: application.full_name,
      class_applying: application.class_applying,
      date_of_application: application.date_of_application,
      status: application.status,
      status_label: V.STATUS_LABELS[application.status],
      requested_info: application.status === 'info_required' ? application.requested_info : null,
      decision_reason: application.status === 'rejected' ? application.decision_reason : null,
      next_step:
        application.status === 'approved'
          ? student
            ? 'Admission approved. Activate your parent account using the instructions sent to you, then sign in to complete online school registration.'
            : 'Admission approved.'
          : application.status === 'rejected'
            ? 'Admission was not successful for this cycle. See the reason above.'
            : application.status === 'info_required'
              ? 'Please respond to the information request by contacting the Admissions Office with your reference number.'
              : 'Your application is being processed. Check back later for updates.',
      updates: notifications,
      acknowledgement_path: `/api/track/acknowledgement?ref=${encodeURIComponent(application.ref)}&dob=${encodeURIComponent(application.dob)}&parent_email=${encodeURIComponent(application.parent_email)}`
    });
  });

  app.get(
    '/api/track/acknowledgement',
    limit('ack', 30, 15 * 60 * 1000),
    wrap(async (req, res) => {
      const application = verifyTracking(req, res);
      if (!application) return;
      const pdf = await acknowledgementPdf(application);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="HACSS-acknowledgement-${application.ref}.pdf"`);
      res.end(pdf);
    })
  );

  /* -------------------------------- auth --------------------------------- */

  app.post('/api/auth/login', limit('login', 20, 15 * 60 * 1000), (req, res) => {
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!identifier || !password) return res.status(422).json({ error: 'Enter your username/email and password.' });
    const user = db.get('SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ?', [identifier, identifier]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    if (!user.active) {
      return res.status(403).json({ error: 'This account has not been activated yet. Use the activation link sent to you.' });
    }
    const session = auth.createSession(db, user.id);
    auth.setSessionCookie(req, res, session.token, session.maxAgeSeconds);
    auth.audit(db, { id: user.id, full_name: user.full_name, role: user.role }, 'login');
    res.json({ user: { id: user.id, role: user.role, username: user.username, full_name: user.full_name, email: user.email } });
  });

  app.post('/api/auth/logout', (req, res) => {
    auth.destroySession(db, req);
    auth.clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = auth.currentUser(db, req);
    if (!user) return res.status(401).json({ error: 'Not signed in.' });
    res.json({ user });
  });

  app.post(
    '/api/auth/activate',
    limit('activate', 20, 15 * 60 * 1000),
    wrap(async (req, res) => {
      const token = String(req.body?.token || '');
      const password = String(req.body?.password || '');
      const pwErr = V.validatePassword(password);
      if (pwErr) return res.status(422).json({ error: pwErr });
      const user = db.get('SELECT * FROM users WHERE activation_token = ?', [token]);
      if (!user || !user.activation_expires || user.activation_expires < nowIso()) {
        return res.status(400).json({ error: 'This activation link is invalid or has expired. Contact the school office for a new link.' });
      }
      db.run('UPDATE users SET password_hash = ?, active = 1, activation_token = NULL, activation_expires = NULL WHERE id = ?', [
        hashPassword(password),
        user.id
      ]);
      auth.audit(db, { id: user.id, full_name: user.full_name, role: user.role }, 'account_activated');
      const session = auth.createSession(db, user.id);
      auth.setSessionCookie(req, res, session.token, session.maxAgeSeconds);
      res.json({ user: { id: user.id, role: user.role, username: user.username, full_name: user.full_name } });
    })
  );

  /* ------------------------ notifications helper ------------------------- */

  function listNotifications(userId, audience) {
    return db.all(
      `SELECT id, type, title, body, application_id, student_id, read_at, created_at
         FROM notifications
        WHERE (user_id = ? OR (user_id IS NULL AND audience = ?))
        ORDER BY id DESC LIMIT 50`,
      [userId, audience]
    );
  }

  function markNotificationRead(req, res) {
    const row = db.get('SELECT id, user_id FROM notifications WHERE id = ?', [Number(req.params.id)]);
    if (!row) return res.status(404).json({ error: 'Notification not found.' });
    if (row.user_id === null) return res.status(403).json({ error: 'This notification is not addressed to you.' });
    if (row.user_id !== req.user.id) return res.status(403).json({ error: 'This notification is not addressed to you.' });
    db.run('UPDATE notifications SET read_at = ? WHERE id = ?', [nowIso(), row.id]);
    res.json({ ok: true });
  }

  app.get('/api/notifications', auth.requireRole(db, 'parent', 'student', 'admin', 'teacher'), (req, res) => {
    res.json({ notifications: listNotifications(req.user.id, req.user.role) });
  });
  app.post('/api/notifications/:id/read', auth.requireRole(db, 'parent', 'student', 'admin', 'teacher'), markNotificationRead);

  /* ---------------------------- parent portal ---------------------------- */

  function parentStudent(req, res) {
    const student = db.get('SELECT * FROM students WHERE id = ? AND parent_user_id = ?', [Number(req.params.id), req.user.id]);
    if (!student) {
      res.status(404).json({ error: 'Student record not found.' });
      return null;
    }
    return student;
  }

  function registrationView(student) {
    let reg = db.get('SELECT * FROM registrations WHERE student_id = ?', [student.id]);
    if (!reg) {
      db.run('INSERT INTO registrations (student_id, status, updated_at) VALUES (?, ?, ?)', [student.id, 'in_progress', nowIso()]);
      reg = db.get('SELECT * FROM registrations WHERE student_id = ?', [student.id]);
    }
    const docs = db
      .all('SELECT id, label, filename, mime, size, uploaded_at FROM registration_documents WHERE registration_id = ? ORDER BY id', [reg.id])
      .map((d) => ({ ...d, label_text: REG_REQUIRED_LABEL[d.label] || d.label }));
    return { reg, docs };
  }

  function validateRegistrationFields(body, { forSubmit = false } = {}) {
    const errors = {};
    const data = {};
    const short = (k, max, required, label) => {
      const v = V.str(body[k]);
      data[k] = v;
      if (required && v.length < 2) errors[k] = `${label} is required.`;
      else if (v.length > max) errors[k] = `${label} is too long (max ${max} characters).`;
    };
    short('student_phone', 30, false, 'Student phone');
    if (data.student_phone && V.phoneDigits(data.student_phone).length < 8) errors.student_phone = 'Enter a valid phone number.';
    short('state_of_origin', 60, forSubmit, 'State of origin');
    short('nationality', 60, forSubmit, 'Nationality');
    short('religion', 60, false, 'Religion');
    short('blood_group', 8, false, 'Blood group');
    short('allergies', 300, false, 'Medical notes / allergies');
    short('parent_occupation', 100, forSubmit, 'Parent occupation');
    short('parent_work_address', 200, false, 'Parent work address');
    short('emergency_name', 120, forSubmit, 'Emergency contact name');
    short('emergency_relationship', 60, forSubmit, 'Emergency contact relationship');
    short('emergency_phone', 30, forSubmit, 'Emergency contact phone');
    if (forSubmit && data.emergency_phone && V.phoneDigits(data.emergency_phone).length < 8) errors.emergency_phone = 'Enter a valid phone number.';
    if (data.emergency_phone && V.phoneDigits(data.emergency_phone).length >= 8) data.emergency_phone = V.normalizePhone(data.emergency_phone);
    if (data.student_phone) data.student_phone = V.normalizePhone(data.student_phone);
    short('emergency_address', 200, false, 'Emergency contact address');
    short('prev_school_name', 160, forSubmit, 'Previous school name');
    short('prev_school_address', 200, false, 'Previous school address');
    short('prev_class_completed', 60, forSubmit, 'Last class completed');
    short('prev_school_results', 1500, false, 'Previous school results');
    short('declaration_name', 120, forSubmit, 'Declaration name');
    data.class_confirmed = V.str(body.class_confirmed) === 'true' || body.class_confirmed === true;
    if (forSubmit && !data.class_confirmed) errors.class_confirmed = 'Confirm the class placement.';
    return { errors, data };
  }

  app.get('/api/parent/overview', auth.requireRole(db, 'parent'), (req, res) => {
    const students = db
      .all('SELECT s.id, s.admission_number, s.full_name, s.class_name, s.dob, s.gender, s.created_at FROM students s WHERE s.parent_user_id = ? ORDER BY s.id', [req.user.id])
      .map((s) => {
        const r = db.get('SELECT status, submitted_at FROM registrations WHERE student_id = ?', [s.id]);
        return { ...s, registration_status: r?.status || 'in_progress', registration_submitted_at: r?.submitted_at || null };
      });
    res.json({ parent: req.user, students });
  });

  app.get('/api/parent/students/:id/registration', auth.requireRole(db, 'parent'), (req, res) => {
    const student = parentStudent(req, res);
    if (!student) return;
    const { reg, docs } = registrationView(student);
    const application = db.get('SELECT * FROM applications WHERE id = ?', [student.application_id]);
    res.json({
      student,
      application: {
        ref: application.ref,
        full_name: application.full_name,
        dob: application.dob,
        gender: application.gender,
        class_applying: application.class_applying,
        home_address: application.home_address,
        previous_school: application.previous_school,
        parent_name: application.parent_name,
        relationship: application.relationship,
        parent_phone: application.parent_phone,
        parent_email: application.parent_email,
        parent_address: application.parent_address,
        academic_records: application.academic_records,
        medical_info: application.medical_info
      },
      registration: reg,
      documents: docs,
      labels: REG_REQUIRED_LABEL
    });
  });

  app.put('/api/parent/students/:id/registration', auth.requireRole(db, 'parent'), (req, res) => {
    const student = parentStudent(req, res);
    if (!student) return;
    const { reg } = registrationView(student);
    if (reg.status === 'submitted') return res.status(409).json({ error: 'Registration has been submitted and is now locked.' });
    const { errors, data } = validateRegistrationFields(req.body || {}, { forSubmit: false });
    if (Object.keys(errors).length) return res.status(422).json({ error: 'Please correct the highlighted fields.', errors });
    db.run(
      `UPDATE registrations SET student_phone=?, state_of_origin=?, nationality=?, religion=?, blood_group=?, allergies=?,
         parent_occupation=?, parent_work_address=?, emergency_name=?, emergency_relationship=?, emergency_phone=?, emergency_address=?,
         prev_school_name=?, prev_school_address=?, prev_class_completed=?, prev_school_results=?, class_confirmed=?, declaration_name=?, updated_at=?
       WHERE id = ?`,
      [
        data.student_phone || null, data.state_of_origin || null, data.nationality || null, data.religion || null, data.blood_group || null,
        data.allergies || null, data.parent_occupation || null, data.parent_work_address || null, data.emergency_name || null,
        data.emergency_relationship || null, data.emergency_phone || null, data.emergency_address || null, data.prev_school_name || null,
        data.prev_school_address || null, data.prev_class_completed || null, data.prev_school_results || null,
        data.class_confirmed ? 1 : 0, data.declaration_name || null, nowIso(), reg.id
      ]
    );
    req.user && auth.audit(db, req.user, 'registration_saved', { applicationId: student.application_id, studentId: student.id });
    res.json({ ok: true, saved_at: nowIso() });
  });

  app.post(
    '/api/parent/students/:id/registration/documents',
    auth.requireRole(db, 'parent'),
    upload.fields([{ name: 'documents', maxCount: 4 }]),
    wrap(async (req, res) => {
      const student = parentStudent(req, res);
      if (!student) return;
      const { reg } = registrationView(student);
      if (reg.status === 'submitted') return res.status(409).json({ error: 'Registration has been submitted and is now locked.' });
      const label = V.str(req.body?.label);
      if (!REG_REQUIRED_LABEL[label]) return res.status(422).json({ error: 'Choose a valid document type.' });
      const files = req.files?.documents || [];
      if (!files.length) return res.status(422).json({ error: 'Select at least one file to upload.' });
      const errors = files.map(V.validateSupportingFile).filter(Boolean);
      if (errors.length) return res.status(422).json({ error: errors.join(' ') });
      const now = nowIso();
      for (const f of files) {
        db.run(
          `INSERT INTO registration_documents (registration_id, label, filename, mime, size, data, uploaded_at)
           VALUES (?,?,?,?,?,?,?)`,
          [reg.id, label, V.safeFilename(f.originalname), f.mimetype, f.size, new Uint8Array(f.buffer), now]
        );
      }
      auth.audit(db, req.user, 'registration_document_uploaded', { applicationId: student.application_id, studentId: student.id, detail: { label, count: files.length } });
      res.status(201).json({ ok: true, documents: registrationView(student).docs });
    })
  );

  app.get(
    '/api/parent/students/:id/registration/documents/:docId',
    auth.requireRole(db, 'parent'),
    wrap(async (req, res) => {
      const student = parentStudent(req, res);
      if (!student) return;
      const { reg } = registrationView(student);
      const doc = db.get('SELECT * FROM registration_documents WHERE id = ? AND registration_id = ?', [Number(req.params.docId), reg.id]);
      if (!doc) return res.status(404).json({ error: 'Document not found.' });
      auth.audit(db, req.user, 'registration_document_viewed', { applicationId: student.application_id, studentId: student.id, detail: { document_id: doc.id, filename: doc.filename } });
      streamDocument(res, doc, req.query.download === '1');
    })
  );

  app.delete('/api/parent/students/:id/registration/documents/:docId', auth.requireRole(db, 'parent'), (req, res) => {
    const student = parentStudent(req, res);
    if (!student) return;
    const { reg } = registrationView(student);
    if (reg.status === 'submitted') return res.status(409).json({ error: 'Registration has been submitted and is now locked.' });
    const doc = db.get('SELECT id, label, filename FROM registration_documents WHERE id = ? AND registration_id = ?', [Number(req.params.docId), reg.id]);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    db.run('DELETE FROM registration_documents WHERE id = ?', [doc.id]);
    auth.audit(db, req.user, 'registration_document_removed', { applicationId: student.application_id, studentId: student.id, detail: { label: doc.label, filename: doc.filename } });
    res.json({ ok: true });
  });

  app.post(
    '/api/parent/students/:id/registration/submit',
    auth.requireRole(db, 'parent'),
    wrap(async (req, res) => {
      const student = parentStudent(req, res);
      if (!student) return;
      const { reg, docs } = registrationView(student);
      if (reg.status === 'submitted') return res.status(409).json({ error: 'Registration has already been submitted.' });
      const { errors, data } = validateRegistrationFields(req.body || {}, { forSubmit: true });
      const hasBirth = docs.some((d) => d.label === 'birth_certificate');
      const hasResults = docs.some((d) => d.label === 'previous_results');
      if (!hasBirth) errors.documents = 'Upload the birth certificate or age declaration.';
      else if (!hasResults) errors.documents = 'Upload the previous school results or testimonial.';
      if (Object.keys(errors).length) return res.status(422).json({ error: 'Complete the required registration details before submitting.', errors });

      const now = nowIso();
      db.run(
        `UPDATE registrations SET student_phone=?, state_of_origin=?, nationality=?, religion=?, blood_group=?, allergies=?,
           parent_occupation=?, parent_work_address=?, emergency_name=?, emergency_relationship=?, emergency_phone=?, emergency_address=?,
           prev_school_name=?, prev_school_address=?, prev_class_completed=?, prev_school_results=?, class_confirmed=?, declaration_name=?,
           declaration_at=?, status='submitted', submitted_at=?, updated_at=?
         WHERE id = ?`,
        [
          data.student_phone || null, data.state_of_origin, data.nationality, data.religion || null, data.blood_group || null, data.allergies || null,
          data.parent_occupation, data.parent_work_address || null, data.emergency_name, data.emergency_relationship, data.emergency_phone,
          data.emergency_address || null, data.prev_school_name, data.prev_school_address || null, data.prev_class_completed,
          data.prev_school_results || null, 1, data.declaration_name, now, now, now, reg.id
        ]
      );
      const application = db.get('SELECT * FROM applications WHERE id = ?', [student.application_id]);
      auth.audit(db, req.user, 'registration_submitted', { applicationId: student.application_id, studentId: student.id, detail: { admission_number: student.admission_number, class: student.class_name } });
      const deliveries = await notifyApplicant(db, {
        application,
        type: 'registration_submitted',
        title: 'Online registration received',
        body: `Registration for ${student.full_name} (${student.admission_number}, ${student.class_name}) has been submitted successfully. Download the confirmation slip from the parent portal.`,
        audiences: ['parent', 'student', 'admin'],
        studentId: student.id
      });
      auth.audit(db, req.user, 'notification_dispatched', { applicationId: student.application_id, studentId: student.id, detail: { type: 'registration_submitted', deliveries } });
      res.json({ ok: true, submitted_at: now, confirmation_path: `/api/parent/students/${student.id}/confirmation.pdf` });
    })
  );

  app.get(
    '/api/parent/students/:id/confirmation.pdf',
    auth.requireRole(db, 'parent', 'admin', 'teacher'),
    wrap(async (req, res) => {
      let student;
      if (req.user.role === 'parent') student = parentStudent(req, res);
      else student = db.get('SELECT * FROM students WHERE id = ?', [Number(req.params.id)]);
      if (!student) return res.status(404).json({ error: 'Student record not found.' });
      const reg = db.get('SELECT * FROM registrations WHERE student_id = ?', [student.id]);
      if (!reg || reg.status !== 'submitted') return res.status(409).json({ error: 'Registration has not been submitted yet.' });
      const pdf = await confirmationPdf({ student, registration: reg });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="HACSS-registration-${student.admission_number.replace(/\//g, '-')}.pdf"`);
      res.end(pdf);
    })
  );

  /* --------------------------- student portal ---------------------------- */

  app.get('/api/student/overview', auth.requireRole(db, 'student'), (req, res) => {
    const student = db.get('SELECT * FROM students WHERE student_user_id = ?', [req.user.id]);
    if (!student) return res.status(404).json({ error: 'Student profile not found.' });
    const reg = db.get('SELECT * FROM registrations WHERE student_id = ?', [student.id]);
    const parent = db.get('SELECT full_name, phone, email FROM users WHERE id = ?', [student.parent_user_id]);
    const docs = reg
      ? db.all('SELECT id, label, filename, mime, size, uploaded_at FROM registration_documents WHERE registration_id = ?', [reg.id]).map((d) => ({ ...d, label_text: REG_REQUIRED_LABEL[d.label] || d.label }))
      : [];
    const application = db.get('SELECT ref, class_applying, date_of_application, status FROM applications WHERE id = ?', [student.application_id]);
    res.json({
      student: { ...student, dob: student.dob },
      application,
      parent,
      registration: reg || { status: 'in_progress' },
      documents: docs
    });
  });

  /* ----------------------- staff: admission dashboard -------------------- */

  const staffView = auth.requireRole(db, 'admin', 'teacher');

  app.get('/api/admin/applications', staffView, (req, res) => {
    const q = V.str(req.query.q).toLowerCase().slice(0, 80);
    const cls = V.str(req.query.class).toUpperCase();
    const status = V.str(req.query.status);
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = 20;
    const where = [];
    const params = [];
    if (q) {
      where.push('(lower(a.full_name) LIKE ? OR lower(a.ref) LIKE ? OR lower(a.parent_name) LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (cls && V.CLASSES.includes(cls)) {
      where.push('a.class_applying = ?');
      params.push(cls);
    }
    if (status && V.STATUSES.includes(status)) {
      where.push('a.status = ?');
      params.push(status);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db.get(`SELECT count(*) AS n FROM applications a ${clause}`, params).n;
    const rows = db.all(
      `SELECT a.id, a.ref, a.full_name, a.class_applying, a.gender, a.parent_name, a.parent_phone, a.parent_email,
              a.date_of_application, a.status, a.updated_at,
              (SELECT count(*) FROM application_documents d WHERE d.application_id = a.id) AS document_count,
              EXISTS(SELECT 1 FROM students s WHERE s.application_id = a.id) AS enrolled
         FROM applications a ${clause}
        ORDER BY a.id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize]
    );
    const counts = {};
    for (const s of V.STATUSES) counts[s] = db.get('SELECT count(*) AS n FROM applications WHERE status = ?', [s]).n;
    res.json({ applications: rows, total, page, pageSize, counts, total_all: Object.values(counts).reduce((a, b) => a + b, 0) });
  });

  app.get('/api/admin/applications/:id', staffView, (req, res) => {
    const application = db.get('SELECT * FROM applications WHERE id = ?', [Number(req.params.id)]);
    if (!application) return res.status(404).json({ error: 'Application not found.' });
    const documents = db.all(
      'SELECT id, kind, label, filename, mime, size, uploaded_at FROM application_documents WHERE application_id = ? ORDER BY id',
      [application.id]
    );
    const student = db.get('SELECT * FROM students WHERE application_id = ?', [application.id]) || null;
    let accounts = null;
    let registration = null;
    if (student) {
      accounts = db
        .all(
          `SELECT u.id, u.role, u.username, u.full_name, u.email, u.active, u.activation_expires, u.created_at
             FROM users u WHERE u.id IN (?, ?)`,
          [student.parent_user_id, student.student_user_id]
        )
        .map((u) => ({ ...u, activation_pending: !u.active }));
      registration = db.get('SELECT * FROM registrations WHERE student_id = ?', [student.id]) || null;
    }
    const auditTrail = db.all(
      'SELECT id, actor_name, actor_role, action, detail, created_at FROM audit_log WHERE application_id = ? ORDER BY id DESC LIMIT 100',
      [application.id]
    );
    const deliveries = db.all(
      'SELECT id, channel, recipient, type, status, error, created_at FROM deliveries WHERE application_id = ? ORDER BY id DESC LIMIT 50',
      [application.id]
    );
    const notifications = db.all(
      "SELECT id, audience, type, title, body, created_at FROM notifications WHERE application_id = ? ORDER BY id DESC LIMIT 50",
      [application.id]
    );
    res.json({ application, documents, student, accounts, registration, audit: auditTrail, deliveries, notifications, status_labels: V.STATUS_LABELS });
  });

  app.get('/api/admin/applications/:id/documents/:docId', staffView, (req, res) => {
    const doc = db.get(
      'SELECT d.* FROM application_documents d JOIN applications a ON a.id = d.application_id WHERE d.id = ? AND d.application_id = ?',
      [Number(req.params.docId), Number(req.params.id)]
    );
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    auth.audit(db, req.user, 'document_viewed', { applicationId: Number(req.params.id), detail: { document_id: doc.id, filename: doc.filename } });
    streamDocument(res, doc, req.query.download === '1');
  });

  function nextAdmissionNumber() {
    const year = new Date().getFullYear();
    for (let n = 1; n < 100000; n += 1) {
      const candidate = `HACSS/${year}/${String(n).padStart(4, '0')}`;
      if (!db.get('SELECT id FROM students WHERE admission_number = ?', [candidate])) return candidate;
    }
    throw new Error('Could not allocate admission number');
  }

  function studentUsernameFromAdmission(admissionNumber) {
    return admissionNumber.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  app.patch(
    '/api/admin/applications/:id/status',
    auth.requireRole(db, 'admin'),
    wrap(async (req, res) => {
      const application = db.get('SELECT * FROM applications WHERE id = ?', [Number(req.params.id)]);
      if (!application) return res.status(404).json({ error: 'Application not found.' });
      const next = V.str(req.body?.status);
      if (!V.STATUSES.includes(next)) return res.status(422).json({ error: 'Invalid status.' });
      if (application.status === 'approved') {
        return res.status(409).json({ error: 'Approved admission records are locked and cannot be changed without a separate administrative reversal.' });
      }
      if (next === 'approved' && application.status === 'rejected') {
        return res.status(409).json({ error: 'A rejected application must be re-opened by requesting information before approval.' });
      }
      if (next === application.status) return res.status(400).json({ error: 'Application already has this status.' });

      const requestedInfo = V.str(req.body?.requested_info).slice(0, 1000);
      const decisionReason = V.str(req.body?.decision_reason).slice(0, 1000);
      const adminNotes = req.body?.admin_notes !== undefined ? V.str(req.body.admin_notes).slice(0, 2000) : null;

      if (next === 'info_required' && requestedInfo.length < 5) {
        return res.status(422).json({ error: 'Describe what additional information is required.' });
      }
      if (next === 'rejected' && decisionReason.length < 5) {
        return res.status(422).json({ error: 'Record the reason for rejecting the application.' });
      }

      const now = nowIso();
      const prevStatus = application.status;

      if (next === 'approved') {
        const assignedClass = V.CLASSES.includes(V.str(req.body?.class_assigned).toUpperCase())
          ? V.str(req.body.class_assigned).toUpperCase()
          : application.class_applying;
        let studentId = null;
        let activation = null;
        db.exec('BEGIN');
        try {
          const admissionNumber = nextAdmissionNumber();
          const parentUser = db.get('SELECT id, username FROM users WHERE lower(username) = ?', [application.parent_email.toLowerCase()]);
          if (parentUser && db.get('SELECT id FROM students WHERE parent_user_id = ?', [parentUser.id])) {
            db.exec('ROLLBACK');
            return res.status(409).json({ error: 'The parent email is already linked to another student. Use a different guardian email.' });
          }
          let parentId = parentUser?.id;
          if (!parentId) {
            const r = db.run(
              `INSERT INTO users (role, username, email, full_name, phone, active, created_at)
               VALUES ('parent', ?, ?, ?, ?, 0, ?)`,
              [application.parent_email.toLowerCase(), application.parent_email.toLowerCase(), application.parent_name, application.parent_phone, now]
            );
            parentId = Number(r.lastInsertRowid);
          }
          const stuUsername = studentUsernameFromAdmission(admissionNumber);
          const sr = db.run(
            `INSERT INTO users (role, username, email, full_name, active, created_at)
             VALUES ('student', ?, NULL, ?, 0, ?)`,
            [stuUsername, application.full_name, now]
          );
          const studentIdNew = Number(sr.lastInsertRowid);
          const st = db.run(
            `INSERT INTO students (application_id, admission_number, full_name, dob, gender, class_name, parent_user_id, student_user_id, created_at)
             VALUES (?,?,?,?,?,?,?,?,?)`,
            [application.id, admissionNumber, application.full_name, application.dob, application.gender, assignedClass, parentId, studentIdNew, now]
          );
          studentId = Number(st.lastInsertRowid);
          db.run('INSERT INTO registrations (student_id, status, prev_school_name, updated_at) VALUES (?, ?, ?, ?)', [studentId, 'in_progress', application.previous_school || null, now]);
          const parentToken = auth.issueActivationToken(db, parentId);
          const studentToken = auth.issueActivationToken(db, studentIdNew);
          db.run(
            `UPDATE applications SET status = 'approved', requested_info = NULL, decision_reason = NULL, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?`,
            [req.user.id, now, now, application.id]
          );
          db.exec('COMMIT');
          activation = {
            admission_number: admissionNumber,
            class_assigned: assignedClass,
            parent: { username: application.parent_email.toLowerCase(), link: `${baseUrl(req)}/activate?token=${parentToken}`, expires_at: new Date(Date.now() + 14 * 864e5).toISOString() },
            student: { username: stuUsername, link: `${baseUrl(req)}/activate?token=${studentToken}`, expires_at: new Date(Date.now() + 14 * 864e5).toISOString() }
          };
          auth.audit(db, req.user, 'application_approved', {
            applicationId: application.id,
            studentId,
            detail: { from: prevStatus, admission_number: admissionNumber, class: assignedClass, admin_notes: adminNotes || undefined }
          });
          const deliveries = await notifyApplicant(db, {
            application: { ...application, status: 'approved' },
            type: 'admission_approved',
            title: 'Admission approved',
            body:
              `Congratulations — ${application.full_name} has been offered admission into ${assignedClass} with admission number ${admissionNumber}. ` +
              `Activate the parent account (username: ${activation.parent.username}) using the secure link sent separately, then sign in to complete online school registration. ` +
              `Parent activation link: ${activation.parent.link} (valid 14 days).`,
            audiences: ['parent', 'student', 'admin'],
            studentId
          });
          auth.audit(db, req.user, 'notification_dispatched', { applicationId: application.id, studentId, detail: { type: 'admission_approved', deliveries } });
          return res.json({ ok: true, status: 'approved', activation, deliveries });
        } catch (e) {
          try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
          throw e;
        }
      }

      // Non-approval status transitions: under_review, info_required, rejected, submitted
      db.run(
        `UPDATE applications SET status = ?, requested_info = ?, decision_reason = ?,
           admin_notes = COALESCE(?, admin_notes), decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?`,
        [
          next,
          next === 'info_required' ? requestedInfo : null,
          next === 'rejected' ? decisionReason : null,
          adminNotes === null || adminNotes === '' ? null : adminNotes,
          next === 'rejected' ? req.user.id : null,
          next === 'rejected' ? now : null,
          now,
          application.id
        ]
      );
      auth.audit(db, req.user, `application_status_${next}`, {
        applicationId: application.id,
        detail: {
          from: prevStatus,
          to: next,
          requested_info: next === 'info_required' ? requestedInfo : undefined,
          reason: next === 'rejected' ? decisionReason : undefined,
          admin_notes: adminNotes || undefined
        }
      });

      let deliveries = [];
      const notifyMap = {
        under_review: {
          type: 'application_under_review',
          title: 'Application under review',
          body: `Your application ${application.ref} is now under review by the Admissions Office.`
        },
        info_required: {
          type: 'info_requested',
          title: 'Additional information requested',
          body: `Additional information is required for application ${application.ref}: ${requestedInfo}. Please contact the Admissions Office quoting your reference number.`
        },
        rejected: {
          type: 'admission_declined',
          title: 'Admission declined',
          body: `We regret to inform you that application ${application.ref} was not successful. Reason: ${decisionReason}`
        },
        submitted: {
          type: 'application_reopened',
          title: 'Application re-opened',
          body: `Application ${application.ref} has been re-opened for review.`
        }
      };
      if (notifyMap[next]) {
        deliveries = await notifyApplicant(db, {
          application: { ...application, status: next },
          type: notifyMap[next].type,
          title: notifyMap[next].title,
          body: notifyMap[next].body,
          audiences: ['applicant', 'parent', 'admin']
        });
        auth.audit(db, req.user, 'notification_dispatched', { applicationId: application.id, detail: { type: notifyMap[next].type, deliveries } });
      }

      res.json({ ok: true, status: next, deliveries });
    })
  );

  app.post('/api/admin/applications/:id/notes', auth.requireRole(db, 'admin'), (req, res) => {
    const application = db.get('SELECT id FROM applications WHERE id = ?', [Number(req.params.id)]);
    if (!application) return res.status(404).json({ error: 'Application not found.' });
    const notes = V.str(req.body?.admin_notes).slice(0, 2000);
    db.run('UPDATE applications SET admin_notes = ?, updated_at = ? WHERE id = ?', [notes || null, nowIso(), application.id]);
    auth.audit(db, req.user, 'admin_notes_updated', { applicationId: application.id });
    res.json({ ok: true });
  });

  app.post('/api/admin/applications/:id/resend-activation', auth.requireRole(db, 'admin'), wrap(async (req, res) => {
    const application = db.get('SELECT * FROM applications WHERE id = ?', [Number(req.params.id)]);
    if (!application) return res.status(404).json({ error: 'Application not found.' });
    const student = db.get('SELECT * FROM students WHERE application_id = ?', [application.id]);
    if (!student) return res.status(409).json({ error: 'Accounts are only created for approved applications.' });
    const parent = db.get('SELECT id, role, active, username FROM users WHERE id = ?', [student.parent_user_id]);
    const stu = db.get('SELECT id, role, active, username FROM users WHERE id = ?', [student.student_user_id]);
    const result = { admission_number: student.admission_number };
    for (const [key, acct] of [['parent', parent], ['student', stu]]) {
      if (acct.active) {
        result[key] = { username: acct.username, active: true };
      } else {
        const token = auth.issueActivationToken(db, acct.id);
        result[key] = { username: acct.username, active: false, link: `${baseUrl(req)}/activate?token=${token}` };
      }
    }
    auth.audit(db, req.user, 'activation_resent', { applicationId: application.id, studentId: student.id });
    res.json({ ok: true, ...result });
  }));

  /* ------------------------- staff: registrations ------------------------ */

  app.get('/api/admin/registrations', staffView, (req, res) => {
    const rows = db.all(
      `SELECT s.id AS student_id, s.admission_number, s.full_name, s.class_name, s.dob, s.gender, s.created_at,
              r.status AS registration_status, r.submitted_at, r.updated_at,
              (SELECT count(*) FROM registration_documents d WHERE d.registration_id = r.id) AS document_count,
              u.email AS parent_email, u.phone AS parent_phone, u.active AS parent_active, su.active AS student_active
         FROM students s
         LEFT JOIN registrations r ON r.student_id = s.id
         LEFT JOIN users u ON u.id = s.parent_user_id
         LEFT JOIN users su ON su.id = s.student_user_id
        ORDER BY s.id DESC`
    );
    res.json({ registrations: rows });
  });

  app.get('/api/admin/registrations/:studentId', staffView, (req, res) => {
    const student = db.get('SELECT * FROM students WHERE id = ?', [Number(req.params.studentId)]);
    if (!student) return res.status(404).json({ error: 'Student not found.' });
    const registration = db.get('SELECT * FROM registrations WHERE student_id = ?', [student.id]);
    const documents = registration
      ? db.all('SELECT id, label, filename, mime, size, uploaded_at FROM registration_documents WHERE registration_id = ? ORDER BY id', [registration.id]).map((d) => ({ ...d, label_text: REG_REQUIRED_LABEL[d.label] || d.label }))
      : [];
    const parent = db.get('SELECT id, username, full_name, email, phone, active, activation_expires FROM users WHERE id = ?', [student.parent_user_id]);
    const studentUser = db.get('SELECT id, username, active, activation_expires FROM users WHERE id = ?', [student.student_user_id]);
    res.json({ student, registration, documents, parent, student_user: studentUser, labels: REG_REQUIRED_LABEL });
  });

  app.get('/api/admin/registrations/:studentId/documents/:docId', staffView, (req, res) => {
    const doc = db.get(
      `SELECT d.* FROM registration_documents d JOIN registrations r ON r.id = d.registration_id
        WHERE d.id = ? AND r.student_id = ?`,
      [Number(req.params.docId), Number(req.params.studentId)]
    );
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    auth.audit(db, req.user, 'registration_document_viewed', { studentId: Number(req.params.studentId), detail: { document_id: doc.id, filename: doc.filename } });
    streamDocument(res, doc, req.query.download === '1');
  });

  /* --------------------------- staff: accounts --------------------------- */

  app.get('/api/admin/users', auth.requireRole(db, 'admin'), (req, res) => {
    const users = db.all(
      "SELECT id, role, username, email, full_name, active, created_at, (SELECT max(created_at) FROM sessions s WHERE s.user_id = users.id) AS last_login FROM users WHERE role IN ('admin','teacher') ORDER BY id"
    );
    res.json({ users });
  });

  app.post('/api/admin/users', auth.requireRole(db, 'admin'), (req, res) => {
    const username = V.str(req.body?.username).toLowerCase();
    const fullName = V.str(req.body?.full_name);
    const email = V.str(req.body?.email).toLowerCase();
    const password = String(req.body?.password || '');
    const role = V.str(req.body?.role) === 'admin' ? 'admin' : 'teacher';
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) return res.status(422).json({ error: 'Username must be 3–40 characters (letters, numbers, . _ -).' });
    if (fullName.length < 3) return res.status(422).json({ error: 'Enter the staff member\'s full name.' });
    if (email && !V.isEmail(email)) return res.status(422).json({ error: 'Enter a valid email address.' });
    const pwErr = V.validatePassword(password);
    if (pwErr) return res.status(422).json({ error: pwErr });
    if (db.get('SELECT id FROM users WHERE lower(username) = ? OR (email IS NOT NULL AND lower(email) = ?)', [username, email || username])) {
      return res.status(409).json({ error: 'A user with that username or email already exists.' });
    }
    const r = db.run(
      `INSERT INTO users (role, username, email, full_name, password_hash, active, created_at) VALUES (?,?,?,?,?,1,?)`,
      [role, username, email || null, fullName, hashPassword(password), nowIso()]
    );
    auth.audit(db, req.user, 'staff_account_created', { detail: { username, role } });
    res.status(201).json({ ok: true, id: Number(r.lastInsertRowid) });
  });

  app.get('/api/admin/audit', auth.requireRole(db, 'admin'), (req, res) => {
    const applicationId = Number(req.query.application_id) || null;
    const rows = applicationId
      ? db.all('SELECT * FROM audit_log WHERE application_id = ? ORDER BY id DESC LIMIT 200', [applicationId])
      : db.all('SELECT * FROM audit_log ORDER BY id DESC LIMIT 200');
    res.json({ audit: rows });
  });

  app.get('/api/admin/settings', auth.requireRole(db, 'admin'), (req, res) => {
    res.json({
      notification_config: channelConfig(),
      public_base_url_configured: Boolean(process.env.PUBLIC_BASE_URL),
      database: 'SQLite'
    });
  });

  /* ------------------------- static client + errors ----------------------- */

  if (distDir && fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: 'index.html', maxAge: '1h' }));
    app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'An uploaded file exceeds the 5 MB limit.' : `Upload error: ${err.message}`;
      return res.status(400).json({ error: msg });
    }
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body.' });
    console.error('[hacss] request error:', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'An unexpected error occurred.' });
  });

  return { app, seed };
}

module.exports = { createApp };
