import { ApiError } from './api.js';

const byId = (id) => document.getElementById(id);

export function showMessage(text, type = 'info', focus = false) {
  const box = byId('formMessage');
  if (!box) return;
  box.textContent = text;
  box.className = `form-message ${text ? type : ''}`;
  box.setAttribute('role', type === 'error' ? 'alert' : 'status');
  if (text && focus) { box.tabIndex = -1; box.focus(); }
}

export function setFieldError(name, message) {
  const input = byId(name);
  const out = byId(`${name}-error`);
  if (!input || !out) return false;
  input.setAttribute('aria-invalid', 'true');
  out.textContent = message;
  return true;
}

export function clearFieldError(name) {
  const input = byId(name);
  const out = byId(`${name}-error`);
  if (input) input.removeAttribute('aria-invalid');
  if (out) out.textContent = '';
}

export function clearErrors(form) {
  form.querySelectorAll('[aria-invalid]').forEach((el) => clearFieldError(el.id));
  form.querySelectorAll('.field-error').forEach((el) => { el.textContent = ''; });
  showMessage('');
}

export function applyErrors(errors) {
  const keys = Object.keys(errors).filter((k) => setFieldError(k, errors[k]));
  if (keys.length) byId(keys[0]).focus();
  return keys.length > 0;
}

export function setBusy(form, busy, busyLabel) {
  const btn = form.querySelector('button[type="submit"]');
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.textContent; btn.textContent = busyLabel; }
  else if (btn.dataset.label) btn.textContent = btn.dataset.label;
  btn.disabled = busy;
  form.setAttribute('aria-busy', String(busy));
}

export function initPasswordToggles() {
  document.querySelectorAll('.toggle-pw').forEach((btn) => {
    const input = byId(btn.dataset.target);
    btn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
      btn.setAttribute('aria-pressed', String(show));
      btn.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} ${btn.dataset.label || 'password'}`);
    });
  });
}

// Wires a form: validate -> block repeat submits -> call API -> show field/server errors.
export function bindForm(form, { validate, submit, onSuccess, busyLabel = 'Please wait…' }) {
  let busy = false;
  form.querySelectorAll('input,select,textarea').forEach((el) => {
    el.addEventListener('input', () => clearFieldError(el.id));
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    clearErrors(form);
    const data = {};
    new FormData(form).forEach((v, k) => { data[k] = typeof v === 'string' ? v.trim() : v; });
    form.querySelectorAll('input[type="checkbox"]').forEach((c) => { data[c.name] = c.checked; });
    ['password', 'confirmPassword'].forEach((k) => { if (k in data) data[k] = new FormData(form).get(k); }); // never trim passwords
    if (data.email) data.email = data.email.toLowerCase();
    if (data.adminEmail) data.adminEmail = data.adminEmail.toLowerCase();
    if (data.shelterEmail) data.shelterEmail = data.shelterEmail.toLowerCase();

    const errors = validate ? validate(data) : {};
    if (Object.keys(errors).length) {
      applyErrors(errors);
      showMessage('Check the highlighted fields and try again.', 'error');
      return;
    }
    if (!navigator.onLine) { showMessage('You are offline. Reconnect and try again.', 'error', true); return; }

    busy = true;
    setBusy(form, true, busyLabel);
    try {
      const result = await submit(data);
      await onSuccess(result, data);
    } catch (err) {
      if (err instanceof ApiError) {
        const shown = err.errors && Object.keys(err.errors).length ? applyErrors(err.errors) : false;
        showMessage(err.message, 'error', !shown);
      } else {
        showMessage('Something went wrong. Please try again.', 'error', true);
      }
    } finally {
      busy = false;
      setBusy(form, false);
    }
  });
}

export function showSuccessPanel(title, text, linkHref, linkLabel) {
  const card = document.querySelector('.auth-card');
  const panel = document.createElement('div');
  panel.className = 'success-panel';
  panel.setAttribute('role', 'status');
  const h = document.createElement('h2'); h.textContent = title; h.tabIndex = -1;
  const p = document.createElement('p'); p.textContent = text;
  const a = document.createElement('a'); a.className = 'btn inline'; a.href = linkHref; a.textContent = linkLabel;
  a.style.display = 'inline-flex'; a.style.alignItems = 'center'; a.style.textDecoration = 'none';
  panel.append(h, p, a);
  card.replaceChildren(panel);
  h.focus();
}

// Reads ?token=... once, then removes it from the address bar and history.
export function takeUrlParam(name) {
  const url = new URL(window.location.href);
  const value = url.searchParams.get(name) || '';
  if (url.searchParams.has(name)) {
    url.searchParams.delete(name);
    window.history.replaceState({}, '', url.pathname + url.search);
  }
  return value;
}
