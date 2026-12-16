import { api } from '../api.js';

api.me()
  .then(() => window.location.replace('dashboard.html'))
  .catch(() => window.location.replace('login.html'));
