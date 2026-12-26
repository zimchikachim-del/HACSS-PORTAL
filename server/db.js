'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Database } = require('node-sqlite3-wasm');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_PATH = process.env.DATABASE_PATH || path.join(DATA_DIR, 'hacss.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('admin','teacher','parent','student')),
  username TEXT NOT NULL UNIQUE,
  email TEXT,
  full_name TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT,
  active INTEGER NOT NULL DEFAULT 0,
  activation_token TEXT,
  activation_expires TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  dob TEXT NOT NULL,
  gender TEXT NOT NULL,
  class_applying TEXT NOT NULL,
  home_address TEXT NOT NULL,
  previous_school TEXT,
  parent_name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  parent_phone TEXT NOT NULL,
  parent_email TEXT NOT NULL,
  parent_address TEXT NOT NULL,
  academic_records TEXT,
  medical_info TEXT,
  consented INTEGER NOT NULL DEFAULT 0,
  consent_name TEXT NOT NULL,
  consent_at TEXT NOT NULL,
  date_of_application TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','under_review','info_required','approved','rejected')),
  requested_info TEXT,
  decision_reason TEXT,
  admin_notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  decided_by INTEGER,
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_name ON applications(full_name);
CREATE TABLE IF NOT EXISTS application_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('passport','supporting')),
  label TEXT,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  uploaded_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL UNIQUE,
  admission_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  dob TEXT NOT NULL,
  gender TEXT NOT NULL,
  class_name TEXT NOT NULL,
  parent_user_id INTEGER NOT NULL,
  student_user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted')),
  student_phone TEXT,
  state_of_origin TEXT,
  nationality TEXT,
  religion TEXT,
  blood_group TEXT,
  allergies TEXT,
  parent_occupation TEXT,
  parent_work_address TEXT,
  emergency_name TEXT,
  emergency_relationship TEXT,
  emergency_phone TEXT,
  emergency_address TEXT,
  prev_school_name TEXT,
  prev_school_address TEXT,
  prev_class_completed TEXT,
  prev_school_results TEXT,
  class_confirmed INTEGER NOT NULL DEFAULT 0,
  declaration_name TEXT,
  declaration_at TEXT,
  submitted_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS registration_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id INTEGER NOT NULL,
  label TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  uploaded_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  application_id INTEGER,
  student_id INTEGER,
  audience TEXT NOT NULL CHECK (audience IN ('applicant','parent','student','admin')),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_application ON notifications(application_id);
CREATE TABLE IF NOT EXISTS deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER,
  channel TEXT NOT NULL CHECK (channel IN ('email','sms')),
  recipient TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent','failed','skipped_not_configured')),
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  application_id INTEGER,
  student_id INTEGER,
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_application ON audit_log(application_id);
`;

const nowIso = () => new Date().toISOString();

function openDb(dbPath = DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, saltHex, hashHex] = stored.split('$');
  const expected = Buffer.from(hashHex, 'hex');
  let actual;
  try {
    actual = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), expected.length, { N: 16384, r: 8, p: 1 });
  } catch {
    return false;
  }
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

const tokenHash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString('hex');

/**
 * Seed the initial administrator account. Credentials come from environment
 * variables when provided; otherwise a random password is generated once and
 * reported through the returned object so the operator can sign in.
 */
function ensureSeedAdmin(db) {
  const existing = db.get("SELECT id, username FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  if (existing) return { created: false, username: existing.username };
  const username = (process.env.ADMIN_USERNAME || 'admin').toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD;
  const password = envPassword || `Hacss-${crypto.randomBytes(6).toString('base64url')}!`;
  const email = process.env.ADMIN_EMAIL || 'admin@hacss.edu.ng';
  db.run(
    `INSERT INTO users (role, username, email, full_name, password_hash, active, created_at)
     VALUES ('admin', ?, ?, ?, ?, 1, ?)`,
    [username, email, 'Principal (Administrator)', hashPassword(password), nowIso()]
  );
  return { created: true, username, password, generated: !envPassword };
}

module.exports = {
  openDb,
  ensureSeedAdmin,
  hashPassword,
  verifyPassword,
  tokenHash,
  randomToken,
  nowIso,
  DB_PATH,
  DATA_DIR
};
