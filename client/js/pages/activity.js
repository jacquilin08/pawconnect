import { api } from '../api.js';
import { $, h, sanitize, initShell, loadingBlock, emptyBlock, errorBlock, fmtDateTime } from '../shell.js';

async function load() {
  const box = $('results');
  box.replaceChildren(loadingBlock('Loading activity…'));
  box.setAttribute('aria-busy', 'true');
  try {
    const { items } = await api.activity();
    if (!items.length) { box.replaceChildren(emptyBlock('Activity appears here when staff add or update requests.')); return; }
    box.replaceChildren(h('ol', { class: 'activity-list' }, items.map((a) => h('li', {},
      h('p', {}, sanitize(a.summary)), h('p', { class: 'muted' }, `${sanitize(a.actorName)} · ${fmtDateTime(a.createdAt)}`)))));
  } catch (err) {
    box.replaceChildren(errorBlock(err.message, load));
  } finally {
    box.setAttribute('aria-busy', 'false');
  }
}

const user = await initShell();
if (user) load();
