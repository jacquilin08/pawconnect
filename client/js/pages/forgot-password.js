import { api } from '../api.js';
import { rules } from '../validators.js';
import { bindForm, showMessage } from '../ui.js';

const GENERIC = 'If an account exists for that email, a password reset link has been sent. Check your inbox.';

bindForm(document.getElementById('form'), {
  busyLabel: 'Sending…',
  validate(d) { const e = {}; rules.email(e, d, 'email'); return e; },
  submit: (d) => api.forgotPassword({ email: d.email }),
  onSuccess(result) {
    // Always show the same wording so the page never reveals whether an email is registered.
    showMessage((result && result.message) || GENERIC, 'success', true);
    document.getElementById('form').reset();
  },
});
