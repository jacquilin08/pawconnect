// Shared helpers for every signed-in page: session check, navigation, offline banner, DOM and render helpers.
import { api, ApiError } from './api.js';

export const $ = (id) => document.getElementById(id);
export const ROLES = { shelter_admin: 'Shelter Admin', shelter_staff: 'Shelter Staff' };
export const STATUS_LABEL = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
export const TYPE_LABEL = { dog: 'Dog', cat: 'Cat', rabbit: 'Rabbit', bird: 'Bird', other: 'Other' };

// Builds an element with createElement; text is always added as text nodes, never as HTML.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (v === false || v == null) return;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  });
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}

// XSS defence applied before any text enters state: drops control characters and angle brackets.
export function sanitize(value) {
  return [...String(value ?? '')]
    .filter((c) => { const n = c.charCodeAt(0); return n === 10 || (n >= 32 && n !== 127); })
    .join('').replace(/[<>]/g, '').trim();
}

export const analytics = (action) => console.log('[Analytics] User interacted with PawConnect', { action });

const dateFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export const fmtDate = (iso) => dateFmt.format(new Date(iso));
export const fmtDateTime = (iso) => dateTimeFmt.format(new Date(iso));

export const badge = (status) => h('span', { class: `badge ${status}` }, STATUS_LABEL[status] || status);

export const loadingBlock = (text = 'Loading…') => h('div', { class: 'loading', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), h('span', {}, text));

export const emptyBlock = (hint) => h('div', { class: 'empty' }, h('p', { class: 'empty-title' }, 'No data found'), h('p', { class: 'muted' }, hint));

export const errorBlock = (message, onRetry) => h('div', { class: 'error-block', role: 'alert' },
  h('p', {}, message),
  h('button', { type: 'button', class: 'btn secondary inline', onclick: onRetry }, 'Try again'));

export function notify(id, text, type = 'info') {
  const box = $(id);
  if (!box) return;
  box.textContent = text;
  box.className = `form-message ${text ? type : ''}`;
  box.setAttribute('role', type === 'error' ? 'alert' : 'status');
}

export const announce = (text) => { const el = $('liveStatus'); if (el) el.textContent = text; };

// Checks the session, fills the shell and wires navigation. Returns the user, or null if the page cannot load.
export async function initShell() {
  const state = $('state');
  const banner = $('offline');
  const syncOffline = () => { banner.hidden = navigator.onLine; };
  window.addEventListener('online', syncOffline);
  window.addEventListener('offline', syncOffline);
  syncOffline();

  $('menuToggle').addEventListener('click', (e) => {
    const open = $('sidebar').classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', String(open));
  });
  $('logout').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Signing out…';
    try {
      await api.logout();
      window.location.replace('login.html?notice=loggedout');
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Log out';
      announce(err.message);
    }
  });
  // Back/forward cache: never show protected data after logout.
  window.addEventListener('pageshow', (e) => { if (e.persisted) window.location.reload(); });

  try {
    const { user } = await api.me();
    $('profileName').textContent = user.fullName;
    $('profileRole').textContent = ROLES[user.role] || user.role;
    state.hidden = true;
    $('app').hidden = false;
    $('pageTitle').focus();
    return user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) { window.location.replace('login.html'); return null; }
    state.replaceChildren(errorBlock(err.message || 'Could not load your account.', () => window.location.reload()));
    return null;
  }
}
