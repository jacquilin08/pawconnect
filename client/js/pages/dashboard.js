import { api } from '../api.js';
import { rules } from '../validators.js';
import { bindForm, showMessage } from '../ui.js';
import { $, h, sanitize, analytics, initShell, loadingBlock, emptyBlock, errorBlock, badge, fmtDate, TYPE_LABEL, ROLES } from '../shell.js';

async function loadStats() {
  const box = $('stats');
  box.replaceChildren(loadingBlock('Loading summary…'));
  box.setAttribute('aria-busy', 'true');
  try {
    const s = await api.stats();
    const card = (label, value, href) => h('a', { class: 'stat', href }, h('span', { class: 'stat-num' }, String(value)), h('span', {}, label));
    const recent = s.recent.map((i) => ({ ...i, adopterName: sanitize(i.adopterName), animalName: sanitize(i.animalName) }));
    box.replaceChildren(
      h('div', { class: 'stat-grid' }, card('Total requests', s.total, 'queue.html'), card('Pending', s.pending, 'queue.html?status=pending'),
        card('Approved', s.approved, 'queue.html?status=approved'), card('Rejected', s.rejected, 'queue.html?status=rejected')),
      h('h3', {}, 'Recently received'),
      recent.length
        ? h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Recent requests table', tabindex: '0' }, h('table', {},
          h('caption', { class: 'visually-hidden' }, 'Five most recent adoption requests'),
          h('thead', {}, h('tr', {}, ...['Adopter', 'Animal', 'Submitted', 'Status'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, recent.map((i) => h('tr', {}, h('td', {}, i.adopterName), h('td', {}, `${i.animalName} (${TYPE_LABEL[i.animalType] || i.animalType})`), h('td', {}, fmtDate(i.createdAt)), h('td', {}, badge(i.status)))))))
        : emptyBlock('No adoption requests have been added yet.'),
      h('p', {}, h('a', { href: 'queue.html' }, 'Open the adoption queue')));
  } catch (err) {
    box.replaceChildren(errorBlock(err.message, loadStats));
  } finally {
    box.setAttribute('aria-busy', 'false');
  }
}

const user = await initShell();
if (user) {
  $('welcome').textContent = `Welcome, ${user.fullName}`;
  $('userName').textContent = user.fullName;
  $('userRole').textContent = ROLES[user.role] || user.role;
  $('shelterName').textContent = user.shelter ? user.shelter.name : 'Not assigned';
  $('userEmail').textContent = user.email;
  loadStats();
  if (user.role === 'shelter_admin') {
    $('invitePanel').hidden = false;
    bindForm($('inviteForm'), {
      busyLabel: 'Sending…',
      validate(d) { const e = {}; rules.email(e, d, 'email', "the staff member's email"); return e; },
      submit: (d) => api.inviteStaff({ email: d.email }),
      onSuccess(result) { analytics('staff_invited'); showMessage(result.message, 'success'); $('inviteForm').reset(); },
    });
  }
}
