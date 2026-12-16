import { api } from '../api.js';
import { $, h, sanitize, initShell, loadingBlock, emptyBlock, errorBlock, fmtDate, ROLES } from '../shell.js';

async function load() {
  const box = $('results');
  box.replaceChildren(loadingBlock('Loading staff…'));
  box.setAttribute('aria-busy', 'true');
  try {
    const { items } = await api.staff();
    if (!items.length) { box.replaceChildren(emptyBlock('No staff members found.')); return; }
    box.replaceChildren(h('div', { class: 'table-wrap', role: 'region', 'aria-label': 'Staff table', tabindex: '0' }, h('table', {},
      h('caption', { class: 'visually-hidden' }, 'Staff members'),
      h('thead', {}, h('tr', {}, ...['Name', 'Email', 'Phone', 'Role', 'Status', 'Joined'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, items.map((u) => h('tr', {}, h('td', {}, sanitize(u.fullName)), h('td', {}, sanitize(u.email)), h('td', {}, sanitize(u.phone)),
        h('td', {}, ROLES[u.role] || u.role), h('td', {}, u.status.charAt(0).toUpperCase() + u.status.slice(1)), h('td', {}, fmtDate(u.createdAt))))))));
  } catch (err) {
    box.replaceChildren(errorBlock(err.message, load));
  } finally {
    box.setAttribute('aria-busy', 'false');
  }
}

const user = await initShell();
if (user) {
  if (user.role === 'shelter_admin') $('inviteHint').hidden = false;
  load();
}
