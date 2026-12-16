'use strict';
// Session-bound CSRF token. Sent by the client in the X-CSRF-Token header on every state-changing request.
const { AppError } = require('../utils/errors');
const { generateToken, safeEqual } = require('../utils/tokens');

function ensureToken(req) {
  if (!req.session.csrfToken) req.session.csrfToken = generateToken(32);
  return req.session.csrfToken;
}

function csrfProtect(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const sent = req.get('x-csrf-token');
  const expected = req.session && req.session.csrfToken;
  if (!sent || !expected || !safeEqual(sent, expected)) {
    return next(new AppError(403, 'Your session expired. Please try again.', {}, 'CSRF_INVALID'));
  }
  return next();
}

module.exports = { ensureToken, csrfProtect };
