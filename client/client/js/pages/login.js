import { api } from '../api.js';
import { rules } from '../validators.js';
import { bindForm, initPasswordToggles, showMessage, takeUrlParam } from '../ui.js';

initPasswordToggles();

// Already signed in? Skip the form.
api.me().then(() => window.location.replace('dashboard.html')).catch(() => {});

const notice = takeUrlParam('notice');
const notices = {
  registered: 'Shelter registered. Sign in with your administrator account.',
  staff: 'Account created. Sign in to continue.',
  reset: 'Password updated. Sign in with your new password.',
  loggedout: 'You have been signed out.',
};
if (notices[notice]) showMessage(notices[notice], 'success');

bindForm(document.getElementById('form'), {
  busyLabel: 'Signing in…',
  validate(d) {
    const e = {};
    rules.email(e, d, 'email');
    if (!d.password) e.password = 'Enter your password.';
    return e;
  },
  submit: (d) => api.login({ email: d.email, password: d.password, remember: d.remember }),
  onSuccess: () => window.location.replace('dashboard.html'),
});
