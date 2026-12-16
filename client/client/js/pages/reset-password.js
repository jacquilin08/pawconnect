import { api } from '../api.js';
import { bindForm, initPasswordToggles, showMessage, takeUrlParam } from '../ui.js';
import { rules } from '../validators.js';

initPasswordToggles();

const form = document.getElementById('form');
const token = takeUrlParam('token');

if (!token) {
  showMessage('This reset link is missing its token. Request a new link.', 'error');
  form.querySelectorAll('input,button').forEach((el) => { el.disabled = true; });
} else {
  bindForm(form, {
    busyLabel: 'Updating password…',
    validate(d) { const e = {}; rules.newPassword(e, d); return e; },
    submit: (d) => api.resetPassword({ token, password: d.password, confirmPassword: d.confirmPassword }),
    onSuccess: () => window.location.replace('login.html?notice=reset'),
  });
}
