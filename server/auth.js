'use strict';

const { tokenHash, randomToken, nowIso } = require('./db');

const SESSION_COOKIE = 'hacss_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const ACTIVATION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function createSession(db, userId) {
  const token = randomToken(32);
  const now = new Date();
  db.run('DELETE FROM sessions WHERE expires_at < ?', [now.toISOString()]);
  db.run('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [
    tokenHash(token),
    userId,
    now.toISOString(),
    new Date(now.getTime() + SESSION_TTL_MS).toISOString()
  ]);
  return { token, maxAgeSeconds: Math.floor(SESSION_TTL_MS / 1000) };
}

function setSessionCookie(req, res, token, maxAgeSeconds) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`
  );
}

function clearSessionCookie(req, res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function currentUser(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const row = db.get(
    `SELECT u.id, u.role, u.username, u.email, u.full_name, u.phone, u.active, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
    [tokenHash(token)]
  );
  if (!row) return null;
  if (row.expires_at < nowIso() || !row.active) return null;
  return {
    id: row.id,
    role: row.role,
    username: row.username,
    email: row.email,
    full_name: row.full_name,
    phone: row.phone
  };
}

function destroySession(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) db.run('DELETE FROM sessions WHERE token_hash = ?', [tokenHash(token)]);
}

function requireRole(db, ...roles) {
  return (req, res, next) => {
    const user = currentUser(db, req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });
    if (roles.length && !roles.includes(user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    req.user = user;
    return next();
  };
}

function audit(db, actor, action, { applicationId = null, studentId = null, detail = null } = {}) {
  db.run(
    `INSERT INTO audit_log (actor_id, actor_name, actor_role, action, application_id, student_id, detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      actor?.id ?? null,
      actor?.full_name || actor?.name || 'Public applicant',
      actor?.role || 'public',
      action,
      applicationId,
      studentId,
      detail ? (typeof detail === 'string' ? detail : JSON.stringify(detail)) : null,
      nowIso()
    ]
  );
}

function issueActivationToken(db, userId) {
  const token = randomToken(24);
  db.run('UPDATE users SET activation_token = ?, activation_expires = ? WHERE id = ?', [
    token,
    new Date(Date.now() + ACTIVATION_TTL_MS).toISOString(),
    userId
  ]);
  return token;
}

module.exports = {
  SESSION_COOKIE,
  parseCookies,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  currentUser,
  destroySession,
  requireRole,
  audit,
  issueActivationToken
};
