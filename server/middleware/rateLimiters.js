'use strict';
const rateLimit = require('express-rate-limit');

const make = (windowMs, max, message, extra = {}) => rateLimit({
  windowMs, max, standardHeaders: true, legacyHeaders: false, ...extra,
  handler: (_req, res) => res.status(429).json({ message }),
});

// Overridable so tests can use small limits.
module.exports = (o = {}) => ({
  login: make(15 * 60 * 1000, o.login || 10, 'Too many sign-in attempts. Try again in a few minutes.', { skipSuccessfulRequests: true }),
  forgot: make(60 * 60 * 1000, o.forgot || 5, 'Too many reset requests. Try again later.'),
  reset: make(60 * 60 * 1000, o.reset || 10, 'Too many attempts. Try again later.'),
  register: make(60 * 60 * 1000, o.register || 20, 'Too many registration attempts. Try again later.'),
  invite: make(60 * 60 * 1000, o.invite || 30, 'Too many invitations sent. Try again later.'),
});
