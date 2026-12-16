// Thin fetch wrapper. Cookies are HTTP-only and set by the server; nothing sensitive is kept in JS.
export class ApiError extends Error {
  constructor(status, message, errors = {}) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

let csrfToken = null;

async function loadCsrfToken(force = false) {
  if (csrfToken && !force) return csrfToken;
  let res;
  try {
    res = await fetch('/api/csrf-token', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
  } catch {
    throw new ApiError(0, 'Unable to connect. Please check your internet connection and try again.');
  }
  if (!res.ok) {
    const hint = res.status === 404 || res.status === 405
      ? 'The server API was not found. Start the backend with "npm run dev" and open http://localhost:3000 (do not use Live Server or open the file directly).'
      : 'Could not start a secure request. Please reload the page.';
    throw new ApiError(res.status, hint);
  }
  csrfToken = (await res.json()).csrfToken;
  return csrfToken;
}

async function request(method, url, body, retried = false) {
  const headers = { Accept: 'application/json' };
  const options = { method, credentials: 'same-origin', headers, cache: 'no-store' };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-CSRF-Token'] = await loadCsrfToken(retried);
    options.body = JSON.stringify(body ?? {});
  }
  let res;
  const timer = new AbortController();
  options.signal = timer.signal;
  const timeout = setTimeout(() => timer.abort(), 20000);
  try {
    res = await fetch(url, options);
  } catch {
    throw new ApiError(0, 'Unable to connect. Please check your internet connection and try again.');
  } finally {
    clearTimeout(timeout);
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty or non-JSON body */ }
  if (res.status === 403 && method !== 'GET' && !retried && data && data.code === 'CSRF_INVALID') {
    return request(method, url, body, true); // token expired: fetch a fresh one once
  }
  if (!res.ok) {
    throw new ApiError(res.status, (data && data.message) || 'Something went wrong. Please try again.', (data && data.errors) || {});
  }
  return data;
}

export const api = {
  me: () => request('GET', '/api/auth/me'),
  login: (b) => request('POST', '/api/auth/login', b),
  logout: () => request('POST', '/api/auth/logout'),
  registerShelter: (b) => request('POST', '/api/shelters/register', b),
  registerStaff: (b) => request('POST', '/api/auth/register-staff', b),
  forgotPassword: (b) => request('POST', '/api/auth/forgot-password', b),
  resetPassword: (b) => request('POST', '/api/auth/reset-password', b),
  inviteStaff: (b) => request('POST', '/api/staff/invitations', b),
  stats: () => request('GET', '/api/interests/stats'),
  listInterests: (params) => request('GET', `/api/interests?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  getInterest: (id) => request('GET', `/api/interests/${encodeURIComponent(id)}`),
  createInterest: (b) => request('POST', '/api/interests', b),
  setStatus: (id, status) => request('PATCH', `/api/interests/${encodeURIComponent(id)}/status`, { status }),
  addNote: (id, text) => request('POST', `/api/interests/${encodeURIComponent(id)}/notes`, { text }),
  staff: () => request('GET', '/api/staff'),
  activity: () => request('GET', '/api/activity'),
};
