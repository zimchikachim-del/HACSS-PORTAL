'use strict';

const { nowIso } = require('./db');

const channelConfig = () => {
  const email = Boolean(process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.EMAIL_FROM);
  const sms = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);
  return {
    email: {
      configured: email,
      host: process.env.SMTP_HOST || null,
      from: process.env.EMAIL_FROM || null,
      auth: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS)
    },
    sms: {
      configured: sms,
      from: process.env.TWILIO_FROM_NUMBER || null
    }
  };
};

const maskEmail = (v) => {
  if (!v) return '';
  const [u, d] = String(v).split('@');
  if (!d) return '***';
  return `${u.slice(0, 2)}***@${d}`;
};
const maskPhone = (v) => {
  const s = String(v || '');
  return s.length <= 4 ? '***' : `${s.slice(0, 3)}****${s.slice(-2)}`;
};

const brand = (text) => `Holy Angels Comprehensive Secondary School (HACSS)\n\n${text}`;

async function sendEmail(to, subject, text) {
  const cfg = channelConfig();
  if (!cfg.email.configured) return { status: 'skipped_not_configured' };
  try {
    const nodemailer = require('nodemailer');
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: cfg.email.auth ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });
    await transport.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject: `[HACSS Admission] ${subject}`,
      text: brand(text)
    });
    return { status: 'sent' };
  } catch (err) {
    return { status: 'failed', error: String(err.message || err).slice(0, 300) };
  }
}

async function sendSms(to, text) {
  const cfg = channelConfig();
  if (!cfg.sms.configured) return { status: 'skipped_not_configured' };
  try {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const body = new URLSearchParams({ To: to, From: process.env.TWILIO_FROM_NUMBER, Body: `HACSS: ${text}` });
    const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body,
      signal: AbortSignal.timeout(15000)
    });
    if (!resp.ok) {
      return { status: 'failed', error: `SMS provider responded with HTTP ${resp.status}` };
    }
    return { status: 'sent' };
  } catch (err) {
    return { status: 'failed', error: String(err.message || err).slice(0, 300) };
  }
}

function recordDelivery(db, applicationId, channel, recipient, type, result) {
  db.run(
    `INSERT INTO deliveries (application_id, channel, recipient, type, status, error, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [applicationId, channel, recipient, type, result.status, result.error || null, nowIso()]
  );
}

/**
 * Create an in-app notification for the applicant-facing record and dispatch
 * email/SMS through configured providers. Each channel outcome is logged; a
 * channel that is not configured is recorded as skipped_not_configured, never
 * reported as sent.
 */
async function notifyApplicant(db, { application, type, title, body, audiences = ['parent'], studentId = null, sendChannels = true }) {
  const audiencesToWrite = Array.from(new Set(audiences));
  for (const audience of audiencesToWrite) {
    db.run(
      `INSERT INTO notifications (user_id, application_id, student_id, audience, type, title, body, created_at)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, ?)`,
      [application.id, studentId, audience, type, title, body, nowIso()]
    );
  }
  if (audiencesToWrite.includes('admin')) {
    for (const admin of db.all("SELECT id FROM users WHERE role = 'admin' AND active = 1")) {
      db.run(
        `INSERT INTO notifications (user_id, application_id, student_id, audience, type, title, body, created_at)
         VALUES (?, ?, ?, 'admin', ?, ?, ?, ?)`,
        [admin.id, application.id, studentId, type, title, body, nowIso()]
      );
    }
  }
  if (!sendChannels) return [];

  const results = [];
  if (application.parent_email) {
    const r = await sendEmail(application.parent_email, title, body);
    recordDelivery(db, application.id, 'email', application.parent_email, type, r);
    results.push({ channel: 'email', status: r.status });
  }
  if (application.parent_phone) {
    const r = await sendSms(application.parent_phone, `${title}. ${body}`);
    recordDelivery(db, application.id, 'sms', application.parent_phone, type, r);
    results.push({ channel: 'sms', status: r.status });
  }
  return results;
}

module.exports = { channelConfig, notifyApplicant, maskEmail, maskPhone, recordDelivery };
