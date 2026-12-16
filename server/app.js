'use strict';
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const mongoose = require('mongoose');
const config = require('./config');
const makeLimiters = require('./middleware/rateLimiters');
const sanitize = require('./middleware/sanitize');
const { csrfProtect } = require('./middleware/csrf');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const routes = require('./routes');
require('./services/emailService').testEmailConnection();
// Call after connecting to MongoDB. `rateLimits` lets tests use small limits.
function createApp({ rateLimits } = {}) {
  const app = express();
  if (config.isProd) app.set('trust proxy', 1); // needed for secure cookies and rate limiting behind a proxy
  app.disable('x-powered-by');

  const csp = helmet.contentSecurityPolicy.getDefaultDirectives();
  if (!config.isProd) delete csp['upgrade-insecure-requests']; // plain http on localhost
  app.use(helmet({ contentSecurityPolicy: { directives: csp }, referrerPolicy: { policy: 'no-referrer' } }));

  app.use(session({
    name: 'aiq.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    store: MongoStore.create({ client: mongoose.connection.getClient(), dbName: mongoose.connection.name, stringify: false }),
    cookie: { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: config.sessionHours * 3600 * 1000 },
  }));

  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use(express.json({ limit: '10kb' }));
  app.use(sanitize);
  app.use('/api', csrfProtect, routes(makeLimiters(rateLimits)));

  app.use(express.static(config.clientDir, {
    index: 'index.html',
    setHeaders: (res, file) => { if (file.endsWith('dashboard.html')) res.set('Cache-Control', 'no-store'); },
  }));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = createApp;
