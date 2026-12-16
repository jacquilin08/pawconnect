// Client-side checks are for convenience only; the server validates everything again.
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;

export const isEmail = (v) => v.length <= 254 && EMAIL_RE.test(v);

export function isPhone(v) {
  const digits = v.replace(/\D/g, '');
  return /^\+?[\d\s()-]+$/.test(v) && digits.length >= 7 && digits.length <= 15;
}

export function passwordProblems(v) {
  const p = [];
  if (v.length < 10) p.push('at least 10 characters');
  if (v.length > 128) p.push('no more than 128 characters');
  if (!/[a-z]/.test(v)) p.push('a lowercase letter');
  if (!/[A-Z]/.test(v)) p.push('an uppercase letter');
  if (!/\d/.test(v)) p.push('a number');
  if (!/[^A-Za-z0-9\s]/.test(v)) p.push('a symbol');
  return p;
}

export const rules = {
  required(errors, data, key, message) {
    if (!data[key]) errors[key] = message;
  },
  text(errors, data, key, label, min = 2, max = 100) {
    if (!data[key]) errors[key] = `Enter ${label}.`;
    else if (data[key].length < min || data[key].length > max) errors[key] = `${label[0].toUpperCase()}${label.slice(1)} must be ${min} to ${max} characters.`;
  },
  email(errors, data, key, label = 'an email address') {
    if (!data[key]) errors[key] = `Enter ${label}.`;
    else if (!isEmail(data[key])) errors[key] = 'Enter a valid email, for example name@example.com.';
  },
  phone(errors, data, key) {
    if (!data[key]) errors[key] = 'Enter a phone number.';
    else if (!isPhone(data[key])) errors[key] = 'Enter 7 to 15 digits. You can include +, spaces, brackets or dashes.';
  },
  newPassword(errors, data, key = 'password', confirmKey = 'confirmPassword') {
    const problems = passwordProblems(data[key]);
    if (!data[key]) errors[key] = 'Enter a password.';
    else if (problems.length) errors[key] = `Password needs ${problems.join(', ')}.`;
    if (!data[confirmKey]) errors[confirmKey] = 'Confirm your password.';
    else if (data[confirmKey] !== data[key]) errors[confirmKey] = 'Passwords do not match.';
  },
  postal(errors, data, key) {
    if (!data[key]) errors[key] = 'Enter a postal code.';
    else if (!/^[A-Za-z0-9][A-Za-z0-9\s-]{2,9}$/.test(data[key])) errors[key] = 'Enter a valid postal code.';
  },
};
