'use strict';
const mongoose = require('mongoose');
const config = require('../config');

const regenerate = (req) => new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
const destroy = (req) => new Promise((resolve) => req.session.destroy(resolve));
const save = (req) => new Promise((resolve, reject) => req.session.save((e) => (e ? reject(e) : resolve())));

// New session id on login prevents session fixation.
async function startSession(req, user, remember) {
  await regenerate(req);
  req.session.userId = String(user._id);
  req.session.role = user.role;
  req.session.cookie.maxAge = (remember ? config.rememberDays * 24 : config.sessionHours) * 3600 * 1000;
  await save(req);
}

// Removes every stored session for a user (used after a password reset).
async function destroyUserSessions(userId) {
  await mongoose.connection.db.collection('sessions').deleteMany({ 'session.userId': String(userId) });
}

module.exports = { startSession, destroy, destroyUserSessions };
