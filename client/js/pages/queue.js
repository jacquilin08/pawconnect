import { api } from '../api.js';
import { bindForm, clearErrors } from '../ui.js';
import { isEmail, isPhone } from '../validators.js';
import { $, h, sanitize, analytics, initShell, loadingBlock, emptyBlock, errorBlock, notify, announce, badge, fmtDate, fmtDateTime, STATUS_LABEL, TYPE_LABEL } from '../shell.js';

const state = { items: [], total: 0, q: '', status: '', sort: 'newest', loading: false, error: '' };
let seq = 0;
let searchTimer;
let isAdmin = false;
const ACTION_LABEL = { pending: 'Mark pending', approved: 'Approve', rejected: 'Reject' };

// Every text field is sanitized before it is kept in state.
function clean(i) {
  const out = { ...i };
  ['adopterName', 'adopterEmail', 'adopterPhone', 'animalName', 'reason', 'additionalNotes'].forEach((k) => { out[k] = sanitize(i[k]); });
  out.staffNotes = (i.staffNotes || []).map((n) => ({ ...n, text: sanitize(n.text), authorName: sanitize(n.authorName) }));
  return out;
}

async function load() {
  const mine = ++seq;
  state.loading = true;
  state.error = '';
  render();
  try {
    const data = await api.listInterests({ q: state.q, status: state.status, sort: state.sort });
    if (mine !== seq) return;
    state.items = data.items.map(clean);
    state.total = data.total;
  } catch (err) {
    if (mine !== seq) return;
    state.items = [];
    state.total = 0;
    state.error = err.message;
  }
  state.loading = false;
  render();
}

