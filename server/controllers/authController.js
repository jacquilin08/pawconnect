'use strict';
const bcrypt = require('bcrypt');
const User = require('../models/User');
const PasswordReset = require('../models/PasswordReset');
const config = require('../config');
const { AppError } = require('../utils/errors');
const { validate } = require('../utils/validators');
const { generateToken, hashToken } = require('../utils/tokens');
const sessions = require('../services/sessionService');
const email = require('../services/emailService');
const { ensureToken } = require('../middleware/csrf');

const GENERIC_LOGIN_ERROR = 'Incorrect email or password.';
const GENERIC_RESET_MESSAGE = 'If an account exists for that email, a password reset link has been sent. Check your inbox.';
// Compared when the email is unknown so response time does not reveal whether it exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', config.bcryptRounds);

const publicUser = (u) => ({
  id: String(u._id), fullName: u.fullName, email: u.email, role: u.role,
  shelter: u.shelter && u.shelter.name ? { id: String(u.shelter._id), name: u.shelter.name } : null,
});

exports.csrfToken = (req, res) => res.json({ csrfToken: ensureToken(req) });

exports.login = async (req, res) => {
  const { values, errors, ok } = validate(req.body, { email: { type: 'email' }, password: { type: 'anyPassword' }, remember: { type: 'boolean' } });
  if (!ok) throw new AppError(422, 'Check the highlighted fields and try again.', errors);

  const user = await User.findOne({ email: values.email }).select('+passwordHash').populate('shelter', 'name status');
  const match = await bcrypt.compare(values.password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !match) throw new AppError(401, GENERIC_LOGIN_ERROR);
  // Status is only revealed after the correct password, so it cannot be used to find registered emails.
  if (user.status === 'pending') throw new AppError(403, 'Your account is waiting for administrator approval.');
  if (user.status !== 'active' || !user.shelter || user.shelter.status !== 'active') {
    throw new AppError(403, 'This account is deactivated. Contact your shelter administrator.');
  }
  await sessions.startSession(req, user, values.remember);
  res.json({ user: publicUser(user), csrfToken: ensureToken(req) });
};

exports.logout = async (req, res) => {
  await sessions.destroy(req);
  res.clearCookie('aiq.sid', { httpOnly: true, sameSite: 'lax', secure: config.isProd });
  res.json({ message: 'Signed out.' });
};

exports.me = (req, res) => res.json({ user: publicUser(req.user) });

exports.forgotPassword = async (req, res) => {
  const { values, errors, ok } = validate(req.body, { email: { type: 'email' } });
  if (!ok) throw new AppError(422, 'Check the highlighted fields and try again.', errors);
  res.json({ message: GENERIC_RESET_MESSAGE }); // identical answer whether or not the account exists

  setImmediate(async () => {
    try {
      const user = await User.findOne({ email: values.email, status: 'active' });
      if (!user) return;
      await PasswordReset.deleteMany({ user: user._id }); // older links stop working
      const token = generateToken(32);
      await PasswordReset.create({ user: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + config.resetMinutes * 60000) });
      await email.sendPasswordReset(user.email, user.fullName, token);
    } catch (err) {
      if (!config.isTest) console.error('[forgot-password] failed:', err.message);
    }
  });
};

exports.resetPassword = async (req, res) => {
  const { values, errors, ok } = validate(req.body, {
    token: { type: 'token', message: 'This reset link is invalid or has expired.' },
    password: { type: 'newPassword' }, confirmPassword: { confirm: 'password' },
  });
  if (!ok) {
    if (errors.token) throw new AppError(400, errors.token);
    throw new AppError(422, 'Check the highlighted fields and try again.', errors);
  }
  // Atomic: marks the token used only if it is unused and unexpired, so it cannot be replayed.
  const record = await PasswordReset.findOneAndUpdate(
    { tokenHash: hashToken(values.token), used: false, expiresAt: trusted({ $gt: new Date() }) }, { used: true });
  if (!record) throw new AppError(400, 'This reset link is invalid or has expired.');

  const passwordHash = await bcrypt.hash(values.password, config.bcryptRounds);
  await User.updateOne({ _id: record.user }, { passwordHash });
  await PasswordReset.deleteMany({ user: record.user });
  await sessions.destroyUserSessions(record.user); // sign out every device
  res.json({ message: 'Password updated. You can now sign in.' });
};
