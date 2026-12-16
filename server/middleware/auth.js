'use strict';
const User = require('../models/User');
const { AppError, asyncHandler } = require('../utils/errors');

// Verifies the session on every request and reloads the user, so deactivation takes effect immediately.
const requireAuth = asyncHandler(async (req, _res, next) => {
  const id = req.session && req.session.userId;
  if (!id) throw new AppError(401, 'Please sign in to continue.');
  const user = await User.findById(id).populate('shelter', 'name status');
  if (!user || user.status !== 'active' || !user.shelter || user.shelter.status !== 'active') {
    await new Promise((resolve) => req.session.destroy(resolve));
    throw new AppError(401, 'Please sign in to continue.');
  }
  req.user = user;
  next();
});

const requireRole = (...roles) => (req, _res, next) =>
  (roles.includes(req.user.role) ? next() : next(new AppError(403, 'You do not have permission to do that.')));

module.exports = { requireAuth, requireRole };
