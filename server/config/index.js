'use strict';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const env = process.env;
const nodeEnv = env.NODE_ENV || 'development';

function required(name) {
  if (!env[name]) throw new Error(`Missing ${name}. Copy .env.example to .env and set it.`);
  return env[name];
}

const sessionSecret = required('SESSION_SECRET');
if (sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.');

const port = Number(env.PORT || 3000);
const frontendUrl = (env.FRONTEND_URL || `http://localhost:${port}`).replace(/\/$/, '');

module.exports = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port,
  mongoUri: required('MONGODB_URI'),
  sessionSecret,
  frontendUrl,
  passwordResetUrl: env.PASSWORD_RESET_URL || `${frontendUrl}/reset-password.html`,
  email: { service: env.EMAIL_SERVICE || '', user: env.EMAIL_USERNAME || '', pass: env.EMAIL_PASSWORD || '', from: env.EMAIL_FROM || 'no-reply@localhost' },
  bcryptRounds: nodeEnv === 'test' ? 4 : 12,
  clientDir: path.join(__dirname, '..', '..', 'client'),
  sessionHours: 8,
  rememberDays: 7,
  resetMinutes: 30,
  inviteDays: 7,
};
