'use strict';
// Server-side validation. Non-string values (objects, arrays) are rejected, which also blocks NoSQL operator injection.
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
const CONTROL_RE = /[\u0000-\u001F\u007F]/g;
const TOKEN_RE = /^[A-Za-z0-9_-]{20,200}$/;

const clean = (s) => s.replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim();

function passwordProblems(v) {
  const p = [];
  if (v.length < 10) p.push('at least 10 characters');
  if (v.length > 128) p.push('no more than 128 characters');
  if (!/[a-z]/.test(v)) p.push('a lowercase letter');
  if (!/[A-Z]/.test(v)) p.push('an uppercase letter');
  if (!/\d/.test(v)) p.push('a number');
  if (!/[^A-Za-z0-9\s]/.test(v)) p.push('a symbol');
  return p;
}

const types = {
  text: (raw, o) => {
    const v = clean(raw);
    if (!v) return [v, `Enter ${o.label}.`];
    if (v.length < (o.min || 2) || v.length > (o.max || 100)) return [v, `${o.label[0].toUpperCase()}${o.label.slice(1)} must be ${o.min || 2} to ${o.max || 100} characters.`];
    return [v];
  },
  email: (raw, o) => {
    const v = clean(raw).toLowerCase();
    if (!v) return [v, `Enter ${o.label || 'an email address'}.`];
    if (v.length > 254 || !EMAIL_RE.test(v)) return [v, 'Enter a valid email, for example name@example.com.'];
    return [v];
  },
  phone: (raw) => {
    const v = clean(raw); const digits = v.replace(/\D/g, '');
    if (!v) return [v, 'Enter a phone number.'];
    if (!/^\+?[\d\s()-]+$/.test(v) || digits.length < 7 || digits.length > 15) return [v, 'Enter 7 to 15 digits. You can include +, spaces, brackets or dashes.'];
    return [v];
  },
  postal: (raw) => {
    const v = clean(raw);
    if (!v) return [v, 'Enter a postal code.'];
    if (!/^[A-Za-z0-9][A-Za-z0-9\s-]{2,9}$/.test(v)) return [v, 'Enter a valid postal code.'];
    return [v];
  },
  newPassword: (raw) => {
    if (!raw) return [raw, 'Enter a password.'];
    const p = passwordProblems(raw);
    return p.length ? [raw, `Password needs ${p.join(', ')}.`] : [raw];
  },
  anyPassword: (raw) => (!raw || raw.length > 128 ? [raw, 'Enter your password.'] : [raw]),
  token: (raw, o) => (TOKEN_RE.test(raw.trim()) ? [raw.trim()] : [raw, o.message || 'This link or code is invalid or has expired.']),
};

// spec: { field: { type, label?, min?, max?, raw? } }; confirm fields use { confirm: 'password' }
function validate(body, spec) {
  const values = {}; const errors = {};
  const src = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  for (const [field, o] of Object.entries(spec)) {
    if (o.type === 'boolean') { values[field] = src[field] === true; continue; }
    if (o.confirm) {
      const c = typeof src[field] === 'string' ? src[field] : '';
      values[field] = c;
      if (!c) errors[field] = 'Confirm your password.';
      else if (c !== values[o.confirm]) errors[field] = 'Passwords do not match.';
      continue;
    }
    const raw = src[field];
    if (typeof raw !== 'string') { values[field] = ''; errors[field] = raw === undefined || raw === null || raw === '' ? 'This field is required.' : 'Invalid value.'; continue; }
    const [v, err] = types[o.type](raw, o);
    values[field] = v;
    if (err) errors[field] = err;
  }
  return { values, errors, ok: Object.keys(errors).length === 0 };
}

module.exports = { validate, passwordProblems };
