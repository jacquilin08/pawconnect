import { api } from '../api.js';
import { rules } from '../validators.js';
import { bindForm, initPasswordToggles, showSuccessPanel } from '../ui.js';

initPasswordToggles();

bindForm(document.getElementById('form'), {
  busyLabel: 'Registering shelter…',
  validate(d) {
    const e = {};
    rules.text(e, d, 'shelterName', 'the shelter name', 2, 120);
    rules.email(e, d, 'shelterEmail', 'the shelter email');
    rules.phone(e, { phone: d.shelterPhone }, 'phone'); if (e.phone) { e.shelterPhone = e.phone; delete e.phone; }
    rules.text(e, d, 'address', 'the shelter address', 5, 200);
    rules.text(e, d, 'city', 'the city', 2, 80);
    rules.text(e, d, 'state', 'the state', 2, 80);
    rules.postal(e, d, 'postalCode');
    rules.text(e, d, 'adminName', 'the administrator name', 2, 80);
    rules.email(e, d, 'adminEmail', 'the administrator email');
    rules.phone(e, { phone: d.adminPhone }, 'phone'); if (e.phone) { e.adminPhone = e.phone; delete e.phone; }
    rules.newPassword(e, d);
    return e;
  },
  submit: (d) => api.registerShelter(d),
  onSuccess: () => showSuccessPanel(
    'Shelter registered',
    'Your shelter and administrator account are ready. Sign in to continue.',
    'login.html?notice=registered', 'Go to sign in'),
});
