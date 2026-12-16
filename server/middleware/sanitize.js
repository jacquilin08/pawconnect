'use strict';
// Rejects request bodies containing MongoDB operator-style keys ("$ne", "a.b").
const { AppError } = require('../utils/errors');

const bad = (value, depth = 0) => {
  if (depth > 5 || value === null || typeof value !== 'object') return false;
  return Object.keys(value).some((k) => k.startsWith('$') || k.includes('.') || bad(value[k], depth + 1));
};

module.exports = (req, _res, next) => (bad(req.body) ? next(new AppError(400, 'Invalid request.')) : next());
