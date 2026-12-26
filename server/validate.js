'use strict';

const CLASSES = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'];
const GENDERS = ['Male', 'Female'];
const STATUSES = ['submitted', 'under_review', 'info_required', 'approved', 'rejected'];
const STATUS_LABELS = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  info_required: 'Additional Information Required',
  approved: 'Approved',
  rejected: 'Rejected'
};

const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(v);

function normalizePhone(v) {
  const s = str(v).replace(/[\s()\-.]/g, '');
  if (/^0\d{10}$/.test(s)) return `+234${s.slice(1)}`;
  if (/^234\d{10}$/.test(s)) return `+${s}`;
  if (/^\+\d{8,15}$/.test(s)) return s;
  return s;
}

function phoneDigits(v) {
  return normalizePhone(v).replace(/\D/g, '');
}

function ageOn(dob, today = new Date()) {
  const d = new Date(dob + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return null;
  let age = today.getUTCFullYear() - d.getUTCFullYear();
  const m = today.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < d.getUTCDate())) age -= 1;
  return age;
}

function isIsoDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function validateApplication(body) {
  const errors = {};
  const data = {
    full_name: str(body.full_name),
    dob: str(body.dob),
    gender: str(body.gender),
    class_applying: str(body.class_applying).toUpperCase(),
    home_address: str(body.home_address),
    previous_school: str(body.previous_school),
    parent_name: str(body.parent_name),
    relationship: str(body.relationship),
    parent_phone: normalizePhone(body.parent_phone),
    parent_email: str(body.parent_email).toLowerCase(),
    parent_address: str(body.parent_address),
    academic_records: str(body.academic_records),
    medical_info: str(body.medical_info),
    consent: str(body.consent) === 'true' || body.consent === true,
    consent_name: str(body.consent_name)
  };

  if (data.full_name.length < 3 || data.full_name.length > 120) errors.full_name = 'Enter the student\'s full name (3–120 characters).';
  if (!isIsoDate(data.dob)) errors.dob = 'Enter a valid date of birth.';
  else {
    const age = ageOn(data.dob);
    if (age < 2 || age > 30) errors.dob = 'Date of birth is outside the expected range for secondary school admission.';
  }
  if (!GENDERS.includes(data.gender)) errors.gender = 'Select the student\'s gender.';
  if (!CLASSES.includes(data.class_applying)) errors.class_applying = 'Select a class from JSS1–JSS3 or SS1–SS3.';
  if (data.home_address.length < 5 || data.home_address.length > 300) errors.home_address = 'Enter the student\'s home address.';
  if (data.previous_school.length > 160) errors.previous_school = 'Previous school name is too long.';
  if (data.parent_name.length < 3 || data.parent_name.length > 120) errors.parent_name = 'Enter the parent or guardian\'s full name.';
  if (data.relationship.length < 2 || data.relationship.length > 60) errors.relationship = 'Enter the relationship to the student.';
  const digits = phoneDigits(data.parent_phone);
  if (digits.length < 8 || digits.length > 15) errors.parent_phone = 'Enter a valid phone number.';
  if (!isEmail(data.parent_email) || data.parent_email.length > 160) errors.parent_email = 'Enter a valid email address.';
  if (data.parent_address.length < 5 || data.parent_address.length > 300) errors.parent_address = 'Enter the parent or guardian\'s residential address.';
  if (data.academic_records.length > 2000) errors.academic_records = 'Academic records summary is too long (max 2000 characters).';
  if (data.medical_info.length > 1000) errors.medical_info = 'Medical / accessibility information is too long (max 1000 characters).';
  if (!data.consent) errors.consent = 'The parent or guardian must accept the declaration and consent.';
  if (data.consent_name.length < 3 || data.consent_name.length > 120) errors.consent_name = 'Enter the full name of the parent or guardian giving consent.';

  return { errors, data };
}

const FILE_SIGNATURES = {
  'image/jpeg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => b.length > 12 && b.slice(0, 4).toString('ascii') === 'RIFF' && b.slice(8, 12).toString('ascii') === 'WEBP',
  'application/pdf': (b) => b.length > 5 && b.slice(0, 5).toString('ascii') === '%PDF-'
};

const MAX_PASSPORT_BYTES = 2 * 1024 * 1024;
const MAX_DOC_BYTES = 5 * 1024 * 1024;

function validatePassport(file) {
  if (!file) return 'A passport photograph is required.';
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.mimetype)) return 'Passport photograph must be a JPG, PNG or WebP image.';
  if (file.size > MAX_PASSPORT_BYTES) return 'Passport photograph must be 2 MB or smaller.';
  const sniff = FILE_SIGNATURES[file.mimetype];
  if (!sniff || !sniff(file.buffer)) return 'Passport photograph content does not match its file type.';
  return null;
}

function validateSupportingFile(file) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.mimetype)) return `${file.originalname}: only PDF, JPG, PNG or WebP files are accepted.`;
  if (file.size > MAX_DOC_BYTES) return `${file.originalname}: file must be 5 MB or smaller.`;
  const sniff = FILE_SIGNATURES[file.mimetype];
  if (!sniff || !sniff(file.buffer)) return `${file.originalname}: file content does not match its type.`;
  return null;
}

function safeFilename(name) {
  const base = String(name || 'document').replace(/[\\/]/g, '_').replace(/[^\w.\- ()]/g, '_').slice(0, 120);
  return base || 'document';
}

function validateTracking(body) {
  const errors = {};
  const ref = str(body.ref).toUpperCase();
  const dob = str(body.dob);
  const parent_email = str(body.parent_email || body.email).toLowerCase();
  if (ref.length < 6 || ref.length > 40) errors.ref = 'Enter the application reference number.';
  if (!isIsoDate(dob)) errors.dob = 'Enter the student\'s date of birth (YYYY-MM-DD).';
  if (!isEmail(parent_email)) errors.parent_email = 'Enter the email address used on the application.';
  return { errors, data: { ref, dob, parent_email } };
}

function validatePassword(pw) {
  const p = String(pw || '');
  if (p.length < 8) return 'Password must be at least 8 characters.';
  if (p.length > 128) return 'Password is too long.';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'Password must include at least one letter and one number.';
  return null;
}

module.exports = {
  CLASSES,
  GENDERS,
  STATUSES,
  STATUS_LABELS,
  str,
  isEmail,
  normalizePhone,
  phoneDigits,
  ageOn,
  isIsoDate,
  validateApplication,
  validatePassport,
  validateSupportingFile,
  safeFilename,
  validateTracking,
  validatePassword
};