function render() {
  const box = $('results');
  box.setAttribute('aria-busy', String(state.loading));
  $('count').textContent = '';
  if (state.loading) { box.replaceChildren(loadingBlock('Loading requests…')); return; }
  if (state.error) { box.replaceChildren(errorBlock(state.error, load)); return; }
  if (!state.items.length) {
    box.replaceChildren(emptyBlock(state.q || state.status ? 'No requests match your search or filter. Try clearing them.' : 'No adoption requests have been added yet. Use "Add request" to create the first one.'));
    return;
  }
  $('count').textContent = `${state.total} request${state.total === 1 ? '' : 's'}`;
  const rows = state.items.map((i) => h('tr', {},
    h('td', {}, h('strong', {}, i.adopterName), h('br'), h('span', { class: 'muted' }, i.adopterEmail)),
    h('td', {}, `${i.animalName} (${TYPE_LABEL[i.animalType] || i.animalType})`),
    h('td', {}, fmtDate(i.createdAt)),
    h('td', {}, badge(i.status)),
    h('td', {}, h('button', { type: 'button', class: 'btn secondary inline', 'aria-label': `View request from ${i.adopterName} for ${i.animalName}`, onclick: () => openDetail(i._id) }, 'View'))));
  box.replaceChildren(h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Adoption requests table', tabindex: '0' },
    h('table', {}, h('caption', { class: 'visually-hidden' }, 'Adoption requests'),
      h('thead', {}, h('tr', {}, ...['Adopter', 'Animal', 'Submitted', 'Status', 'Action'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, rows))));
}

/* ---------- Details ---------- */
async function openDetail(id) {
  const dlg = $('detail');
  $('detailBody').replaceChildren(loadingBlock('Loading details…'));
  notify('detailNotice', '');
  if (!dlg.open) dlg.showModal();
  try {
    const { interest } = await api.getInterest(id);
    renderDetail(clean(interest));
  } catch (err) {
    $('detailBody').replaceChildren(errorBlock(err.message, () => openDetail(id)));
  }
}

function renderDetail(i) {
  const info = (label, value) => h('div', { class: 'info-item' }, h('dt', {}, label), h('dd', {}, value));
  const buttons = Object.keys(STATUS_LABEL).map((s) => {
    const locked = s !== 'pending' && !isAdmin;
    return h('button', {
      type: 'button', class: `btn ${i.status === s ? '' : 'secondary'} inline`, 'data-status': s,
      'aria-pressed': String(i.status === s), disabled: locked || i.status === s,
      title: locked ? 'Only a shelter admin can approve or reject requests.' : false,
      onclick: () => changeStatus(i, s),
    }, ACTION_LABEL[s]);
  });
  const notes = i.staffNotes.length
    ? h('ul', { class: 'note-list' }, ...i.staffNotes.map((n) => h('li', {}, h('p', {}, n.text), h('p', { class: 'muted' }, `${n.authorName} · ${fmtDateTime(n.createdAt)}`))))
    : h('p', { class: 'muted' }, 'No staff notes yet.');
  const noteBox = h('textarea', { id: 'noteText', name: 'noteText', rows: '3', maxlength: '1000', 'aria-describedby': 'noteText-error' });
  const noteForm = h('form', { novalidate: true, onsubmit: (e) => addNote(e, i) },
    h('div', { class: 'field' }, h('label', { for: 'noteText' }, 'Add an internal note'), noteBox, h('p', { class: 'field-error', id: 'noteText-error' })),
    h('button', { type: 'submit', class: 'btn inline' }, 'Save note'));

  $('detailBody').replaceChildren(
    h('h2', { id: 'detailTitle' }, `${i.adopterName} — ${i.animalName}`),
    h('dl', { class: 'info-grid' },
      info('Status', badge(i.status)), info('Submitted', fmtDateTime(i.createdAt)),
      info('Email', i.adopterEmail), info('Phone', i.adopterPhone),
      info('Animal', `${i.animalName} (${TYPE_LABEL[i.animalType] || i.animalType})`)),
    h('h3', {}, 'Reason for adoption'), h('p', { class: 'prose' }, i.reason),
    h('h3', {}, 'Additional notes'), h('p', { class: 'prose' }, i.additionalNotes || 'None provided.'),
    h('h3', {}, 'Application status'),
    h('div', { class: 'btn-row start', role: 'group', 'aria-label': 'Change application status' }, ...buttons),
    isAdmin ? null : h('p', { class: 'hint' }, 'Only a shelter admin can approve or reject requests.'),
    h('h3', {}, 'Staff notes'), notes, noteForm);
}

async function changeStatus(i, status) {
  if (!navigator.onLine) { notify('detailNotice', 'You are offline. Reconnect and try again.', 'error'); return; }
  const btns = [...document.querySelectorAll('[data-status]')];
  btns.forEach((b) => { b.disabled = true; });
  notify('detailNotice', 'Updating status…', 'info');
  try {
    const { interest } = await api.setStatus(i._id, status);
    analytics('status_changed');
    const fresh = clean(interest);
    state.items = state.items.map((x) => (x._id === fresh._id ? fresh : x));
    renderDetail(fresh);
    render();
    notify('detailNotice', `Status changed to ${STATUS_LABEL[status]}.`, 'success');
    announce(`Status changed to ${STATUS_LABEL[status]}.`);
  } catch (err) {
    renderDetail(i);
    notify('detailNotice', err.message, 'error');
  }
}

async function addNote(event, i) {
  event.preventDefault();
  const form = event.currentTarget;
  const field = $('noteText');
  const btn = form.querySelector('button[type="submit"]');
  const text = sanitize(field.value);
  $('noteText-error').textContent = '';
  field.removeAttribute('aria-invalid');
  if (text.length < 2 || text.length > 1000) {
    field.setAttribute('aria-invalid', 'true');
    $('noteText-error').textContent = 'Enter a note between 2 and 1000 characters.';
    field.focus();
    return;
  }
  if (!navigator.onLine) { notify('detailNotice', 'You are offline. Your note is still here; reconnect and save again.', 'error'); return; }
  btn.disabled = true;
  btn.textContent = 'Saving…';
  try {
    const { interest } = await api.addNote(i._id, text);
    analytics('note_added');
    renderDetail(clean(interest));
    notify('detailNotice', 'Note saved.', 'success');
  } catch (err) { // keep what the person typed
    btn.disabled = false;
    btn.textContent = 'Save note';
    notify('detailNotice', err.message, 'error');
  }
}

/* ---------- Add request ---------- */
function validateAdd(d) {
  const e = {};
  const len = (k, label, min, max) => { const v = sanitize(d[k]); if (!v) e[k] = `Enter ${label}.`; else if (v.length < min || v.length > max) e[k] = `Must be ${min} to ${max} characters.`; };
  len('adopterName', "the adopter's name", 2, 80);
  len('animalName', "the animal's name", 2, 80);
  len('reason', 'a reason for adoption', 10, 1000);
  if (!d.adopterEmail) e.adopterEmail = "Enter the adopter's email.";
  else if (!isEmail(d.adopterEmail)) e.adopterEmail = 'Enter a valid email, for example name@example.com.';
  if (!d.adopterPhone) e.adopterPhone = 'Enter a phone number.';
  else if (!isPhone(d.adopterPhone)) e.adopterPhone = 'Enter 7 to 15 digits. You can include +, spaces, brackets or dashes.';
  if (!d.animalType) e.animalType = 'Choose an animal type.';
  if ((d.additionalNotes || '').length > 1000) e.additionalNotes = 'Notes must be 1000 characters or fewer.';
  return e;
}

function setupAdd() {
  const dlg = $('addDialog');
  const form = $('addForm');
  $('addBtn').addEventListener('click', () => { clearErrors(form); dlg.showModal(); $('adopterName').focus(); });
  bindForm(form, {
    busyLabel: 'Adding…',
    validate: validateAdd,
    submit: (d) => api.createInterest({
      adopterName: sanitize(d.adopterName), adopterEmail: d.adopterEmail.toLowerCase(), adopterPhone: sanitize(d.adopterPhone),
      animalName: sanitize(d.animalName), animalType: d.animalType, reason: sanitize(d.reason), additionalNotes: sanitize(d.additionalNotes),
    }),
    onSuccess() {
      analytics('request_created');
      form.reset();
      dlg.close();
      announce('Adoption request added.');
      return load();
    },
  });
}

function setupToolbar() {
  const params = new URLSearchParams(window.location.search);
  if (Object.keys(STATUS_LABEL).includes(params.get('status'))) { state.status = params.get('status'); $('statusFilter').value = state.status; }
  $('search').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.q = sanitize(e.target.value); load(); }, 300);
  });
  $('statusFilter').addEventListener('change', (e) => { state.status = e.target.value; load(); });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; load(); });
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
}

const user = await initShell();
if (user) {
  isAdmin = user.role === 'shelter_admin';
  setupToolbar();
  setupAdd();
  load();
}
