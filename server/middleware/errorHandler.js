'use strict';
const { AppError } = require('../utils/errors');
const config = require('../config');

const notFound = (req, res, next) => (req.path.startsWith('/api/') ? res.status(404).json({ message: 'Not found.' }) : next());

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) return res.status(err.status).json({ message: err.message, errors: err.errors, code: err.code });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid request.' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ message: 'Request too large.' });
  if (err && err.code === 11000) return res.status(409).json({ message: 'That record already exists.' });
  if (!config.isTest) console.error('[error]', err && err.message); // message only: no stack, body or secrets in logs
  return res.status(500).json({ message: 'Something went wrong. Please try again later.' });
}

module.exports = { notFound, errorHandler };
