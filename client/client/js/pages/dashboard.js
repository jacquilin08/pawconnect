import { api, ApiError } from '../api.js';
import { rules } from '../validators.js';
import { bindForm, showMessage } from '../ui.js';

const ROLES = { shelter_admin: 'Shelter Admin', shelter_staff: 'Shelter Staff' };
const $ = (id) => document.getElementById(id);
const toLogin = () => window.location.replace('login.html');

async function load() {
  try {
    const { user } = await api.me();
    $('welcome').textContent = `Welcome, ${user.fullName}`;
    $('userName').textContent = user.fullName;
    $('userRole').textContent = ROLES[user.role] || user.role;
    $('shelterName').textContent = user.shelter ? user.shelter.name : 'Not assigned';
    $('userEmail').textContent = user.email;
    $('profileName').textContent = user.fullName;
    $('profileRole').textContent = ROLES[user.role] || user.role;
    if (user.role === 'shelter_admin') $('invitePanel').hidden = false;
    $('state').hidden = true;
    $('app').hidden = false;
    $('welcome').focus();
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) { toLogin(); return; }
    $('state').textContent = 'Could not load your account. Check your connection and reload the page.';
  }
}

bindForm($('inviteForm'), {
  busyLabel: 'Sending…',
  validate(d) { const e = {}; rules.email(e, d, 'email', "the staff member's email"); return e; },
  submit: (d) => api.inviteStaff({ email: d.email }),
  onSuccess(result) { showMessage(result.message, 'success'); $('inviteForm').reset(); },
});

$('logout').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = 'Signing out…';
  try {
    await api.logout();
    window.location.replace('login.html?notice=loggedout');
  } catch {
    btn.disabled = false;
    btn.textContent = 'Log out';
    $('state').hidden = false;
    $('state').textContent = 'Could not sign out. Try again.';
  }
});

$('menuToggle').addEventListener('click', (e) => {
  const open = $('sidebar').classList.toggle('open');
  e.currentTarget.setAttribute('aria-expanded', String(open));
});

// Back/forward cache: re-verify the session so protected data is never shown after logout.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) { $('app').hidden = true; $('state').hidden = false; $('state').textContent = 'Checking your session…'; load(); }
});

load();
