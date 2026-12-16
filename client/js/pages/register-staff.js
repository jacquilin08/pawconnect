import { api } from '../api.js';
import { rules } from '../validators.js';
import { bindForm, initPasswordToggles, showSuccessPanel, takeUrlParam } from '../ui.js';

initPasswordToggles();

const token = takeUrlParam('token');
if (token) document.getElementById('invitationToken').value = token;

bindForm(document.getElementById('form'), {
  busyLabel: 'Creating account…',
  validate(d) {
    const e = {};
    rules.text(e, d, 'fullName', 'your full name', 2, 80);
    rules.email(e, d, 'email', 'your work email');
    rules.phone(e, d, 'phone');
    rules.newPassword(e, d);
    if (!d.invitationToken) e.invitationToken = 'Enter the invitation code you received.';
    return e;
  },
  submit: (d) => api.registerStaff({
    fullName: d.fullName, email: d.email, phone: d.phone, password: d.password,
    confirmPassword: d.confirmPassword, invitationToken: d.invitationToken,
  }),
  onSuccess(result) {
    const pending = result && result.status === 'pending';
    showSuccessPanel(
      pending ? 'Account awaiting approval' : 'Account created',
      pending ? 'A shelter administrator must approve your account before you can sign in.' : 'You can now sign in with your work email.',
      'login.html?notice=staff', 'Go to sign in');
  },
});
